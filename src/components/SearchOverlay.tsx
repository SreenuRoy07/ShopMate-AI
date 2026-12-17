import React, { useMemo, useRef, useState } from 'react';
import { Camera, Loader2, Mic, MicOff, Search, X } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { SheruProductVisual } from './SheruProductVisual';
import { BackButton } from './BackButton';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onExecuteTextSearch: (query: string) => void;
  onSelectProduct: (product: Product) => void;
}

interface ImageSearchAnalysis {
  clothingType: string;
  detectedColors: string[];
  styleKeywords: string[];
  accessoriesDetected?: string[];
  summary: string;
  matchedProductIds: string[];
}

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

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  onClose,
  onExecuteTextSearch,
  onSelectProduct,
}) => {
  const { products, recentSearches, addRecentSearch } = useShop();
  const [queryText, setQueryText] = useState('');
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN' | 'en-US'>('en-IN');
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [recognizedDraft, setRecognizedDraft] = useState<string | null>(null);

  const [imageLoading, setImageLoading] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageAnalysis, setImageAnalysis] = useState<ImageSearchAnalysis | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const suggestions = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const haystack = [
          p.name,
          p.brand,
          p.category,
          p.subCategory,
          p.description,
          ...p.colors,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 6);
  }, [queryText, products]);

  const matchedImageProducts = useMemo(() => {
    if (!imageAnalysis) return [];
    const map = new Map(products.map((p) => [p.id, p]));
    return imageAnalysis.matchedProductIds
      .map((id) => map.get(id))
      .filter((p): p is Product => Boolean(p));
  }, [imageAnalysis, products]);

  if (!open) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    addRecentSearch(queryText.trim());
    onExecuteTextSearch(queryText.trim());
    onClose();
  };

  const handleVoiceSearch = () => {
    setVoiceNotice(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice(
        'Voice recognition is not supported in this browser. Type your query above—for example, "black hoodies under 1000".'
      );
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
      rec.lang = voiceLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setQueryText(transcript);
          setRecognizedDraft(transcript);
        }
        setListening(false);
      };

      rec.onerror = (err) => {
        setListening(false);
        if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
          setVoiceNotice(
            'Microphone permission was denied. Enable microphone access or type your search query directly.'
          );
        } else {
          setVoiceNotice('Voice capture could not hear speech clearly. Please try again or type your query.');
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNotice('Unable to initialize microphone search in this environment.');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    setImageAnalysis(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Please select a JPEG, PNG, or WebP fashion image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setImageError('Image must be under 4MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setImagePreviewUrl(dataUrl);
      const base64 = dataUrl.split(',')[1] || '';

      setImageLoading(true);
      try {
        const res = await fetch('/api/ai/image-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: file.type,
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
        const data = (await res.json()) as ImageSearchAnalysis & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Visual search failed');
        }
        setImageAnalysis(data);
      } catch (err) {
        setImageError(err instanceof Error ? err.message : 'Unable to analyze fashion image.');
      } finally {
        setImageLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Fashion Search"
      className="fixed inset-0 z-50 bg-[#18181B]/60 backdrop-blur-sm flex items-start justify-center pt-10 sm:pt-16 px-4 overflow-y-auto pb-12"
    >
      <div className="bg-[#F8F6F2] w-full max-w-4xl border border-[#DED7CA] shadow-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between mb-3">
          <BackButton onClick={onClose} className="px-3 py-1.5" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#18181B] hover:text-[#7D612C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="border-b border-[#E5DFD3] pb-4 mb-6">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#7D612C]">
            Universal Search
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#18181B]">
            Text, Voice & Visual Atelier Search
          </h2>
        </div>

        {/* Text + Voice + Image Search Input Row */}
        <form onSubmit={handleSearchSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 flex items-center bg-white border border-[#D4CCB9] focus-within:border-[#18181B]">
              <Search className="w-4 h-4 text-[#6B655D] ml-3.5 shrink-0" />
              <input
                type="text"
                autoFocus
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setRecognizedDraft(null);
                }}
                placeholder='Try "black hoodies under 1000", "white sneakers", or "oxford shirt"'
                className="w-full px-3 py-3 text-sm bg-transparent text-[#18181B] placeholder:text-[#8E877D] focus:outline-none"
              />
              {queryText && (
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  aria-label="Clear search query"
                  className="px-2.5 text-[#6B655D] hover:text-[#18181B]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Voice search language"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'hi-IN' | 'en-US')}
                className="h-[46px] px-2.5 text-xs bg-[#F1EDE4] border border-[#D4CCB9] text-[#18181B]"
              >
                <option value="en-IN">EN (IN)</option>
                <option value="hi-IN">HI</option>
                <option value="en-US">EN (US)</option>
              </select>

              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Voice search"
                className={`h-[46px] px-3.5 flex items-center gap-1.5 border text-xs uppercase tracking-[0.12em] transition-colors ${
                  listening
                    ? 'bg-[#7D612C] text-white border-[#7D612C]'
                    : 'bg-[#F1EDE4] text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{listening ? 'Listening' : 'Voice'}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-[46px] px-3.5 flex items-center gap-1.5 bg-[#F1EDE4] text-[#18181B] border border-[#D4CCB9] hover:border-[#18181B] text-xs uppercase tracking-[0.12em] transition-colors"
              >
                <Camera className="w-4 h-4" />
                <span>Visual</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                className="hidden"
              />

              <button
                type="submit"
                className="h-[46px] px-6 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] hover:bg-[#3F3F46] transition-colors"
              >
                Search
              </button>
            </div>
          </div>

          {recognizedDraft && (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
              <span>
                Recognized query: <strong className="text-[#18181B]">"{recognizedDraft}"</strong> — edit above or run search.
              </span>
              <button
                type="submit"
                className="underline font-medium text-[#7D612C] whitespace-nowrap"
              >
                Execute Search
              </button>
            </div>
          )}

          {voiceNotice && (
            <p className="text-xs text-[#7D612C] bg-[#F1EDE4] border border-[#DED7CA] px-4 py-2.5">
              {voiceNotice}
            </p>
          )}
        </form>

        {/* Visual Image Search Results */}
        {(imageLoading || imageError || imageAnalysis) && (
          <div className="mt-6 border-t border-[#E5DFD3] pt-6">
            <div className="flex flex-col md:flex-row gap-6">
              {imagePreviewUrl && (
                <div className="w-32 h-40 shrink-0 bg-[#EFEAE0] border border-[#DED7CA] overflow-hidden">
                  <img
                    src={imagePreviewUrl}
                    alt="Uploaded fashion reference"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="flex-1">
                {imageLoading && (
                  <div className="flex items-center gap-2 text-sm text-[#6B655D]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#7D612C]" />
                    <span>Sheru Bhai is analyzing garment silhouette, colour, and style...</span>
                  </div>
                )}
                {imageError && <p className="text-sm text-red-700">{imageError}</p>}
                {imageAnalysis && (
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.15em] text-[#7D612C]">
                        Visual Match · {imageAnalysis.clothingType}
                      </p>
                      <p className="text-sm text-[#18181B] mt-1">{imageAnalysis.summary}</p>
                      <p className="text-xs text-[#6B655D] mt-1">
                        Detected colours: {imageAnalysis.detectedColors.join(' · ') || 'Neutral'} / Style: {imageAnalysis.styleKeywords.join(' · ')}
                      </p>
                    </div>
                    {matchedImageProducts.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                        {matchedImageProducts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              onSelectProduct(p);
                              onClose();
                            }}
                            className="text-left group bg-white border border-[#E5DFD3] p-2 hover:border-[#18181B] transition-colors"
                          >
                            <SheruProductVisual product={p} aspectClass="aspect-[3/4]" />
                            <p className="text-xs font-medium text-[#18181B] truncate mt-2">
                              {p.name}
                            </p>
                            <p className="text-xs font-mono tabular-nums text-[#6B655D]">
                              ₹{p.price.toLocaleString('en-IN')}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Instant Text Suggestions */}
        {suggestions.length > 0 && (
          <div className="mt-6 border-t border-[#E5DFD3] pt-5">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6B655D] mb-3">
              Instant Catalogue Matches
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {suggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    addRecentSearch(queryText.trim());
                    onSelectProduct(p);
                    onClose();
                  }}
                  className="flex items-center gap-3 p-2.5 bg-white border border-[#E5DFD3] hover:border-[#18181B] text-left transition-colors"
                >
                  <div className="w-14 h-18 shrink-0">
                    <SheruProductVisual product={p} aspectClass="aspect-[3/4]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                      {p.brand} · {p.subCategory}
                    </p>
                    <p className="text-sm font-medium text-[#18181B] truncate">{p.name}</p>
                    <p className="text-xs font-mono tabular-nums text-[#18181B] mt-0.5">
                      ₹{p.price.toLocaleString('en-IN')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Searches & Quick Prompts */}
        <div className="mt-6 border-t border-[#E5DFD3] pt-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6B655D] mb-2">
              {recentSearches.length > 0 ? 'Recent Searches' : 'Suggested Searches'}
            </p>
            <div className="flex flex-wrap gap-2">
              {(recentSearches.length > 0
                ? recentSearches
                : ['Black hoodie', 'White sneakers', 'Oxford shirt', 'Chronograph watch', 'Oud perfume']
              ).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    addRecentSearch(term);
                    onExecuteTextSearch(term);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs bg-[#F1EDE4] border border-[#DED7CA] text-[#18181B] hover:border-[#18181B] transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
