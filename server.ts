import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase project ID from provisioned config for server-side ID token verification
let firebaseProjectId = 'alien-crane-zxctm';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId) firebaseProjectId = raw.projectId;
  }
} catch {
  // Fallback to provisioned project ID if config file cannot be read
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function extractGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'Unable to reach Sheru Bhai right now.';

  const lower = rawMessage.toLowerCase();
  const isRateLimit =
    rawMessage.includes('429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('rate limit') ||
    lower.includes('quota');

  if (isRateLimit) {
    return {
      status: 429,
      message:
        'Sheru Bhai is handling lots of styling requests right now. Please wait a few seconds and tap Retry.',
    };
  }

  const isAuthError =
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403') ||
    lower.includes('api key');

  if (isAuthError) {
    return {
      status: 503,
      message:
        'The AI stylist service is temporarily unavailable due to server credentials. Please check Settings > Secrets.',
    };
  }

  if (lower.includes('timed out') || lower.includes('abort')) {
    return {
      status: 504,
      message: 'Sheru Bhai took too long to respond. Please tap Retry.',
    };
  }

  return {
    status: 502,
    message: 'Unable to reach Sheru Bhai right now. Please check your connection and tap Retry.',
  };
}

const ADMIN_EMAILS = new Set(['sreenuroy6@gmail.com']);

// ---------------------------------------------------------------------------
// Google Public Key Cache & Firebase ID Token Verification (RS256)
// ---------------------------------------------------------------------------
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase verification certificates (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token');
  }
  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unrecognized signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();
  const validSig = verifier.verify(cert, Buffer.from(encodedSig, 'base64url'));
  if (!validSig) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Expired authentication token');
  }
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    email_verified: Boolean(payload.email_verified),
    name: payload.name,
  };
}

// ---------------------------------------------------------------------------
// Rate Limiting (In-memory per-IP window for AI & sensitive routes)
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit reached. Please pause a moment before sending another styling request.',
      });
    }
    bucket.count += 1;
    return next();
  };
}

async function requireAuth(
  req: express.Request & { user?: VerifiedFirebaseUser },
  res: express.Response,
  next: express.NextFunction
) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const token = authHeader.slice(7).trim();
    const user = await verifyFirebaseIdToken(token);
    if (!user.email_verified) {
      return res.status(403).json({ error: 'Please verify your email address to continue.' });
    }
    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid authentication token.',
    });
  }
}

function requireAdmin(
  req: express.Request & { user?: VerifiedFirebaseUser },
  res: express.Response,
  next: express.NextFunction
) {
  if (!req.user?.email || !req.user.email_verified || !ADMIN_EMAILS.has(req.user.email)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  return next();
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

// Security headers (never set X-Frame-Options because AI Studio preview runs in an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Health & Public Storefront Configuration
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    courierConfigured: Boolean(
      process.env.COURIER_TRACKING_API_URL && process.env.COURIER_TRACKING_API_KEY
    ),
  });
});

