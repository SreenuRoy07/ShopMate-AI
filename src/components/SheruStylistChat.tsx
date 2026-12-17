import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, ShoppingBag, X } from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { SheruProductVisual } from './SheruProductVisual';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedProductIds?: string[];
  followUpQuestion?: string;
}

interface SheruStylistChatProps {
  open: boolean;
  onSetOpen: (open: boolean) => void;
  onSelectProduct: (product: Product) => void;
}

const STARTER_PROMPTS = [
  'Bhai, suggest a college outfit under ₹2,000.',
  'Show black hoodies under ₹1,000.',
  'Formal wedding look ke liye blazer aur loafers suggest karo.',
  'Compare your best leather footwear options.',
];

export const SheruStylistChat: React.FC<SheruStylistChatProps> = ({
  open,
  onSetOpen,
  onSelectProduct,
}) => {
  const { user, products, addToCart, showToast } = useShop();
  const [language, setLanguage] = useState<'Auto' | 'English' | 'Hindi' | 'Hinglish'>('Auto');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Arey bhai! Main Sheru Bhai hoon, your personal stylist at ShopMate AI. Tell me your occasion, budget, or favourite colour—in English, Hindi, or Hinglish—and I will curate a sharp look from our real catalogue.',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const persistTurnToFirestore = async (
    convId: string,
    msg: ChatMessage
  ) => {
    if (!user || !user.emailVerified) return;
    try {
      await setDoc(
        doc(db, 'conversations', convId),
        {
          id: convId,
          userId: user.uid,
          title: 'Sheru Bhai Stylist Session',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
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

  const sendMessage = async (textOverride?: string) => {
    const queryText = (textOverride ?? input).trim();
    if (!queryText || loading) return;

    const activeConvId =
      conversationId || `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (!conversationId) setConversationId(activeConvId);

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      text: queryText,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setLoading(true);
    void persistTurnToFirestore(activeConvId, userMsg);

    try {
      const res = await fetch('/api/ai/stylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: queryText,
          language,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          catalogSnapshot: products.map((p) => ({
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
        reply?: string;
        recommendedProductIds?: string[];
        followUpQuestion?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Sheru Bhai could not reply right now.');
      }

      const assistantMsg: ChatMessage = {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        text: data.reply || 'Let me know your budget and occasion so I can pick pieces for you.',
        recommendedProductIds: data.recommendedProductIds || [],
        followUpQuestion: data.followUpQuestion,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      void persistTurnToFirestore(activeConvId, assistantMsg);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `msg_${Date.now()}_err`,
        role: 'assistant',
        text:
          err instanceof Error
            ? err.message
            : 'Sheru Bhai hit a temporary connection issue. Please try again.',
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Sheru Bhai Button */}
      {!open && (
        <button
          type="button"
          onClick={() => onSetOpen(true)}
          aria-label="Open Sheru Bhai AI Stylist"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-3 bg-[#18181B] text-white pl-2 pr-4 py-2 border border-[#A68446]/60 shadow-xl hover:bg-[#27272A] transition-colors"
        >
          <img
            src={SHERU_ASSETS.accessories}
            alt="Sheru Bhai"
            className="w-10 h-10 object-cover object-top border border-[#A68446]"
          />
          <div className="text-left">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#D4B475]">
              AI Stylist
            </p>
            <p className="text-xs font-semibold whitespace-nowrap">Ask Sheru Bhai</p>
          </div>
          <MessageSquare className="w-4 h-4 text-[#D4B475] ml-1" />
        </button>
      )}

      {/* Slide-over Stylist Chat Panel */}
      {open && (
        <aside
          aria-label="Sheru Bhai AI Stylist Chat"
          className="fixed bottom-0 right-0 sm:bottom-5 sm:right-5 z-50 w-full sm:w-[420px] h-[85vh] sm:h-[620px] bg-[#F8F6F2] border border-[#DED7CA] shadow-2xl flex flex-col"
        >
          {/* Chat Header */}
          <div className="bg-[#18181B] text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={SHERU_ASSETS.accessories}
                alt="Sheru Bhai AI Stylist"
                className="w-10 h-10 object-cover object-top border border-[#A68446]"
              />
              <div>
                <h2 className="font-serif text-lg font-semibold leading-none">
                  Sheru Bhai AI Stylist
                </h2>
                <p className="text-[11px] text-[#D4B475] mt-1">
                  English · Hindi · Hinglish
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Stylist language"
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as 'Auto' | 'English' | 'Hindi' | 'Hinglish')
                }
                className="bg-[#27272A] text-white text-[11px] px-2 py-1 border border-white/15"
              >
                <option value="Auto">Auto</option>
                <option value="Hinglish">Hinglish</option>
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
              </select>
              <button
                type="button"
                onClick={() => onSetOpen(false)}
                aria-label="Close AI Stylist"
                className="p-1.5 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => {
              const recommended = (msg.recommendedProductIds || [])
                .map((id) => productMap.get(id))
                .filter((p): p is Product => Boolean(p));

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#18181B] text-white'
                        : 'bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.followUpQuestion && (
                      <p className="mt-2 pt-2 border-t border-[#DED7CA] text-xs text-[#7D612C] font-medium">
                        {msg.followUpQuestion}
                      </p>
                    )}
                  </div>

                  {/* Clickable Product Cards grounded in real catalogue */}
                  {recommended.length > 0 && (
                    <div className="mt-2.5 w-full space-y-2">
                      {recommended.map((prod) => (
                        <div
                          key={prod.id}
                          className="bg-white border border-[#DED7CA] p-2.5 flex items-center gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProduct(prod);
                              onSetOpen(false);
                            }}
                            className="w-14 shrink-0"
                          >
                            <SheruProductVisual product={prod} aspectClass="aspect-[3/4]" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] uppercase tracking-wider text-[#6B655D]">
                              {prod.brand} · {prod.subCategory}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectProduct(prod);
                                onSetOpen(false);
                              }}
                              className="text-left text-xs font-semibold text-[#18181B] hover:text-[#7D612C] line-clamp-1"
                            >
                              {prod.name}
                            </button>
                            <p className="text-xs font-mono tabular-nums text-[#18181B] mt-0.5">
                              ₹{prod.price.toLocaleString('en-IN')} · {prod.stock} in stock
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={prod.stock === 0}
                            onClick={() => {
                              void addToCart(prod, prod.sizes[0], prod.colors[0], 1);
                              showToast(`Confirmed & added ${prod.name} to bag.`, 'success');
                            }}
                            className="px-2.5 py-2 bg-[#18181B] text-white text-[11px] uppercase tracking-wider inline-flex items-center gap-1 hover:bg-[#3F3F46] disabled:opacity-40 shrink-0"
                          >
                            <ShoppingBag className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#6B655D]">
                <Loader2 className="w-4 h-4 animate-spin text-[#7D612C]" />
                <span>Sheru Bhai is checking the atelier shelves...</span>
              </div>
            )}
          </div>

          {/* Starter Chips */}
          {messages.length <= 2 && (
            <div className="px-4 pb-2 flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="text-[11px] px-2.5 py-1 bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B] hover:border-[#18181B] text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-[#DED7CA] bg-white p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Sheru Bhai (e.g. outfit under ₹2,000)..."
              className="flex-1 text-sm px-3 py-2 bg-[#F8F6F2] border border-[#D4CCB9] focus:outline-none focus:border-[#18181B]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message to Sheru Bhai"
              className="h-10 px-4 bg-[#18181B] text-white flex items-center justify-center hover:bg-[#3F3F46] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
