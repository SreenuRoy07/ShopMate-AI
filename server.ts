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
// Sheru Bhai AI Stylist (Gemini 4 Hydrogen via Interactions API)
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

app.post('/api/ai/stylist', rateLimit(30, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
  }

  try {
    const { message, history, catalogSnapshot, language } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      catalogSnapshot?: CatalogSnapshotItem[];
      language?: string;
    };

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide a message for Sheru Bhai.' });
    }
    const cleanMessage = message.trim().slice(0, 1000);
    const catalog = Array.isArray(catalogSnapshot) ? catalogSnapshot.slice(0, 50) : [];
    const safeHistory = Array.isArray(history) ? history.slice(-10) : [];

    const catalogText = catalog
      .map(
        (p) =>
          `ID:${p.id} | ${p.name} by ${p.brand} | ${p.category}/${p.subCategory} | ₹${p.price} (MRP ₹${p.originalPrice}, ${p.discountPercent}% off) | Colors:${p.colors.join(',')} | Sizes:${p.sizes.join(',')} | Stock:${p.stock} | Rating:${p.rating}`
      )
      .join('\n');

    const systemInstruction = `You are Sheru Bhai — the iconic anthropomorphic white lion fashion model and personal luxury menswear stylist of ShopMate AI.
Personality:
- Friendly, confident, witty, sharp fashion sense, warm Indian conversational warmth.
- Supports English, Hindi, and Hinglish naturally (match the user's language or Hinglish when appropriate, e.g. "Arey bhai!").
- Budget-conscious and practical: respect price limits strictly, suggest matching full outfits, explain fabric/fit advantages, and offer budget alternatives when relevant.

CRITICAL GROUNDING RULES:
- ONLY recommend products that exist in the PROVIDED CATALOGUE below.
- NEVER invent product IDs, prices, discounts, ratings, or stock counts.
- If no item fits under a tight budget, be honest and recommend the closest available options with exact prices from the catalogue.
- Keep your reply concise, helpful, and structured (2-4 punchy sentences + optional outfit pairing notes).
- Preferred response language hint: ${typeof language === 'string' ? language : 'Auto-detect (English/Hindi/Hinglish)'}.

AVAILABLE SHOPMATE AI CATALOGUE:
${catalogText}`;

    const conversationContext = safeHistory
      .map((h) => `${h.role === 'user' ? 'Customer' : 'Sheru Bhai'}: ${String(h.text).slice(0, 600)}`)
      .join('\n');

    const promptInput = conversationContext
      ? `Conversation so far:\n${conversationContext}\n\nCustomer: ${cleanMessage}`
      : `Customer: ${cleanMessage}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: systemInstruction,
      input: promptInput,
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
              description: 'Exact product IDs from the provided catalogue (max 4).',
            },
            followUpQuestion: {
              type: 'string',
              description: 'One short helpful follow-up question for occasion, size, or budget.',
            },
            suggestedCartIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Product IDs ready for optional add-to-cart confirmation.',
            },
          },
          required: ['reply', 'recommendedProductIds'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}') as {
      reply?: string;
      recommendedProductIds?: string[];
      followUpQuestion?: string;
      suggestedCartIds?: string[];
    };

    const validIds = new Set(catalog.map((c) => c.id));
    const recommendedProductIds = (parsed.recommendedProductIds || []).filter((id) =>
      validIds.has(id)
    );
    const suggestedCartIds = (parsed.suggestedCartIds || []).filter((id) => validIds.has(id));

    return res.json({
      reply:
        parsed.reply ||
        'Arey bhai, tell me your occasion and budget and I will curate a crisp look from our atelier!',
      recommendedProductIds: recommendedProductIds.slice(0, 4),
      followUpQuestion: parsed.followUpQuestion || '',
      suggestedCartIds: suggestedCartIds.slice(0, 4),
    });
  } catch (err) {
    console.error('Sheru AI Stylist error:', err);
    return res.status(502).json({
      error:
        err instanceof Error
          ? `Sheru Bhai could not reach Gemini right now: ${err.message}`
          : 'Sheru Bhai AI Stylist encountered an error.',
    });
  }
});

// ---------------------------------------------------------------------------
// Visual Image Search (Gemini 4 Hydrogen Multimodal)
// ---------------------------------------------------------------------------
app.post('/api/ai/image-search', rateLimit(20, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
  }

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

    const catalog = Array.isArray(catalogSnapshot) ? catalogSnapshot.slice(0, 50) : [];
    const catalogSummary = catalog
      .map(
        (p) =>
          `ID:${p.id} | ${p.name} (${p.brand}) | ${p.category}/${p.subCategory} | Colors:${p.colors.join(',')} | ₹${p.price}`
      )
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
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
    });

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
      matchedProductIds: (parsed.matchedProductIds || []).filter((id) => validIds.has(id)).slice(0, 8),
    });
  } catch (err) {
    console.error('Image search error:', err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Visual search failed.',
    });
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
      model: 'gemini-4-hydrogen',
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
    console.error('Style Sheru critique error:', err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to evaluate outfit right now.',
    });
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
      model: 'gemini-4-hydrogen',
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
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to parse search query.',
    });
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