app.get('/api/config/public', (_req, res) => {
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );
  res.json({
    businessEmail: process.env.BUSINESS_CONTACT_EMAIL || 'concierge@shopmate-ai.example',
    businessPhone: process.env.BUSINESS_CONTACT_PHONE || '+91 22 4000 0000',
    businessAddress:
      process.env.BUSINESS_ADDRESS || 'Atelier 14, Colaba Causeway, Mumbai 400001',
    razorpayConfigured,
    razorpayKeyId: razorpayConfigured ? process.env.RAZORPAY_KEY_ID : undefined,
    courierConfigured: Boolean(
      process.env.COURIER_TRACKING_API_URL && process.env.COURIER_TRACKING_API_KEY
    ),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// ---------------------------------------------------------------------------
// Sheru Bhai AI Stylist (Streaming SSE + JSON via @google/genai Interactions API)
// ---------------------------------------------------------------------------
interface CatalogSnapshotItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  subCategory: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  colors: string[];
  sizes: string[];
  stock: number;
  rating: number;
}

function sanitizeCatalogCandidates(raw: unknown): CatalogSnapshotItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: CatalogSnapshotItem[] = [];
  for (const item of raw.slice(0, 14)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.name !== 'string') continue;
    cleaned.push({
      id: obj.id.slice(0, 80),
      name: obj.name.slice(0, 120),
      brand: typeof obj.brand === 'string' ? obj.brand.slice(0, 60) : 'Atelier',
      category: typeof obj.category === 'string' ? obj.category.slice(0, 40) : 'Clothing',
      subCategory: typeof obj.subCategory === 'string' ? obj.subCategory.slice(0, 50) : 'Menswear',
      price: typeof obj.price === 'number' && Number.isFinite(obj.price) ? Math.max(0, obj.price) : 0,
      originalPrice:
        typeof obj.originalPrice === 'number' && Number.isFinite(obj.originalPrice)
          ? Math.max(0, obj.originalPrice)
          : 0,
      discountPercent:
        typeof obj.discountPercent === 'number' && Number.isFinite(obj.discountPercent)
          ? Math.max(0, Math.min(99, obj.discountPercent))
          : 0,
      colors: Array.isArray(obj.colors)
        ? obj.colors.filter((c): c is string => typeof c === 'string').slice(0, 6)
        : [],
      sizes: Array.isArray(obj.sizes)
        ? obj.sizes.filter((s): s is string => typeof s === 'string').slice(0, 8)
        : [],
      stock: typeof obj.stock === 'number' && Number.isFinite(obj.stock) ? Math.max(0, obj.stock) : 0,
      rating: typeof obj.rating === 'number' && Number.isFinite(obj.rating) ? obj.rating : 4.8,
    });
  }
  return cleaned;
}

function buildStylistPrompts(params: {
  cleanMessage: string;
  language?: string;
  intent?: string;
  actionMode?: string;
  budgetMax?: number;
  outfitComboSummary?: string;
  noExactMatch?: boolean;
  activeProductSummary?: string;
  cartSummary?: string;
  safeHistory: Array<{ role: 'user' | 'assistant'; text: string }>;
  candidates: CatalogSnapshotItem[];
}) {
  const {
    cleanMessage,
    language,
    intent,
    actionMode,
    budgetMax,
    outfitComboSummary,
    noExactMatch,
    activeProductSummary,
    cartSummary,
    safeHistory,
    candidates,
  } = params;

  const catalogText =
    candidates.length === 0
      ? '(No catalogue items needed.)'
      : candidates
          .map(
            (p) =>
              `ID:${p.id} | ${p.name} (${p.brand}) | ${p.category}/${p.subCategory} | Sale ₹${p.price} (MRP ₹${p.originalPrice}, ${p.discountPercent}% OFF) | Colors:${p.colors.join(',')} | Sizes:${p.sizes.join(',')} | Stock:${p.stock} | Rating:${p.rating}`
          )
          .join('\n');

  const langHint =
    language && language !== 'Auto'
      ? `Respond strictly in ${language}.`
      : 'Match the customer language naturally (English, Hindi in Devanagari, or Hinglish).';

  const notes: string[] = [];
  if (typeof budgetMax === 'number') {
    notes.push(`Customer budget cap: ₹${budgetMax}. Only claim items/combos are under budget if their actual sum is ≤ ₹${budgetMax}.`);
  }
  if (outfitComboSummary) {
    notes.push(`Verified budget outfit math: ${outfitComboSummary}.`);
  }
  if (noExactMatch) {
    notes.push('No exact catalogue item matched every requested filter; clearly tell the customer and suggest the closest real alternatives shown.');
  }
  if (activeProductSummary) {
    notes.push(`Currently viewed product: ${activeProductSummary}.`);
  }
  if (cartSummary) {
    notes.push(`Current shopping bag: ${cartSummary}.`);
  }

  const systemInstruction = `You are Sheru Bhai — ShopMate AI's charming, stylish, confident, slightly humorous white-lion menswear stylist.
${langHint}

RULES:
1. Keep replies crisp (2–3 concise sentences, or short price/feature comparison lines when comparing). Never repeat prior replies.
2. ONLY cite products, ₹ prices, discounts, sizes, colours, stock, and ratings from MATCHED CATALOGUE below. Never invent any item or price.
3. For add-to-bag requests, name the exact item & price and ask the customer to tap Confirm below.
4. For remove-from-bag requests, confirm the item to remove and point to Confirm Remove below.
5. Intent: ${intent || 'search'} (${actionMode || 'default'}). ${notes.join(' ')}

MATCHED CATALOGUE:
${catalogText}`;

  const conversationContext = safeHistory
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Customer' : 'Sheru'}: ${String(h.text).slice(0, 280)}`)
    .join('\n');

  const promptInput = conversationContext
    ? `Context:\n${conversationContext}\n\nCustomer: ${cleanMessage}`
    : `Customer: ${cleanMessage}`;

  return { systemInstruction, promptInput };
}

