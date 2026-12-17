import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ExternalLink,
  Grid,
  Layers,
  Mic,
  MicOff,
  Minus,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  ShoppingBag,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { HistoryTurn, retrieveRelevantProducts } from '../lib/sheruSearch';
import { CartItem, Product } from '../types/shop';
import { SheruProductVisual } from './SheruProductVisual';

interface ChatMessage extends HistoryTurn {
  id: string;
  timestamp: number;
  followUpQuestion?: string;
  actionMode?: 'default' | 'compare' | 'outfit' | 'cart_confirm' | 'cart_remove' | 'discount';
  targetCartItemId?: string;
  imagePreviewUrl?: string;
  isStreaming?: boolean;
  isError?: boolean;
  failedQuery?: string;
}

type ChatScreen =
  | { type: 'chat' }
  | { type: 'categories' }
  | { type: 'category-products'; category: string; title: string; discountOnly?: boolean }
  | { type: 'product-detail'; product: Product }
  | { type: 'outfit-detail'; title: string; products: Product[] }
  | { type: 'compare'; products: Product[] };

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface SheruStylistChatProps {
  open: boolean;
  onSetOpen: (open: boolean) => void;
  onSelectProduct: (product: Product) => void;
  onTryOnSheru?: (product: Product) => void;
  onBuildOutfit?: (products: Product[]) => void;
  onBrowseCatalog?: (category?: string) => void;
  activeProduct?: Product | null;
}

const STARTER_PROMPTS = [
  'Suggest an outfit under ₹2,500.',
  'Show me discounted sneakers.',
  'I want something for office.',
  'Show me black hoodies.',
];

const CHAT_CATEGORIES = [
  { key: 'Clothing', label: 'Clothing', subtitle: 'Shirts, Polos, Blazers, Hoodies & Trousers' },
  { key: 'Footwear', label: 'Footwear', subtitle: 'Sneakers, Loafers, Formal Shoes & Boots' },
  { key: 'Accessories', label: 'Accessories', subtitle: 'Watches, Sunglasses, Belts & Chains' },
  { key: 'Bags', label: 'Bags', subtitle: 'Backpacks, Laptop, Travel & Sling Bags' },
  { key: 'Grooming', label: 'Grooming', subtitle: 'Oud Parfum, Beard Care & Cleansers' },
  { key: 'OFFERS', label: 'Discounted Offers', subtitle: 'Top markdowns & verified atelier deals' },
] as const;

function createWelcomeMessage(): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    timestamp: Date.now(),
    text: 'Hey! Welcome to ShopMate AI — main Sheru Bhai hoon. Ask me for outfits under a budget, discounted picks, comparisons, or styling advice in English, Hindi, or Hinglish!',
  };
}

function formatChatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const SheruStylistChat: React.FC<SheruStylistChatProps> = ({
  open,
  onSetOpen,
  onSelectProduct,
  onTryOnSheru,
  onBuildOutfit,
  onBrowseCatalog,
  activeProduct,
}) => {
  const { user, products, cart, addToCart, removeFromCart, showToast } = useShop();

  const [language, setLanguage] = useState<'Auto' | 'English' | 'Hindi' | 'Hinglish'>('Auto');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
  const [screenStack, setScreenStack] = useState<ChatScreen[]>([{ type: 'chat' }]);

  const [pendingCartProduct, setPendingCartProduct] = useState<{
    msgId: string;
    product: Product;
    size: string;
    color: string;
  } | null>(null);

  const [pendingRemoveItem, setPendingRemoveItem] = useState<{
    msgId: string;
    cartItem: CartItem;
  } | null>(null);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [detailSize, setDetailSize] = useState<string>('');
  const [detailColor, setDetailColor] = useState<string>('');
  const [detailConfirming, setDetailConfirming] = useState(false);
  const [outfitConfirming, setOutfitConfirming] = useState(false);

  const [listening, setListening] = useState(false);
  const [inputNotice, setInputNotice] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const subScrollRef = useRef<HTMLDivElement>(null);
  const chatScrollPosRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const createdConvIdsRef = useRef<Set<string>>(new Set());

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const currentScreen = screenStack[screenStack.length - 1] || { type: 'chat' };

  const userInitial = useMemo(() => {
    const raw = user?.displayName || user?.email || 'You';
    return raw.trim().charAt(0).toUpperCase() || 'Y';
  }, [user]);

  const pushScreen = (next: ChatScreen) => {
    if (currentScreen.type === 'chat' && scrollRef.current) {
      chatScrollPosRef.current = scrollRef.current.scrollTop;
    }
    if (next.type === 'product-detail') {
      setDetailSize(next.product.sizes[0] || 'M');
      setDetailColor(next.product.colors[0] || 'Black');
      setDetailConfirming(false);
    }
    if (next.type === 'outfit-detail') {
      setOutfitConfirming(false);
    }
    setScreenStack((prev) => [...prev, next]);
  };

  const popScreen = () => {
    setScreenStack((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.slice(0, -1);
      if (next[next.length - 1]?.type === 'chat') {
        requestAnimationFrame(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = chatScrollPosRef.current;
          }
        });
      }
      return next;
    });
  };

  const handleOpenFromLauncher = () => {
    setIsMinimized(false);
    onSetOpen(true);
  };

  const handleMinimizeChat = () => {
    setIsMinimized(true);
  };

  const handleCloseChat = () => {
    if (recognitionRef.current && listening) {
      recognitionRef.current.stop();
      setListening(false);
    }
    setIsMinimized(false);
    onSetOpen(false);
  };

  const handleStopRequest = () => {
    if (!inFlightRef.current) return;
    requestSeqRef.current += 1;
    abortControllerRef.current?.abort();
    inFlightRef.current = false;
    setLoading(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.isStreaming
          ? {
              ...m,
              isStreaming: false,
              text: m.text.trim() || 'Response cancelled. Feel free to ask another question!',
            }
          : m
      )
    );
  };

  // Auto-scroll chat feed when messages or loading change while on chat screen
  useEffect(() => {
    if (open && !isMinimized && currentScreen.type === 'chat' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, isMinimized, loading, currentScreen.type]);

  useEffect(() => {
    if (subScrollRef.current && currentScreen.type !== 'chat') {
      subScrollRef.current.scrollTop = 0;
    }
  }, [screenStack.length, currentScreen.type]);

  // Escape key closes chat when open and expanded
  useEffect(() => {
    if (!open || isMinimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsMinimized(false);
        onSetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isMinimized, onSetOpen]);

  // Cleanup active streams / speech recognition on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      recognitionRef.current?.stop();
    };
  }, []);

  const persistTurnToFirestore = async (convId: string, msg: ChatMessage) => {
    if (!user || !user.emailVerified) return;
    try {
      const convRef = doc(db, 'conversations', convId);
      if (!createdConvIdsRef.current.has(convId)) {
        await setDoc(convRef, {
          id: convId,
          userId: user.uid,
          title: 'Sheru Bhai Stylist Session',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdConvIdsRef.current.add(convId);
      } else {
        await updateDoc(convRef, {
          updatedAt: serverTimestamp(),
        });
      }
      await setDoc(doc(collection(db, 'conversations', convId, 'messages'), msg.id), {
        id: msg.id,
        conversationId: convId,
        userId: user.uid,
        role: msg.role,
        text: msg.text.slice(0, 3900),
        productIds: (msg.recommendedProductIds || []).slice(0, 10),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking persistence
    }
  };

  const handleResetChat = () => {
    if (inFlightRef.current) {
      requestSeqRef.current += 1;
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
      setLoading(false);
    }
    setConversationId(null);
    setPendingCartProduct(null);
    setPendingRemoveItem(null);
    setCompareIds([]);
    setInputNotice(null);
    setScreenStack([{ type: 'chat' }]);
    setMessages([createWelcomeMessage()]);
  };

  const toggleCompareProduct = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) {
        showToast('You can compare up to 3 pieces at a time.', 'neutral');
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  const sendMessage = async (textOverride?: string, isRetry = false) => {
    const queryText = (textOverride ?? input).trim();
    if (!queryText || inFlightRef.current || loading) return;

    if (currentScreen.type !== 'chat') {
      setScreenStack([{ type: 'chat' }]);
    }

    const mySeq = ++requestSeqRef.current;
    inFlightRef.current = true;
    setLoading(true);
    setPendingCartProduct(null);
    setPendingRemoveItem(null);
    setInputNotice(null);

    const activeConvId =
      conversationId || `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (!conversationId) setConversationId(activeConvId);

    const shownIds = Array.from(
      new Set(messages.flatMap((m) => m.recommendedProductIds || []))
    );

    const baseHistory = isRetry ? messages.filter((m) => !m.isError) : messages;

    const retrieval = retrieveRelevantProducts(queryText, baseHistory, products, {
      activeProduct,
      excludedIds: shownIds,
      cartItems: cart,
    });

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      timestamp: Date.now(),
      text: queryText,
      queryMeta: {
        intent: retrieval.intent,
        subCategories: retrieval.subCategories,
        colors: retrieval.colors,
        budgetMax: retrieval.budgetMax,
        occasion: retrieval.occasion,
        discountOnly: retrieval.discountOnly,
      },
    };

    const assistantMsgId = `msg_${Date.now()}_a`;
    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      timestamp: Date.now(),
      text: '',
      isStreaming: true,
      actionMode: retrieval.actionMode,
    };

    const nextHistory = isRetry ? [...baseHistory, userMsg] : [...messages, userMsg];

    setMessages([...nextHistory, placeholderAssistant]);
    if (!textOverride && !isRetry) setInput('');
    void persistTurnToFirestore(activeConvId, userMsg);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 22_000);

    const cartSummaryText =
      cart.length > 0
        ? cart.map((c) => `${c.name} (${c.size}/${c.color}, qty ${c.quantity}, ₹${c.price})`).join('; ')
        : undefined;

    try {
      const response = await fetch('/api/ai/stylist/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: queryText,
          language,
          intent: retrieval.intent,
          actionMode: retrieval.actionMode,
          budgetMax: retrieval.budgetMax,
          outfitComboSummary: retrieval.outfitComboSummary,
          noExactMatch: retrieval.noExactMatch,
          activeProductSummary: activeProduct
            ? `${activeProduct.name} (${activeProduct.subCategory}, ₹${activeProduct.price}, colors: ${activeProduct.colors.join('/')})`
            : undefined,
          cartSummary: cartSummaryText,
          history: nextHistory
            .filter((m) => !m.isError && m.id !== 'welcome')
            .slice(-6)
            .map((m) => ({ role: m.role, text: m.text })),
          candidates: retrieval.candidates,
          fallbackSuggestedIds: retrieval.fallbackSuggestedIds,
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        let errMessage = 'Sheru Bhai could not respond right now. Please tap Retry.';
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) errMessage = errJson.error;
        } catch {
          // Ignore non-JSON error body
        }
        throw new Error(errMessage);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let accumulatedText = '';
      let finalProductIds: string[] = [];
      let followUpQuestion = '';
      let finalMode: ChatMessage['actionMode'] = retrieval.actionMode;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (mySeq !== requestSeqRef.current) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split('\n\n');
        sseBuffer = events.pop() || '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const parsed = JSON.parse(jsonStr) as {
            type?: string;
            text?: string;
            error?: string;
            recommendedProductIds?: string[];
            followUpQuestion?: string;
            actionMode?: ChatMessage['actionMode'];
          };

          if (parsed.type === 'start') {
            continue;
          }

          if (parsed.type === 'error') {
            throw new Error(parsed.error || 'Sheru Bhai encountered an issue. Please tap Retry.');
          }

          if (parsed.type === 'delta' && parsed.text) {
            accumulatedText += parsed.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: accumulatedText, isStreaming: true } : m
              )
            );
          } else if (parsed.type === 'done') {
            finalProductIds = Array.isArray(parsed.recommendedProductIds)
              ? parsed.recommendedProductIds
              : [];
            followUpQuestion = parsed.followUpQuestion || '';
            if (parsed.actionMode) finalMode = parsed.actionMode;
          }
        }
      }

      window.clearTimeout(timeoutId);
      if (mySeq !== requestSeqRef.current) return;

      const finalText =
        accumulatedText.trim() ||
        'Arey bhai, tell me your budget or style preference and I will pull sharp picks from our collection!';

      const completedMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        timestamp: Date.now(),
        text: finalText,
        recommendedProductIds: finalProductIds,
        followUpQuestion: followUpQuestion || undefined,
        actionMode: finalMode,
        targetCartItemId: retrieval.targetCartItemId,
        isStreaming: false,
      };

      setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? completedMsg : m)));

      if (finalMode === 'cart_confirm' && finalProductIds.length > 0) {
        const targetProd = productMap.get(finalProductIds[0]);
        if (targetProd) {
          setPendingCartProduct({
            msgId: assistantMsgId,
            product: targetProd,
            size: retrieval.requestedSize && targetProd.sizes.includes(retrieval.requestedSize)
              ? retrieval.requestedSize
              : targetProd.sizes[0] || 'M',
            color: targetProd.colors[0] || 'Black',
          });
        }
      }

      if (finalMode === 'cart_remove' && retrieval.targetCartItemId) {
        const ci = cart.find((item) => item.id === retrieval.targetCartItemId);
        if (ci) {
          setPendingRemoveItem({ msgId: assistantMsgId, cartItem: ci });
        }
      }

      void persistTurnToFirestore(activeConvId, completedMsg);
    } catch (err) {
      window.clearTimeout(timeoutId);
      if (mySeq !== requestSeqRef.current) return;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const friendlyText = isAbort
        ? 'That took a bit too long — Sheru Bhai could not reach our styling server in time.'
        : err instanceof Error
        ? err.message
        : 'Connection issue while reaching Sheru Bhai. Please check your internet and retry.';

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: friendlyText,
                isStreaming: false,
                isError: true,
                failedQuery: queryText,
              }
            : m
        )
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (mySeq === requestSeqRef.current) {
        inFlightRef.current = false;
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleVoiceInput = () => {
    setInputNotice(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setInputNotice('Voice typing is not supported in this browser. Please type your request below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.lang = language === 'Hindi' ? 'hi-IN' : language === 'English' ? 'en-US' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setListening(false);
      };

      rec.onerror = (err) => {
        setListening(false);
        if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
          setInputNotice('Microphone access was blocked. Allow mic permission or type your question.');
        } else {
          setInputNotice('Could not hear clearly. Please try speaking again or type your message.');
        }
      };

      rec.onend = () => setListening(false);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setInputNotice('Unable to start voice input right now.');
    }
  };

  const handleChatImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || inFlightRef.current || loading) return;

    setInputNotice(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setInputNotice('Please upload a JPEG, PNG, or WebP outfit photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setInputNotice('Image exceeds the 4MB upload limit.');
      return;
    }

    if (currentScreen.type !== 'chat') {
      setScreenStack([{ type: 'chat' }]);
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      const mySeq = ++requestSeqRef.current;
      inFlightRef.current = true;
      setLoading(true);

      const userMsgId = `msg_${Date.now()}_u_img`;
      const assistantMsgId = `msg_${Date.now()}_a_img`;
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        timestamp: Date.now(),
        text: 'Find matching pieces for this look.',
        imagePreviewUrl: dataUrl,
      };
      const placeholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        timestamp: Date.now(),
        text: '',
        isStreaming: true,
      };

      setMessages((prev) => [...prev, userMsg, placeholder]);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 22_000);

      try {
        const res = await fetch('/api/ai/image-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: file.type,
            catalogSnapshot: products.slice(0, 40).map((p) => ({
              id: p.id,
              name: p.name,
              brand: p.brand,
              category: p.category,
              subCategory: p.subCategory,
              price: p.price,
              originalPrice: p.originalPrice,
              discountPercent: p.discountPercent,
              colors: p.colors,
              sizes: p.sizes,
              stock: p.stock,
              rating: p.rating,
            })),
          }),
        });

        const data = (await res.json()) as {
          clothingType?: string;
          detectedColors?: string[];
          summary?: string;
          matchedProductIds?: string[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Could not analyze that outfit image.');
        }

        if (mySeq !== requestSeqRef.current) return;

        const colorText = data.detectedColors?.length
          ? ` Colours spotted: ${data.detectedColors.join(', ')}.`
          : '';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: `${data.summary || `Matched ${data.clothingType || 'menswear'} from our collection.`}${colorText}`,
                  recommendedProductIds: (data.matchedProductIds || []).slice(0, 4),
                  isStreaming: false,
                  followUpQuestion: 'Would you like to build a full outfit with these picks?',
                }
              : m
          )
        );
      } catch (err) {
        if (mySeq !== requestSeqRef.current) return;
        const msg =
          err instanceof Error && err.name === 'AbortError'
            ? 'Visual search took too long. Please upload a clearer photo or try a text search.'
            : err instanceof Error
            ? err.message
            : 'Unable to analyze uploaded image right now.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, text: msg, isStreaming: false, isError: true }
              : m
          )
        );
      } finally {
        window.clearTimeout(timeoutId);
        if (mySeq === requestSeqRef.current) {
          inFlightRef.current = false;
          abortControllerRef.current = null;
          setLoading(false);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmAddToCart = async (product: Product, size: string, color: string) => {
    try {
      await addToCart(product, size || product.sizes[0], color || product.colors[0], 1);
      setPendingCartProduct(null);
      setDetailConfirming(false);
    } catch {
      showToast('Could not add item to bag right now. Please try again.', 'error');
    }
  };

  const handleConfirmRemoveFromCart = async (cartItem: CartItem) => {
    try {
      await removeFromCart(cartItem.id);
      setPendingRemoveItem(null);
    } catch {
      showToast('Could not remove item right now. Please try again.', 'error');
    }
  };

  const handleConfirmOutfitToCart = async (items: Product[]) => {
    try {
      for (const item of items) {
        if (item.stock > 0) {
          await addToCart(item, item.sizes[0], item.colors[0], 1);
        }
      }
      setOutfitConfirming(false);
      showToast(`Added ${items.length}-piece outfit to your bag.`, 'success');
    } catch {
      showToast('Failed to add complete outfit to bag. Please try again.', 'error');
    }
  };

  const compareProducts = useMemo(
    () => compareIds.map((id) => productMap.get(id)).filter((p): p is Product => Boolean(p)),
    [compareIds, productMap]
  );

  // Reusable Product Card inside chatbot views
  const renderProductCard = (prod: Product, msgId: string) => {
    const hasDiscount = prod.originalPrice > prod.price;
    const isConfirming =
      pendingCartProduct?.msgId === msgId && pendingCartProduct.product.id === prod.id;
    const cartEntry = cart.find((c) => c.productId === prod.id);
    const isRemovingThis =
      pendingRemoveItem?.msgId === msgId && pendingRemoveItem.cartItem.productId === prod.id;
    const isCompared = compareIds.includes(prod.id);

    return (
      <div
        key={`${msgId}_${prod.id}`}
        className="bg-white border border-[#DED7CA] p-2.5 space-y-2 transition-colors hover:border-[#A68446]"
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => pushScreen({ type: 'product-detail', product: prod })}
            aria-label={`View ${prod.name}`}
            className="w-16 shrink-0 block"
          >
            <SheruProductVisual product={prod} aspectClass="aspect-[3/4]" />
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-[#6B655D]">
              <span className="truncate">
                {prod.brand} · {prod.subCategory}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#18181B] font-mono tabular-nums shrink-0">
                <Star className="w-2.5 h-2.5 text-[#A68446]" fill="#A68446" />
                {prod.rating.toFixed(1)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => pushScreen({ type: 'product-detail', product: prod })}
              className="text-left text-xs font-semibold text-[#18181B] hover:text-[#7D612C] line-clamp-2"
            >
              {prod.name}
            </button>

            <div className="flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums text-xs">
              <span className="font-semibold text-[#18181B]">
                ₹{prod.price.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-[11px] text-[#8E877D] line-through">
                    ₹{prod.originalPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] font-medium text-[#7D612C]">
                    {prod.discountPercent}% OFF
                  </span>
                </>
              )}
              <span
                className={`text-[10px] ml-auto font-sans ${
                  prod.stock > 0 ? 'text-[#4D5B47]' : 'text-red-700'
                }`}
              >
                {prod.stock > 0 ? `In Stock (${prod.stock})` : 'Out of Stock'}
              </span>
            </div>

            <p className="text-[10px] text-[#6B655D] truncate">
              Sizes: {prod.sizes.slice(0, 4).join(', ')} · Colours: {prod.colors.slice(0, 3).join(', ')}
            </p>

            {/* Product Action Row */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                disabled={prod.stock === 0}
                onClick={() => {
                  setPendingRemoveItem(null);
                  setPendingCartProduct(
                    isConfirming
                      ? null
                      : {
                          msgId,
                          product: prod,
                          size: prod.sizes[0] || 'M',
                          color: prod.colors[0] || 'Black',
                        }
                  );
                }}
                className="px-2.5 py-1.5 bg-[#18181B] text-white text-[10px] uppercase tracking-wider inline-flex items-center gap-1 hover:bg-[#3F3F46] disabled:opacity-40"
              >
                <ShoppingBag className="w-3 h-3" />
                <span>{isConfirming ? 'Cancel' : 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                onClick={() => pushScreen({ type: 'product-detail', product: prod })}
                className="px-2.5 py-1.5 border border-[#D4CCB9] bg-[#F8F6F2] text-[#18181B] text-[10px] uppercase tracking-wider hover:border-[#18181B]"
              >
                View Product
              </button>

              <button
                type="button"
                onClick={() => toggleCompareProduct(prod.id)}
                className={`px-2 py-1.5 border text-[10px] uppercase tracking-wider transition-colors ${
                  isCompared
                    ? 'border-[#7D612C] bg-[#7D612C] text-white'
                    : 'border-[#DED7CA] bg-white text-[#6B655D] hover:text-[#18181B]'
                }`}
              >
                {isCompared ? 'Compared' : 'Compare'}
              </button>

              {cartEntry && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingCartProduct(null);
                    setPendingRemoveItem(
                      isRemovingThis ? null : { msgId, cartItem: cartEntry }
                    );
                  }}
                  className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-red-700 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Inline Add-to-Cart Confirmation Bar */}
        {isConfirming && pendingCartProduct && (
          <div className="pt-2 border-t border-[#ECE6DA] bg-[#F8F6F2] p-2 space-y-2 text-[11px]">
            <p className="font-medium text-[#18181B]">
              Confirm size &amp; colour to add {prod.name}:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select size"
                value={pendingCartProduct.size}
                onChange={(e) =>
                  setPendingCartProduct((prev) =>
                    prev ? { ...prev, size: e.target.value } : null
                  )
                }
                className="px-2 py-1 bg-white border border-[#D4CCB9] text-[11px]"
              >
                {prod.sizes.map((s) => (
                  <option key={s} value={s}>
                    Size: {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select colour"
                value={pendingCartProduct.color}
                onChange={(e) =>
                  setPendingCartProduct((prev) =>
                    prev ? { ...prev, color: e.target.value } : null
                  )
                }
                className="px-2 py-1 bg-white border border-[#D4CCB9] text-[11px]"
              >
                {prod.colors.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  void handleConfirmAddToCart(
                    prod,
                    pendingCartProduct.size,
                    pendingCartProduct.color
                  )
                }
                className="ml-auto px-3 py-1.5 bg-[#7D612C] text-white uppercase tracking-wider text-[10px] inline-flex items-center gap-1 hover:bg-[#5E481F]"
              >
                <Check className="w-3 h-3" />
                <span>Confirm ₹{prod.price.toLocaleString('en-IN')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Inline Remove-from-Cart Confirmation Bar */}
        {isRemovingThis && pendingRemoveItem && (
          <div className="pt-2 border-t border-red-200 bg-red-50/70 p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-red-900 font-medium">
              Remove {pendingRemoveItem.cartItem.name} ({pendingRemoveItem.cartItem.size}) from bag?
            </span>
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                onClick={() => setPendingRemoveItem(null)}
                className="px-2.5 py-1 bg-white border border-[#D4CCB9] text-[#18181B] text-[10px] uppercase tracking-wider"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRemoveFromCart(pendingRemoveItem.cartItem)}
                className="px-2.5 py-1 bg-red-700 text-white text-[10px] uppercase tracking-wider hover:bg-red-800"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Floating Launcher (Visible when Closed OR Minimized) */}
      {(!open || isMinimized) && (
        <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleOpenFromLauncher}
            aria-label={
              isMinimized
                ? 'Resume Ask Sheru Bhai AI Stylist'
                : 'Open Ask Sheru Bhai AI Stylist'
            }
            className="flex items-center gap-3 bg-[#18181B] text-white pl-2 pr-4 py-2 border border-[#A68446]/70 shadow-xl hover:bg-[#27272A] transition-colors"
          >
            <img
              src={SHERU_ASSETS.accessories}
              alt="Sheru Bhai"
              className="w-10 h-10 object-cover object-top border border-[#A68446]"
            />
            <div className="text-left">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#D4B475]">
                {isMinimized
                  ? loading
                    ? 'Replying...'
                    : `Chat Minimized · ${Math.max(0, messages.length - 1)} msgs`
                  : 'AI Stylist'}
              </p>
              <p className="text-xs font-semibold whitespace-nowrap">
                {isMinimized ? 'Resume Sheru Bhai' : 'Ask Sheru Bhai'}
              </p>
            </div>
          </button>

          {isMinimized && (
            <button
              type="button"
              onClick={handleCloseChat}
              title="Close chat"
              aria-label="Close minimized AI Stylist"
              className="w-10 h-[58px] bg-[#18181B] text-white border border-[#A68446]/70 shadow-xl flex items-center justify-center hover:bg-white hover:text-[#18181B] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Expanded Chatbot Drawer */}
      {open && !isMinimized && (
        <aside
          aria-label="Sheru Bhai AI Stylist Chat"
          className="fixed bottom-0 right-0 sm:bottom-5 sm:right-5 z-[60] w-full sm:w-[460px] h-[100dvh] sm:h-[min(calc(100dvh-2.5rem),670px)] bg-[#F8F6F2] border border-[#DED7CA] shadow-2xl flex flex-col"
        >
          {/* Top Header */}
          <div className="bg-[#18181B] text-white px-3.5 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {screenStack.length > 1 ? (
                <button
                  type="button"
                  onClick={popScreen}
                  aria-label="Back to previous chatbot screen"
                  className="h-9 px-2.5 inline-flex items-center gap-1.5 border border-white/25 bg-white/10 text-white text-xs font-medium hover:bg-white hover:text-[#18181B] transition-colors shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <img
                  src={SHERU_ASSETS.accessories}
                  alt="Sheru Bhai AI Stylist"
                  className="w-9 h-9 object-cover object-top border border-[#A68446] shrink-0"
                />
              )}

              <div className="min-w-0">
                <h2 className="font-serif text-base sm:text-lg font-semibold leading-none truncate">
                  {currentScreen.type === 'chat'
                    ? 'Sheru Bhai AI Stylist'
                    : currentScreen.type === 'categories'
                    ? 'Browse Categories'
                    : currentScreen.type === 'category-products'
                    ? currentScreen.title
                    : currentScreen.type === 'product-detail'
                    ? currentScreen.product.name
                    : currentScreen.type === 'outfit-detail'
                    ? currentScreen.title
                    : 'Compare Pieces'}
                </h2>
                <p className="text-[11px] text-[#D4B475] mt-1 truncate">
                  {currentScreen.type === 'chat'
                    ? 'English · Hindi · Hinglish'
                    : 'Conversation preserved · Tap Back anytime'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {currentScreen.type === 'chat' && (
                <select
                  aria-label="Stylist language"
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as 'Auto' | 'English' | 'Hindi' | 'Hinglish')
                  }
                  className="bg-[#27272A] text-white text-[11px] px-2 py-1.5 border border-white/15"
                >
                  <option value="Auto">Auto</option>
                  <option value="Hinglish">Hinglish</option>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                </select>
              )}
              <button
                type="button"
                onClick={handleResetChat}
                title="New conversation"
                aria-label="Reset conversation"
                className="w-8 h-8 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleMinimizeChat}
                title="Minimize chat"
                aria-label="Minimize AI Stylist"
                className="w-8 h-8 flex items-center justify-center border border-white/20 text-white hover:bg-white/15 transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCloseChat}
                title="Close chat (Esc)"
                aria-label="Close AI Stylist"
                className="w-9 h-9 flex items-center justify-center border border-white/30 bg-white/10 text-white hover:bg-white hover:text-[#18181B] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Utility Bar on Chat Home (Instant Local Navigation — Zero API Calls) */}
          {currentScreen.type === 'chat' && (
            <div className="bg-[#F1EDE4] border-b border-[#DED7CA] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => pushScreen({ type: 'categories' })}
                className="px-2.5 py-1 bg-white border border-[#DED7CA] text-[11px] text-[#18181B] hover:border-[#18181B] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Grid className="w-3 h-3 text-[#7D612C]" />
                <span>Categories</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  pushScreen({
                    type: 'category-products',
                    category: 'OFFERS',
                    title: 'Discounted Offers',
                    discountOnly: true,
                  })
                }
                className="px-2.5 py-1 bg-white border border-[#DED7CA] text-[11px] text-[#18181B] hover:border-[#18181B] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Tag className="w-3 h-3 text-[#7D612C]" />
                <span>Offers</span>
              </button>
              {compareProducts.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    pushScreen({ type: 'compare', products: compareProducts })
                  }
                  className="px-2.5 py-1 bg-[#18181B] text-white text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Scale className="w-3 h-3 text-[#D4B475]" />
                  <span>Compare ({compareProducts.length})</span>
                </button>
              )}
              {onBrowseCatalog && (
                <button
                  type="button"
                  onClick={() => {
                    onBrowseCatalog('All');
                    setIsMinimized(true);
                  }}
                  className="px-2.5 py-1 bg-white border border-[#DED7CA] text-[11px] text-[#18181B] hover:border-[#18181B] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ml-auto"
                >
                  <Sparkles className="w-3 h-3 text-[#7D612C]" />
                  <span>Full Store</span>
                </button>
              )}
            </div>
          )}

          {/* MAIN CHAT VIEW */}
          {currentScreen.type === 'chat' && (
            <>
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {messages.map((msg) => {
                  const recommended = (msg.recommendedProductIds || [])
                    .map((id) => productMap.get(id))
                    .filter((p): p is Product => Boolean(p));

                  const outfitTotal = recommended.reduce((acc, p) => acc + p.price, 0);
                  const isUser = msg.role === 'user';

                  return (
                    <div
                      key={msg.id}
                      className={`animate-chat-message flex flex-col ${
                        isUser ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`flex items-end gap-2 max-w-[94%] ${
                          isUser ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {/* Avatar */}
                        {isUser ? (
                          <div
                            aria-hidden="true"
                            className="w-7 h-7 bg-[#18181B] text-white border border-[#A68446]/60 flex items-center justify-center text-[11px] font-semibold shrink-0"
                          >
                            {user ? userInitial : <UserIcon className="w-3.5 h-3.5" />}
                          </div>
                        ) : (
                          <img
                            src={SHERU_ASSETS.accessories}
                            alt="Sheru Bhai"
                            className="w-7 h-7 object-cover object-top border border-[#A68446] shrink-0"
                          />
                        )}

                        <div className="space-y-1 min-w-0">
                          <div
                            className={`px-3.5 py-2.5 text-sm leading-relaxed ${
                              isUser
                                ? 'bg-[#18181B] text-white'
                                : msg.isError
                                ? 'bg-red-50 border border-red-200 text-red-900'
                                : 'bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B]'
                            }`}
                          >
                            {msg.imagePreviewUrl && (
                              <img
                                src={msg.imagePreviewUrl}
                                alt="Uploaded outfit reference"
                                className="w-28 h-32 object-cover border border-white/20 mb-2"
                              />
                            )}

                            {msg.isStreaming && !msg.text ? (
                              <div className="flex items-center gap-2 text-xs text-[#6B655D] py-0.5">
                                <span className="inline-flex gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#7D612C] animate-bounce" />
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#7D612C] animate-bounce [animation-delay:120ms]" />
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#7D612C] animate-bounce [animation-delay:240ms]" />
                                </span>
                                <span>Sheru Bhai is styling...</span>
                              </div>
                            ) : (
                              <p className="whitespace-pre-line">{msg.text}</p>
                            )}

                            {msg.isError && msg.failedQuery && (
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void sendMessage(msg.failedQuery, true)}
                                className="mt-2.5 px-3 py-1.5 bg-[#18181B] text-white text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-[#3F3F46] disabled:opacity-40"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            )}

                            {msg.followUpQuestion && !msg.isStreaming && (
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void sendMessage(msg.followUpQuestion)}
                                className="mt-2 pt-2 border-t border-[#DED7CA] text-left block w-full text-xs text-[#7D612C] font-medium hover:underline disabled:opacity-50"
                              >
                                {msg.followUpQuestion}
                              </button>
                            )}
                          </div>

                          <p
                            className={`text-[10px] font-mono tabular-nums text-[#8E877D] ${
                              isUser ? 'text-right' : 'text-left'
                            }`}
                          >
                            {isUser ? 'You' : 'Sheru Bhai'} · {formatChatTime(msg.timestamp)}
                          </p>
                        </div>
                      </div>

                      {/* Side-by-side Compare Table */}
                      {!msg.isStreaming && msg.actionMode === 'compare' && recommended.length >= 2 && (
                        <div className="mt-2.5 w-full bg-white border border-[#DED7CA] overflow-x-auto">
                          <div className="px-3 py-2 bg-[#F1EDE4] border-b border-[#DED7CA] flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#7D612C] font-semibold">
                            <span>Side-by-Side Comparison</span>
                            <button
                              type="button"
                              onClick={() =>
                                pushScreen({ type: 'compare', products: recommended })
                              }
                              className="underline text-[#18181B] hover:text-[#7D612C]"
                            >
                              Full View
                            </button>
                          </div>
                          <table className="w-full text-[11px] text-left">
                            <thead>
                              <tr className="border-b border-[#ECE6DA] text-[#6B655D]">
                                <th className="p-2 font-medium">Spec</th>
                                {recommended.slice(0, 2).map((p) => (
                                  <th key={p.id} className="p-2 font-semibold text-[#18181B]">
                                    {p.brand}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE6DA]">
                              <tr>
                                <td className="p-2 text-[#6B655D]">Piece</td>
                                {recommended.slice(0, 2).map((p) => (
                                  <td key={p.id} className="p-2 font-medium text-[#18181B]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        pushScreen({ type: 'product-detail', product: p })
                                      }
                                      className="text-left hover:text-[#7D612C] underline"
                                    >
                                      {p.name}
                                    </button>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <td className="p-2 text-[#6B655D]">Price</td>
                                {recommended.slice(0, 2).map((p) => (
                                  <td key={p.id} className="p-2 font-mono tabular-nums">
                                    <span className="font-semibold text-[#18181B]">
                                      ₹{p.price.toLocaleString('en-IN')}
                                    </span>{' '}
                                    {p.originalPrice > p.price && (
                                      <span className="text-[#8E877D] line-through">
                                        ₹{p.originalPrice.toLocaleString('en-IN')}
                                      </span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <td className="p-2 text-[#6B655D]">Discount</td>
                                {recommended.slice(0, 2).map((p) => (
                                  <td key={p.id} className="p-2 text-[#7D612C] font-medium">
                                    {p.discountPercent > 0 ? `${p.discountPercent}% OFF` : '—'}
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <td className="p-2 text-[#6B655D]">Stock</td>
                                {recommended.slice(0, 2).map((p) => (
                                  <td key={p.id} className="p-2">
                                    {p.stock > 0 ? `${p.stock} left` : 'Out of stock'}
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <td className="p-2 text-[#6B655D]">Colours</td>
                                {recommended.slice(0, 2).map((p) => (
                                  <td key={p.id} className="p-2">
                                    {p.colors.join(', ')}
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Clickable Product Cards */}
                      {!msg.isStreaming && recommended.length > 0 && (
                        <div className="mt-2.5 w-full space-y-2">
                          {recommended.map((prod) => renderProductCard(prod, msg.id))}

                          {recommended.length >= 2 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              {msg.actionMode === 'outfit' && (
                                <span className="text-[11px] font-mono tabular-nums text-[#6B655D]">
                                  Outfit Total: ₹{outfitTotal.toLocaleString('en-IN')}
                                </span>
                              )}
                              <div className="flex flex-wrap gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  onClick={() =>
                                    pushScreen({
                                      type: 'outfit-detail',
                                      title: 'Curated Outfit Look',
                                      products: recommended,
                                    })
                                  }
                                  className="px-2.5 py-1.5 bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B] text-[10px] uppercase tracking-wider inline-flex items-center gap-1 hover:border-[#18181B]"
                                >
                                  <Layers className="w-3 h-3 text-[#7D612C]" />
                                  <span>View Outfit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() => void sendMessage('Show me more options.')}
                                  className="px-2.5 py-1.5 border border-[#D4CCB9] bg-white text-[#18181B] text-[10px] uppercase tracking-wider inline-flex items-center gap-1 hover:border-[#18181B] disabled:opacity-40"
                                >
                                  <span>More Options</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Starter Question Chips */}
              {messages.length <= 2 && (
                <div className="px-3.5 pb-2 flex flex-wrap gap-1.5 shrink-0">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(prompt)}
                      className="text-[11px] px-2.5 py-1 bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B] hover:border-[#18181B] text-left disabled:opacity-40"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {inputNotice && (
                <div className="mx-3.5 mb-2 px-3 py-1.5 bg-[#F1EDE4] border border-[#DED7CA] text-[11px] text-[#7D612C] flex items-center justify-between gap-2 shrink-0">
                  <span>{inputNotice}</span>
                  <button
                    type="button"
                    onClick={() => setInputNotice(null)}
                    aria-label="Dismiss notice"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Input Bar with Voice Mic, Image Upload, Clear Input, and Send / Stop */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="border-t border-[#DED7CA] bg-white p-2.5 flex items-center gap-1.5 shrink-0"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleChatImageUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload outfit photo for visual search"
                  aria-label="Upload image for visual search"
                  className="w-9 h-10 bg-[#F8F6F2] border border-[#D4CCB9] text-[#18181B] flex items-center justify-center hover:border-[#18181B] disabled:opacity-40 shrink-0"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleVoiceInput}
                  title="Voice input"
                  aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                  className={`w-9 h-10 border flex items-center justify-center shrink-0 transition-colors ${
                    listening
                      ? 'bg-[#7D612C] border-[#7D612C] text-white'
                      : 'bg-[#F8F6F2] border-[#D4CCB9] text-[#18181B] hover:border-[#18181B]'
                  } disabled:opacity-40`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <div className="relative flex-1 flex items-center bg-[#F8F6F2] border border-[#D4CCB9] focus-within:border-[#18181B]">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      listening
                        ? 'Listening...'
                        : 'Ask Sheru Bhai (e.g. outfit under ₹2,500)...'
                    }
                    className="w-full text-sm px-2.5 py-2 bg-transparent focus:outline-none"
                  />
                  {input && (
                    <button
                      type="button"
                      onClick={() => setInput('')}
                      aria-label="Clear message input"
                      className="px-2 text-[#6B655D] hover:text-[#18181B]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {loading ? (
                  <button
                    type="button"
                    onClick={handleStopRequest}
                    title="Stop response"
                    aria-label="Cancel current request"
                    className="h-10 px-3 bg-[#7D612C] text-white flex items-center justify-center hover:bg-[#5E481F] shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message to Sheru Bhai"
                    className="h-10 px-3.5 bg-[#18181B] text-white flex items-center justify-center hover:bg-[#3F3F46] disabled:opacity-40 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </form>
            </>
          )}

          {/* SUB-SCREEN 1: CATEGORIES SELECTION */}
          {currentScreen.type === 'categories' && (
            <div ref={subScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              <p className="text-xs text-[#6B655D]">
                Select a menswear collection to browse inside the stylist, or return Back to your chat anytime.
              </p>
              <div className="space-y-2">
                {CHAT_CATEGORIES.map((cat) => {
                  const count =
                    cat.key === 'OFFERS'
                      ? products.filter((p) => p.discountPercent > 0).length
                      : products.filter((p) => p.category === cat.key).length;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() =>
                        pushScreen({
                          type: 'category-products',
                          category: cat.key,
                          title: cat.label,
                          discountOnly: cat.key === 'OFFERS',
                        })
                      }
                      className="w-full text-left bg-white border border-[#DED7CA] p-3.5 hover:border-[#18181B] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-serif text-lg text-[#18181B] leading-tight">
                          {cat.label}
                        </p>
                        <p className="text-xs text-[#6B655D] mt-0.5 truncate">{cat.subtitle}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-[#7D612C]">
                        <span>{count}</span>
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUB-SCREEN 2: CATEGORY / OFFERS PRODUCT LIST */}
          {currentScreen.type === 'category-products' && (
            <div ref={subScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {(() => {
                const list = currentScreen.discountOnly
                  ? [...products]
                      .filter((p) => p.discountPercent > 0)
                      .sort((a, b) => b.discountPercent - a.discountPercent)
                  : products.filter((p) => p.category === currentScreen.category);

                if (list.length === 0) {
                  return (
                    <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5 text-center space-y-2">
                      <p className="text-sm text-[#18181B]">
                        No items currently available in this section.
                      </p>
                      <button
                        type="button"
                        onClick={popScreen}
                        className="px-4 py-2 bg-[#18181B] text-white text-xs uppercase tracking-wider"
                      >
                        Go Back
                      </button>
                    </div>
                  );
                }

                return (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#6B655D] px-0.5">
                      <span>{list.length} real atelier pieces</span>
                      {onBrowseCatalog && (
                        <button
                          type="button"
                          onClick={() => {
                            onBrowseCatalog(
                              currentScreen.discountOnly ? 'All' : currentScreen.category
                            );
                            setIsMinimized(true);
                          }}
                          className="text-[#7D612C] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Open on Website</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {list.slice(0, 16).map((p) =>
                      renderProductCard(p, `cat_${currentScreen.category}`)
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* SUB-SCREEN 3: IN-CHAT PRODUCT DETAILS */}
          {currentScreen.type === 'product-detail' && (() => {
            const p = currentScreen.product;
            const hasDiscount = p.originalPrice > p.price;
            const activeColor = detailColor || p.colors[0] || 'Black';
            const activeSize = detailSize || p.sizes[0] || 'M';

            return (
              <div ref={subScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="flex gap-4">
                  <div className="w-32 shrink-0">
                    <SheruProductVisual
                      product={p}
                      selectedColor={activeColor}
                      aspectClass="aspect-[3/4]"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[11px] uppercase tracking-[0.15em] text-[#7D612C]">
                      {p.brand} · {p.subCategory}
                    </p>
                    <h3 className="font-serif text-xl text-[#18181B] leading-snug">{p.name}</h3>

                    <div className="flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-lg font-semibold text-[#18181B]">
                        ₹{p.price.toLocaleString('en-IN')}
                      </span>
                      {hasDiscount && (
                        <>
                          <span className="text-xs text-[#8E877D] line-through">
                            ₹{p.originalPrice.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs font-medium text-[#7D612C]">
                            {p.discountPercent}% OFF
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-[#4D5B47]">
                      {p.stock > 0 ? `In Stock · ${p.stock} pieces ready` : 'Out of Stock'} ·{' '}
                      {p.rating.toFixed(1)} ★ ({p.reviewCount})
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#4A4640] bg-[#F1EDE4] border border-[#DED7CA] p-3">
                  {p.description}
                </p>

                {/* Size & Colour Selection */}
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#6B655D] mb-1.5">
                      Available Sizes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setDetailSize(s)}
                          className={`px-3 py-1.5 text-xs border transition-colors ${
                            activeSize === s
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-white text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#6B655D] mb-1.5">
                      Available Colours
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.colors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDetailColor(c)}
                          className={`px-3 py-1.5 text-xs border transition-colors ${
                            activeColor === c
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-white text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Add to Cart Confirmation */}
                {!detailConfirming ? (
                  <button
                    type="button"
                    disabled={p.stock === 0}
                    onClick={() => setDetailConfirming(true)}
                    className="w-full py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 hover:bg-[#3F3F46] disabled:opacity-40"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add to Cart · ₹{p.price.toLocaleString('en-IN')}</span>
                  </button>
                ) : (
                  <div className="bg-[#F1EDE4] border border-[#DED7CA] p-3 space-y-2.5 text-xs">
                    <p className="font-medium text-[#18181B]">
                      Confirm adding {p.name} (Size {activeSize}, {activeColor}) to bag?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailConfirming(false)}
                        className="flex-1 py-2 bg-white border border-[#D4CCB9] text-[#18181B] uppercase tracking-wider text-[11px]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmAddToCart(p, activeSize, activeColor)}
                        className="flex-1 py-2 bg-[#7D612C] text-white uppercase tracking-wider text-[11px] hover:bg-[#5E481F]"
                      >
                        Confirm &amp; Add
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {onTryOnSheru && (
                    <button
                      type="button"
                      onClick={() => {
                        onTryOnSheru(p);
                        setIsMinimized(true);
                      }}
                      className="py-2.5 px-3 bg-white border border-[#DED7CA] text-[#18181B] text-[11px] uppercase tracking-wider hover:border-[#18181B]"
                    >
                      Style on Sheru
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProduct(p);
                      setIsMinimized(true);
                    }}
                    className="py-2.5 px-3 bg-white border border-[#DED7CA] text-[#18181B] text-[11px] uppercase tracking-wider hover:border-[#18181B] inline-flex items-center justify-center gap-1"
                  >
                    <span>Full Product Page</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setScreenStack([{ type: 'chat' }]);
                    void sendMessage(`What goes well with ${p.name}?`);
                  }}
                  className="w-full py-2.5 border border-[#D4CCB9] bg-[#F1EDE4] text-[#7D612C] text-xs font-medium hover:border-[#18181B]"
                >
                  Ask Sheru Bhai what pairs with this piece
                </button>
              </div>
            );
          })()}

          {/* SUB-SCREEN 4: SELECTED OUTFIT BREAKDOWN */}
          {currentScreen.type === 'outfit-detail' && (() => {
            const items = currentScreen.products;
            const totalSale = items.reduce((s, p) => s + p.price, 0);
            const totalOrig = items.reduce((s, p) => s + (p.originalPrice || p.price), 0);
            const savings = Math.max(0, totalOrig - totalSale);

            return (
              <div ref={subScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
                <div className="bg-[#F1EDE4] border border-[#DED7CA] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#7D612C]">
                      {items.length}-Piece Look
                    </p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#18181B]">
                      ₹{totalSale.toLocaleString('en-IN')}
                    </p>
                  </div>
                  {savings > 0 && (
                    <div className="text-right font-mono tabular-nums text-xs">
                      <p className="text-[#8E877D] line-through">
                        ₹{totalOrig.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[#4D5B47] font-medium">
                        Save ₹{savings.toLocaleString('en-IN')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {items.map((prod) => renderProductCard(prod, 'outfit_detail'))}
                </div>

                {!outfitConfirming ? (
                  <button
                    type="button"
                    onClick={() => setOutfitConfirming(true)}
                    className="w-full py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 hover:bg-[#3F3F46]"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add Entire Look · ₹{totalSale.toLocaleString('en-IN')}</span>
                  </button>
                ) : (
                  <div className="bg-[#F1EDE4] border border-[#DED7CA] p-3 space-y-2 text-xs">
                    <p className="font-medium text-[#18181B]">
                      Add all {items.length} pieces to your shopping bag?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setOutfitConfirming(false)}
                        className="flex-1 py-2 bg-white border border-[#D4CCB9] text-[11px] uppercase tracking-wider"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmOutfitToCart(items)}
                        className="flex-1 py-2 bg-[#7D612C] text-white text-[11px] uppercase tracking-wider"
                      >
                        Confirm All
                      </button>
                    </div>
                  </div>
                )}

                {onBuildOutfit && (
                  <button
                    type="button"
                    onClick={() => {
                      onBuildOutfit(items);
                      setIsMinimized(true);
                    }}
                    className="w-full py-2.5 bg-white border border-[#DED7CA] text-[#18181B] text-xs uppercase tracking-wider hover:border-[#18181B] inline-flex items-center justify-center gap-1.5"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#7D612C]" />
                    <span>Open in Style Sheru Studio</span>
                  </button>
                )}
              </div>
            );
          })()}

          {/* SUB-SCREEN 5: PRODUCT COMPARISON */}
          {currentScreen.type === 'compare' && (() => {
            const list = currentScreen.products.slice(0, 3);
            return (
              <div ref={subScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
                <div className="bg-white border border-[#DED7CA] overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#DED7CA] bg-[#F1EDE4]">
                        <th className="p-2.5 text-[#6B655D]">Feature</th>
                        {list.map((p) => (
                          <th key={p.id} className="p-2.5 font-semibold text-[#18181B]">
                            {p.brand}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE6DA]">
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Name</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5 font-medium">
                            <button
                              type="button"
                              onClick={() =>
                                pushScreen({ type: 'product-detail', product: p })
                              }
                              className="text-left underline hover:text-[#7D612C]"
                            >
                              {p.name}
                            </button>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Price</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5 font-mono tabular-nums">
                            <div className="font-semibold">
                              ₹{p.price.toLocaleString('en-IN')}
                            </div>
                            {p.originalPrice > p.price && (
                              <div className="text-[11px] text-[#8E877D] line-through">
                                ₹{p.originalPrice.toLocaleString('en-IN')}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Discount</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5 text-[#7D612C] font-medium">
                            {p.discountPercent > 0 ? `${p.discountPercent}% OFF` : '—'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Stock</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5">
                            {p.stock > 0 ? `${p.stock} left` : 'Out of stock'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Sizes</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5">
                            {p.sizes.join(', ')}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Colours</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5">
                            {p.colors.join(', ')}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 text-[#6B655D]">Rating</td>
                        {list.map((p) => (
                          <td key={p.id} className="p-2.5 font-mono tabular-nums">
                            {p.rating.toFixed(1)} ★ ({p.reviewCount})
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2">
                  {list.map((p) => renderProductCard(p, 'compare_screen'))}
                </div>
              </div>
            );
          })()}
        </aside>
      )}
    </>
  );
};