function parseTrailingMeta(tagRaw: string): { ids: string[]; followUp: string } {
  const prodMatch = tagRaw.match(/\[\[PRODUCTS:\s*([^\]]*)\]\]/i);
  const followMatch = tagRaw.match(/\[\[FOLLOWUP:\s*([^\]]*)\]\]/i);
  const ids = prodMatch
    ? prodMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const followUp = followMatch ? followMatch[1].trim() : '';
  return { ids, followUp };
}

app.post('/api/ai/stylist/stream', rateLimit(40, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'AI stylist credentials are missing on the server. Please configure GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const body = (req.body || {}) as {
    message?: unknown;
    history?: unknown;
    candidates?: unknown;
    catalogSnapshot?: unknown;
    fallbackSuggestedIds?: unknown;
    language?: unknown;
    intent?: unknown;
    actionMode?: unknown;
    budgetMax?: unknown;
    outfitComboSummary?: unknown;
    noExactMatch?: unknown;
    activeProductSummary?: unknown;
    cartSummary?: unknown;
  };

  if (typeof body.message !== 'string' || body.message.trim().length === 0) {
    return res.status(400).json({ error: 'Please type a message for Sheru Bhai.' });
  }

  const cleanMessage = body.message.trim().slice(0, 800);
  const candidates = sanitizeCatalogCandidates(body.candidates ?? body.catalogSnapshot);
  const validIds = new Set(candidates.map((c) => c.id));
  const fallbackIds = Array.isArray(body.fallbackSuggestedIds)
    ? body.fallbackSuggestedIds
        .filter((id): id is string => typeof id === 'string' && validIds.has(id))
        .slice(0, 4)
    : [];

  const safeHistory = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter(
          (h): h is { role: 'user' | 'assistant'; text: string } =>
            Boolean(h) &&
            typeof h === 'object' &&
            ((h as { role?: string }).role === 'user' ||
              (h as { role?: string }).role === 'assistant') &&
            typeof (h as { text?: unknown }).text === 'string'
        )
    : [];

  const intent = typeof body.intent === 'string' ? body.intent : 'search';
  const actionMode = typeof body.actionMode === 'string' ? body.actionMode : 'default';
  const budgetMax =
    typeof body.budgetMax === 'number' && Number.isFinite(body.budgetMax)
      ? body.budgetMax
      : undefined;

  const { systemInstruction, promptInput } = buildStylistPrompts({
    cleanMessage,
    language: typeof body.language === 'string' ? body.language : 'Auto',
    intent,
    actionMode,
    budgetMax,
    outfitComboSummary:
      typeof body.outfitComboSummary === 'string' ? body.outfitComboSummary.slice(0, 260) : undefined,
    noExactMatch: Boolean(body.noExactMatch),
    activeProductSummary:
      typeof body.activeProductSummary === 'string'
        ? body.activeProductSummary.slice(0, 180)
        : undefined,
    cartSummary:
      typeof body.cartSummary === 'string' ? body.cartSummary.slice(0, 260) : undefined,
    safeHistory,
    candidates,
  });

  const streamInstruction = `${systemInstruction}

FORMAT:
Reply concisely in plain text (no markdown # headers or asterisks).
End with these two lines:
[[PRODUCTS:${intent === 'greeting' ? '' : 'id1,id2'}]]
[[FOLLOWUP:Short helpful follow-up question?]]`;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  let timedOut = false;

  const writeEvent = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // Detect true client abort via res.on('close') before writableFinished (never req.on('close'), which fires after body parse in Node 20+)
  res.on('close', () => {
    if (!res.writableFinished) {
      clientClosed = true;
    }
  });

  writeEvent({ type: 'start' });

  const TIMEOUT_MS = 18_000;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    writeEvent({
      type: 'error',
      status: 504,
      error: 'Sheru Bhai took too long to respond. Please tap Retry.',
    });
    if (!res.writableEnded) res.end();
  }, TIMEOUT_MS);

  try {
    const stream = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: streamInstruction,
      input: promptInput,
      generation_config: { thinking_level: 'minimal' },
      stream: true,
      store: false,
    });

    let pendingBuffer = '';
    let capturingTag = false;
    let tagBuffer = '';

    for await (const event of stream) {
      if (clientClosed || timedOut) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        const chunk = event.delta.text;
        if (capturingTag) {
          tagBuffer += chunk;
          continue;
        }
        pendingBuffer += chunk;
        const tagStart = pendingBuffer.indexOf('[[');
        if (tagStart !== -1) {
          const cleanPart = pendingBuffer.slice(0, tagStart);
          if (cleanPart) writeEvent({ type: 'delta', text: cleanPart });
          tagBuffer = pendingBuffer.slice(tagStart);
          pendingBuffer = '';
          capturingTag = true;
        } else if (pendingBuffer.endsWith('[')) {
          const safeFlush = pendingBuffer.slice(0, -1);
          if (safeFlush) writeEvent({ type: 'delta', text: safeFlush });
          pendingBuffer = '[';
        } else {
          writeEvent({ type: 'delta', text: pendingBuffer });
          pendingBuffer = '';
        }
      }
    }

    if (clientClosed || timedOut) return;

    if (pendingBuffer && !capturingTag) {
      writeEvent({ type: 'delta', text: pendingBuffer });
    }

    const parsedMeta = parseTrailingMeta(tagBuffer);
    let finalIds = parsedMeta.ids.filter((id) => validIds.has(id)).slice(0, 4);
    if (finalIds.length === 0 && intent !== 'greeting' && candidates.length > 0) {
      finalIds = fallbackIds.length > 0 ? fallbackIds : candidates.slice(0, 3).map((c) => c.id);
    }

    writeEvent({
      type: 'done',
      recommendedProductIds: intent === 'greeting' ? [] : finalIds,
      followUpQuestion: parsedMeta.followUp,
      actionMode,
    });
  } catch (err) {
    if (!clientClosed && !timedOut) {
      const { status, message } = extractGeminiError(err);
      console.error(`Sheru AI Stream error (${status}):`, err instanceof Error ? err.message : err);
      writeEvent({
        type: 'error',
        status,
        error: message,
      });
    }
  } finally {
    clearTimeout(timeoutHandle);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/ai/stylist', rateLimit(40, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'AI stylist credentials are missing on the server. Please configure GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 18_000);

  try {
    const {
      message,
      history,
      candidates: rawCandidates,
      catalogSnapshot,
      fallbackSuggestedIds,
      language,
      intent,
      actionMode,
      budgetMax,
      outfitComboSummary,
      noExactMatch,
      activeProductSummary,
      cartSummary,
    } = (req.body || {}) as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      candidates?: unknown;
      catalogSnapshot?: unknown;
      fallbackSuggestedIds?: string[];
      language?: string;
      intent?: string;
      actionMode?: string;
      budgetMax?: number;
      outfitComboSummary?: string;
      noExactMatch?: boolean;
      activeProductSummary?: string;
      cartSummary?: string;
    };

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide a message for Sheru Bhai.' });
    }

    const cleanMessage = message.trim().slice(0, 800);
    const candidates = sanitizeCatalogCandidates(rawCandidates ?? catalogSnapshot);
    const validIds = new Set(candidates.map((c) => c.id));
    const safeHistory = Array.isArray(history) ? history.slice(-6) : [];

    const { systemInstruction, promptInput } = buildStylistPrompts({
      cleanMessage,
      language,
      intent,
      actionMode,
      budgetMax,
      outfitComboSummary,
      noExactMatch,
      activeProductSummary,
      cartSummary,
      safeHistory,
      candidates,
    });

    const interaction = await Promise.race([
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: systemInstruction,
        input: promptInput,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Sheru Bhai conversational response in English, Hindi, or Hinglish.',
              },
              recommendedProductIds: {
                type: 'array',
                items: { type: 'string' },
                description: 'Exact product IDs from MATCHED CATALOGUE (max 4). Empty for greeting.',
              },
              followUpQuestion: {
                type: 'string',
                description: 'One short helpful follow-up question.',
              },
            },
            required: ['reply', 'recommendedProductIds'],
          },
        },
      }),
      new Promise<never>((_resolve, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Sheru Bhai request timed out. Please retry.'))
        );
      }),
    ]);

    const parsed = JSON.parse(interaction.output_text || '{}') as {
      reply?: string;
      recommendedProductIds?: string[];
      followUpQuestion?: string;
    };

    let recommendedProductIds = (parsed.recommendedProductIds || [])
      .filter((id) => validIds.has(id))
      .slice(0, 4);

    if (
      recommendedProductIds.length === 0 &&
      intent !== 'greeting' &&
      candidates.length > 0
    ) {
      recommendedProductIds = (
        Array.isArray(fallbackSuggestedIds) && fallbackSuggestedIds.length > 0
          ? fallbackSuggestedIds.filter((id) => validIds.has(id))
          : candidates.slice(0, 3).map((c) => c.id)
      ).slice(0, 4);
    }

    return res.json({
      reply:
        parsed.reply ||
        'Arey bhai, tell me your occasion and budget and I will curate a crisp look from our atelier!',
      recommendedProductIds: intent === 'greeting' ? [] : recommendedProductIds,
      followUpQuestion: parsed.followUpQuestion || '',
      actionMode: actionMode || 'default',
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error(`Sheru AI Stylist error (${status}):`, err instanceof Error ? err.message : err);
    return res.status(status).json({ error: message });
  } finally {
    clearTimeout(timeoutHandle);
  }
});

// ---------------------------------------------------------------------------
// Visual Image Search (Gemini 3.5 Flash Lite Multimodal)
// ---------------------------------------------------------------------------
app.post('/api/ai/image-search', rateLimit(20, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 20_000);

  try {
    const { imageBase64, mimeType, catalogSnapshot } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      catalogSnapshot?: CatalogSnapshotItem[];
    };

    const allowedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!imageBase64 || typeof imageBase64 !== 'string' || !mimeType || !allowedMime.has(mimeType)) {
      return res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP image.' });
    }
    if (imageBase64.length > 5_500_000) {
      return res.status(400).json({ error: 'Uploaded image exceeds the 4MB limit.' });
    }

    const catalog = Array.isArray(catalogSnapshot) ? catalogSnapshot.slice(0, 45) : [];
    const catalogSummary = catalog
      .map(
        (p) =>
          `ID:${p.id} | ${p.name} (${p.brand}) | ${p.category}/${p.subCategory} | Colors:${(p.colors || []).join(',')} | ₹${p.price}`
      )
      .join('\n');

    const interaction = await Promise.race([
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: `Analyze the men's fashion item(s) in this reference image and match the most visually similar items from this exact catalogue:\n${catalogSummary}`,
          },
        ],
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              clothingType: { type: 'string' },
              detectedColors: { type: 'array', items: { type: 'string' } },
              styleKeywords: { type: 'array', items: { type: 'string' } },
              accessoriesDetected: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
              matchedProductIds: { type: 'array', items: { type: 'string' } },
            },
            required: ['clothingType', 'detectedColors', 'styleKeywords', 'summary', 'matchedProductIds'],
          },
        },
      }),
      new Promise<never>((_resolve, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Visual search timed out. Please retry.'))
        );
      }),
    ]);

    const parsed = JSON.parse(interaction.output_text || '{}') as {
      clothingType?: string;
      detectedColors?: string[];
      styleKeywords?: string[];
      accessoriesDetected?: string[];
      summary?: string;
      matchedProductIds?: string[];
    };

    const validIds = new Set(catalog.map((c) => c.id));
    return res.json({
      clothingType: parsed.clothingType || 'Menswear piece',
      detectedColors: parsed.detectedColors || [],
      styleKeywords: parsed.styleKeywords || [],
      accessoriesDetected: parsed.accessoriesDetected || [],
      summary: parsed.summary || 'Matched based on silhouette, colour palette, and category.',
      matchedProductIds: (parsed.matchedProductIds || []).filter((id) => validIds.has(id)).slice(0, 6),
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error(`Image search error (${status}):`, err instanceof Error ? err.message : err);
    return res.status(status).json({ error: message });
  } finally {
    clearTimeout(timeoutHandle);
  }
});

// ---------------------------------------------------------------------------
// Style Sheru Outfit Harmony Critique (Gemini 4 Hydrogen)
// ---------------------------------------------------------------------------
app.post('/api/ai/style-sheru', rateLimit(25, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
  }

  try {
    const { items, occasion } = req.body as {
      items?: Array<{ slot: string; name: string; brand: string; color: string; price: number }>;
      occasion?: string;
    };

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Select at least one item for Sheru Bhai to evaluate.' });
    }

    const outfitSummary = items
      .slice(0, 10)
      .map((i) => `${i.slot}: ${i.name} by ${i.brand} in ${i.color} (₹${i.price})`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are Sheru Bhai, luxury menswear stylist at ShopMate AI. Evaluate the selected outfit combination honestly and concisely with refined editorial taste.',
      input: `Occasion: ${occasion || 'Smart Casual / Editorial'}\nSelected Outfit Items:\n${outfitSummary}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdictTitle: { type: 'string' },
            stylingNotes: { type: 'string' },
            idealOccasions: { type: 'array', items: { type: 'string' } },
            missingPieceTip: { type: 'string' },
          },
          required: ['verdictTitle', 'stylingNotes', 'idealOccasions', 'missingPieceTip'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    return res.json(parsed);
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error(`Style Sheru critique error (${status}): ${message}`);
    return res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Style Sheru Live Outfit Image Generation Endpoint
// ---------------------------------------------------------------------------
app.post('/api/ai/generate-outfit-look', rateLimit(20, 60_000), (req, res) => {
  const { items } = req.body as {
    items?: Array<{ slot: string; name: string; color: string }>;
  };

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'Select at least one garment or footwear item before generating a look.',
    });
  }

  return res.status(503).json({
    code: 'IMAGE_GENERATION_UNAVAILABLE',
    error:
      'Custom AI outfit image rendering is unavailable because a billing-enabled Gemini image API key was not enabled. Choose one of Sheru Bhai’s 6 verified full-body looks to display an authentic head-to-toe outfit photograph.',
  });
});

// ---------------------------------------------------------------------------
// Natural-Language Search Query Parser (Gemini 4 Hydrogen)
// ---------------------------------------------------------------------------
app.post('/api/ai/parse-search', rateLimit(30, 60_000), async (req, res) => {
  const { query } = req.body as { query?: string };
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ error: 'Search query is required.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
  }

  try {
    const cleanQuery = query.trim().slice(0, 300);
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'Extract structured menswear e-commerce search filters from a customer query. Categories are strictly: Clothing, Footwear, Accessories, Bags, Grooming. Prices are in INR.',
      input: `Parse this search query: "${cleanQuery}"`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            keywords: { type: 'array', items: { type: 'string' } },
            category: { type: 'string' },
            subCategory: { type: 'string' },
            color: { type: 'string' },
            maxPrice: { type: 'number' },
            minPrice: { type: 'number' },
          },
          required: ['keywords'],
        },
      },
    });
    const parsed = JSON.parse(interaction.output_text || '{}');
    return res.json(parsed);
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error(`Parse search error (${status}): ${message}`);
    return res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Razorpay Payment Integration (Server-Side Order Creation & HMAC Verification)
// ---------------------------------------------------------------------------
app.post('/api/payments/razorpay/create-order', requireAuth, async (req, res) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return res.status(503).json({
      configured: false,
      error:
        'Razorpay payment gateway credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.',
      checklist: [
        'Add RAZORPAY_KEY_ID (rzp_test_...) in Settings > Secrets.',
        'Add RAZORPAY_KEY_SECRET in Settings > Secrets.',
        'Restart the server or use Cash on Delivery (COD) for immediate checkout.',
      ],
    });
  }

  try {
    const { amountInRupees, receiptId } = req.body as {
      amountInRupees?: number;
      receiptId?: string;
    };
    if (
      typeof amountInRupees !== 'number' ||
      !Number.isFinite(amountInRupees) ||
      amountInRupees <= 0 ||
      amountInRupees > 1_000_000
    ) {
      return res.status(400).json({ error: 'Invalid payment amount.' });
    }
    const cleanReceipt = String(receiptId || `rcpt_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const amountPaise = Math.round(amountInRupees * 100);

    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: cleanReceipt,
      }),
    });

    const data = (await rzpRes.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
    if (!rzpRes.ok || !data.id) {
      return res.status(502).json({
        error: data.error?.description || 'Failed to create Razorpay order.',
      });
    }

    return res.json({
      configured: true,
      keyId,
      razorpayOrderId: data.id,
      amount: data.amount,
      currency: data.currency || 'INR',
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Razorpay order initialization failed.',
    });
  }
});

app.post('/api/payments/razorpay/verify', requireAuth, (req, res) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return res.status(503).json({
      verified: false,
      error: 'RAZORPAY_KEY_SECRET is not configured on the server.',
    });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (
    typeof razorpay_order_id !== 'string' ||
    typeof razorpay_payment_id !== 'string' ||
    typeof razorpay_signature !== 'string'
  ) {
    return res.status(400).json({ verified: false, error: 'Missing Razorpay signature parameters.' });
  }

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(razorpay_signature, 'utf8');
  const expBuf = Buffer.from(expectedSignature, 'utf8');
  const isValid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

  if (!isValid) {
    return res.status(400).json({
      verified: false,
      error: 'Payment signature verification failed. Order remains unpaid.',
    });
  }

  return res.json({
    verified: true,
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });
});

// ---------------------------------------------------------------------------
// Configurable Courier Tracking Proxy (Never Fabricates Events)
// ---------------------------------------------------------------------------
app.get('/api/tracking/:trackingNumber', requireAuth, async (req, res) => {
  const trackingNumber = String(req.params.trackingNumber || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const courierUrl = process.env.COURIER_TRACKING_API_URL;
  const courierKey = process.env.COURIER_TRACKING_API_KEY;

  if (!courierUrl || !courierKey) {
    return res.json({
      configured: false,
      trackingNumber,
      message:
        'Live courier API credentials (COURIER_TRACKING_API_URL, COURIER_TRACKING_API_KEY) are not configured. Displaying verified ShopMate AI order milestones.',
    });
  }

  try {
    const target = new URL(courierUrl);
    if (target.protocol !== 'https:') {
      return res.status(400).json({ error: 'Courier API URL must use HTTPS.' });
    }
    target.searchParams.set('awb', trackingNumber);
    const upstream = await fetch(target.toString(), {
      headers: { Authorization: `Bearer ${courierKey}` },
    });
    if (!upstream.ok) {
      return res.status(502).json({
        configured: true,
        error: `Courier provider returned HTTP ${upstream.status}`,
      });
    }
    const payload = await upstream.json();
    return res.json({ configured: true, trackingNumber, liveTracking: payload });
  } catch (err) {
    return res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to reach courier tracking endpoint.',
    });
  }
});

// Protected Admin Diagnostics Endpoint
app.get('/api/admin/diagnostics', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    courierConfigured: Boolean(
      process.env.COURIER_TRACKING_API_URL && process.env.COURIER_TRACKING_API_KEY
    ),
    firebaseProjectId,
  });
});

// SEO: Sitemap & Robots.txt
app.get('/robots.txt', (req, res) => {
  const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${origin}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const urls = ['/', '/shop', '/style-sheru', '/contact', '/faq', '/policies'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${origin}${u}</loc><changefreq>daily</changefreq></url>`).join('\n')}
</urlset>`;
  res.type('application/xml').send(xml);
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware or Production Static Serving
// ---------------------------------------------------------------------------
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShopMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShopMate AI server:', err);
  process.exit(1);
});
