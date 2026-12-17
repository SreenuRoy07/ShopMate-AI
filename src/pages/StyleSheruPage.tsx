import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Loader2,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { COLOR_HEX_MAP, SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { Product, SavedOutfit } from '../types/shop';
import { SheruProductVisual } from '../components/SheruProductVisual';

type OutfitSlot =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'footwear'
  | 'watch'
  | 'sunglasses'
  | 'belt'
  | 'accessory';

interface SlotConfig {
  key: OutfitSlot;
  label: string;
  filter: (p: Product) => boolean;
}

const SLOTS: SlotConfig[] = [
  {
    key: 'top',
    label: 'Shirt / Tee / Hoodie',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['T-shirts', 'Polo shirts', 'Casual shirts', 'Formal shirts', 'Hoodies', 'Sweatshirts'].includes(
        p.subCategory
      ),
  },
  {
    key: 'outerwear',
    label: 'Jacket / Blazer / Suit',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['Jackets', 'Blazers', 'Suits', "Traditional men's wear"].includes(p.subCategory),
  },
  {
    key: 'bottom',
    label: 'Trousers / Jeans / Shorts',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['Trousers', 'Jeans', 'Shorts'].includes(p.subCategory),
  },
  {
    key: 'footwear',
    label: 'Shoes & Boots',
    filter: (p) => p.category === 'Footwear',
  },
  {
    key: 'watch',
    label: 'Watch',
    filter: (p) => p.subCategory === 'Watches',
  },
  {
    key: 'sunglasses',
    label: 'Sunglasses',
    filter: (p) => p.subCategory === 'Sunglasses',
  },
  {
    key: 'belt',
    label: 'Belt',
    filter: (p) => p.subCategory === 'Belts',
  },
  {
    key: 'accessory',
    label: 'Chains, Bags & More',
    filter: (p) =>
      p.category === 'Bags' ||
      (p.category === 'Accessories' && !['Watches', 'Sunglasses', 'Belts'].includes(p.subCategory)),
  },
];

interface SelectedSlotItem {
  product: Product;
  color: string;
}

interface StyleSheruPageProps {
  preselectedProduct?: Product | null;
}

interface StylistVerdict {
  verdictTitle: string;
  stylingNotes: string;
  idealOccasions: string[];
  missingPieceTip: string;
}

export const StyleSheruPage: React.FC<StyleSheruPageProps> = ({ preselectedProduct }) => {
  const { user, products, addToCart, showToast } = useShop();
  const [activeSlot, setActiveSlot] = useState<OutfitSlot>('top');
  const [selection, setSelection] = useState<Partial<Record<OutfitSlot, SelectedSlotItem>>>({});
  const [outfitName, setOutfitName] = useState('Colaba Evening Look');
  const [savingOutfit, setSavingOutfit] = useState(false);
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>([]);
  const [occasion, setOccasion] = useState('Smart Casual / Gallery');
  const [verdict, setVerdict] = useState<StylistVerdict | null>(null);
  const [verdictLoading, setVerdictLoading] = useState(false);

  // Initialize default Sheru look once products load
  useEffect(() => {
    if (products.length === 0) return;
    setSelection((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const byId = new Map(products.map((p) => [p.id, p]));
      const defaults: Partial<Record<OutfitSlot, SelectedSlotItem>> = {};
      const top = byId.get('prod_ivory_oxford_shirt');
      const bottom = byId.get('prod_sand_pleated_trousers');
      const footwear = byId.get('prod_tan_suede_loafers');
      const watch = byId.get('prod_gold_onyx_chronograph');
      const sunglasses = byId.get('prod_signature_aviators');
      const belt = byId.get('prod_cognac_dress_belt');
      if (top) defaults.top = { product: top, color: top.colors[0] };
      if (bottom) defaults.bottom = { product: bottom, color: bottom.colors[0] };
      if (footwear) defaults.footwear = { product: footwear, color: footwear.colors[0] };
      if (watch) defaults.watch = { product: watch, color: watch.colors[0] };
      if (sunglasses) defaults.sunglasses = { product: sunglasses, color: sunglasses.colors[0] };
      if (belt) defaults.belt = { product: belt, color: belt.colors[0] };
      return defaults;
    });
  }, [products]);

  // Apply preselected product if routed from PDP
  useEffect(() => {
    if (!preselectedProduct) return;
    const matchedSlot = SLOTS.find((s) => s.filter(preselectedProduct))?.key;
    if (matchedSlot) {
      setActiveSlot(matchedSlot);
      setSelection((prev) => ({
        ...prev,
        [matchedSlot]: {
          product: preselectedProduct,
          color: preselectedProduct.colors[0] || 'Black',
        },
      }));
    }
  }, [preselectedProduct]);

  // Load saved outfits for signed-in user
  useEffect(() => {
    if (!user) {
      setSavedOutfits([]);
      return;
    }
    const loadSaved = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'savedOutfits'), where('userId', '==', user.uid), limit(20))
        );
        setSavedOutfits(snap.docs.map((d) => d.data() as SavedOutfit));
      } catch {
        // Ignore if empty
      }
    };
    void loadSaved();
  }, [user]);

  const activeSlotItems = useMemo(() => {
    const slot = SLOTS.find((s) => s.key === activeSlot);
    if (!slot) return [];
    return products.filter(slot.filter);
  }, [activeSlot, products]);

  const selectedList = useMemo(
    () =>
      SLOTS.map((s) => ({ slot: s, item: selection[s.key] })).filter(
        (x): x is { slot: SlotConfig; item: SelectedSlotItem } => Boolean(x.item)
      ),
    [selection]
  );

  const totalPrice = useMemo(
    () => selectedList.reduce((sum, entry) => sum + entry.item.product.price, 0),
    [selectedList]
  );

  // Determine the best base Sheru Bhai editorial frame based on outerwear/top selection
  const sheruBaseImage = useMemo(() => {
    if (selection.outerwear?.product.id === 'prod_charcoal_overcoat') return SHERU_ASSETS.hero;
    if (selection.outerwear) return SHERU_ASSETS.formal;
    if (selection.top?.product.subCategory === 'Hoodies') return SHERU_ASSETS.streetwear;
    if (selection.top?.product.subCategory === 'Polo shirts') return SHERU_ASSETS.accessories;
    return SHERU_ASSETS.lookOfDay;
  }, [selection]);

  const handleSelectItem = (slot: OutfitSlot, product: Product, color?: string) => {
    setSelection((prev) => ({
      ...prev,
      [slot]: {
        product,
        color: color || product.colors[0] || 'Black',
      },
    }));
    setVerdict(null);
  };

  const handleRemoveSlot = (slot: OutfitSlot) => {
    setSelection((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setVerdict(null);
  };

  const handleReset = () => {
    setSelection({});
    setVerdict(null);
    showToast('Cleared Sheru Bhai outfit canvas.', 'neutral');
  };

  const handleAddCompleteOutfit = async () => {
    if (selectedList.length === 0) return;
    for (const entry of selectedList) {
      await addToCart(
        entry.item.product,
        entry.item.product.sizes[0],
        entry.item.color,
        1
      );
    }
    showToast(`Added all ${selectedList.length} outfit pieces to your bag.`, 'success');
  };

  const handleSaveOutfit = async () => {
    if (!user || !user.emailVerified) {
      showToast('Sign in with a verified account to save outfits to your wardrobe.', 'error');
      return;
    }
    if (selectedList.length === 0) return;
    setSavingOutfit(true);
    try {
      const id = `outfit_${Date.now()}`;
      const productIds = selectedList.map((e) => e.item.product.id);
      await setDoc(doc(db, 'savedOutfits', id), {
        id,
        userId: user.uid,
        name: outfitName.trim() || 'Sheru Custom Look',
        productIds,
        totalPrice,
        createdAt: serverTimestamp(),
      });
      setSavedOutfits((prev) => [
        {
          id,
          userId: user.uid,
          name: outfitName.trim() || 'Sheru Custom Look',
          productIds,
          totalPrice,
        },
        ...prev,
      ]);
      showToast('Outfit saved to your wardrobe.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save outfit.', 'error');
    } finally {
      setSavingOutfit(false);
    }
  };

  const handleDeleteSavedOutfit = async (id: string) => {
    await deleteDoc(doc(db, 'savedOutfits', id));
    setSavedOutfits((prev) => prev.filter((o) => o.id !== id));
    showToast('Removed saved outfit.', 'neutral');
  };

  const handleLoadSavedOutfit = (outfit: SavedOutfit) => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const next: Partial<Record<OutfitSlot, SelectedSlotItem>> = {};
    for (const pid of outfit.productIds) {
      const prod = byId.get(pid);
      if (!prod) continue;
      const slot = SLOTS.find((s) => s.filter(prod))?.key;
      if (slot) {
        next[slot] = { product: prod, color: prod.colors[0] || 'Black' };
      }
    }
    setSelection(next);
    setOutfitName(outfit.name);
    showToast(`Loaded "${outfit.name}" onto Sheru Bhai.`, 'success');
  };

  const handleGetStylistCritique = async () => {
    if (selectedList.length === 0) return;
    setVerdictLoading(true);
    try {
      const res = await fetch('/api/ai/style-sheru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion,
          items: selectedList.map((e) => ({
            slot: e.slot.label,
            name: e.item.product.name,
            brand: e.item.product.brand,
            color: e.item.color,
            price: e.item.product.price,
          })),
        }),
      });
      const data = (await res.json()) as StylistVerdict & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not critique outfit');
      setVerdict(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to run AI critique.', 'error');
    } finally {
      setVerdictLoading(false);
    }
  };

  const topHex = selection.top ? COLOR_HEX_MAP[selection.top.color] || '#F4EFE6' : undefined;
  const outerHex = selection.outerwear
    ? COLOR_HEX_MAP[selection.outerwear.color] || '#3F3F46'
    : undefined;
  const bottomHex = selection.bottom
    ? COLOR_HEX_MAP[selection.bottom.color] || '#C9B99F'
    : undefined;
  const shoeHex = selection.footwear
    ? COLOR_HEX_MAP[selection.footwear.color] || '#B68553'
    : undefined;
  const watchHex = selection.watch
    ? COLOR_HEX_MAP[selection.watch.color] || '#B89758'
    : undefined;
  const beltHex = selection.belt
    ? COLOR_HEX_MAP[selection.belt.color] || '#9A5B2C'
    : undefined;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-14">
      {/* Page Title */}
      <div className="border-b border-[#E5DFD3] pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-[#7D612C] mb-1">
            Interactive Virtual Atelier
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
            Style Sheru — Virtual Outfit Builder
          </h1>
          <p className="text-sm text-[#6B655D] mt-1.5 max-w-2xl">
            Curate shirts, outerwear, trousers, footwear, timepieces, and signature eyewear on Sheru Bhai. Colors, silhouettes, and AI styling feedback update live.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 border border-[#D4CCB9] bg-white text-xs uppercase tracking-[0.14em] inline-flex items-center gap-1.5 hover:border-[#18181B]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Outfit</span>
          </button>
          <button
            type="button"
            disabled={selectedList.length === 0}
            onClick={() => void handleAddCompleteOutfit()}
            className="px-5 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:bg-[#3F3F46] disabled:opacity-40"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Add Complete Look (₹{totalPrice.toLocaleString('en-IN')})</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: Sheru Bhai Interactive Look Canvas */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#F1EDE4] border border-[#DED7CA] overflow-hidden">
            <div className="relative aspect-[3/4] bg-[#E8E2D6]">
              <img
                src={sheruBaseImage}
                alt="Sheru Bhai Virtual Outfit Model"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />

              {/* Coordinated Interactive SVG Garment Layer Silhouette Indicator */}
              <div className="absolute bottom-3 left-3 right-3 bg-[#F8F6F2]/94 backdrop-blur-sm border border-[#DED7CA] p-3.5">
                <div className="flex items-center gap-4">
                  {/* Live Layered Vector Outfit Silhouette synced to chosen garments & colors */}
                  <svg
                    viewBox="0 0 120 175"
                    className="w-20 h-28 shrink-0 bg-[#EFEAE0] border border-[#DED7CA]"
                    aria-label="Live colour and layer preview of selected outfit"
                  >
                    {/* Sheru Lion Mane & Head Identity (Preserved) */}
                    <circle cx="60" cy="24" r="16" fill="#EAE2D3" stroke="#C9B99F" strokeWidth="1" />
                    <circle cx="60" cy="24" r="11" fill="#F8F6F2" />
                    {/* Black Aviator Sunglasses */}
                    <rect
                      x="50"
                      y="19"
                      width="8.5"
                      height="5.5"
                      rx="2"
                      fill={selection.sunglasses ? COLOR_HEX_MAP[selection.sunglasses.color] || '#18181B' : '#18181B'}
                    />
                    <rect
                      x="61.5"
                      y="19"
                      width="8.5"
                      height="5.5"
                      rx="2"
                      fill={selection.sunglasses ? COLOR_HEX_MAP[selection.sunglasses.color] || '#18181B' : '#18181B'}
                    />
                    <line x1="58.5" y1="21" x2="61.5" y2="21" stroke="#A68446" strokeWidth="1" />
                    {/* Signature Gold Chain */}
                    <path d="M52 38 Q60 46 68 38" fill="none" stroke="#B89758" strokeWidth="1.8" />

                    {/* Top Layer (Shirt / Hoodie / Polo) */}
                    <path
                      d="M40 44 L80 44 L86 92 L34 92 Z"
                      fill={topHex || '#E8E2D6'}
                      stroke="#18181B"
                      strokeOpacity="0.25"
                    />
                    {/* Outerwear Layer (Jacket / Blazer / Coat) */}
                    {outerHex && (
                      <path
                        d="M36 43 L52 43 L52 98 L31 98 Z M68 43 L84 43 L89 98 L68 98 Z"
                        fill={outerHex}
                        stroke="#18181B"
                        strokeOpacity="0.3"
                      />
                    )}
                    {/* Belt */}
                    {beltHex && <rect x="37" y="90" width="46" height="4" fill={beltHex} />}
                    {/* Watch Accent on Wrist */}
                    {watchHex && <rect x="28" y="84" width="6" height="4" rx="1" fill={watchHex} />}

                    {/* Bottoms (Trousers / Jeans / Shorts) */}
                    <path
                      d="M38 94 L82 94 L80 152 L63 152 L60 116 L57 152 L40 152 Z"
                      fill={bottomHex || '#D4CCB9'}
                      stroke="#18181B"
                      strokeOpacity="0.25"
                    />
                    {/* Footwear */}
                    <rect
                      x="38"
                      y="153"
                      width="18"
                      height="9"
                      rx="2"
                      fill={shoeHex || '#6B655D'}
                    />
                    <rect
                      x="64"
                      y="153"
                      width="18"
                      height="9"
                      rx="2"
                      fill={shoeHex || '#6B655D'}
                    />
                  </svg>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#7D612C]">
                      Virtual Styling Preview
                    </p>
                    <p className="font-serif text-lg text-[#18181B] leading-tight">
                      {selectedList.length} Piece{selectedList.length === 1 ? '' : 's'} Equipped
                    </p>
                    <p className="text-[11px] text-[#6B655D] leading-snug">
                      Live layered preview combines Sheru Bhai&apos;s portrait with exact selected garment colours and silhouettes.
                    </p>
                    <p className="font-mono tabular-nums text-xs font-semibold text-[#18181B]">
                      Look Total: ₹{totalPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Equipped Outfit Breakdown */}
          <div className="bg-[#F8F6F2] border border-[#E5DFD3] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <h2 className="font-serif text-xl text-[#18181B]">Active Outfit Pieces</h2>
              <span className="font-mono tabular-nums text-sm font-semibold">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            {selectedList.length === 0 ? (
              <p className="text-sm text-[#6B655D] py-2">
                Select garments and accessories on the right to dress Sheru Bhai.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE6DA]">
                {selectedList.map(({ slot, item }) => (
                  <div
                    key={slot.key}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="uppercase tracking-[0.12em] text-[#6B655D] text-[10px]">
                        {slot.label} · {item.color}
                      </p>
                      <p className="font-medium text-[#18181B] truncate">{item.product.name}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-medium">
                        ₹{item.product.price.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void addToCart(
                            item.product,
                            item.product.sizes[0],
                            item.color,
                            1
                          )
                        }
                        title="Add single item to bag"
                        className="p-1.5 border border-[#D4CCB9] hover:border-[#18181B]"
                        aria-label={`Add ${item.product.name} to bag`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slot.key)}
                        title="Remove from outfit"
                        className="p-1.5 text-[#6B655D] hover:text-red-700"
                        aria-label={`Remove ${item.product.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Save Outfit Bar */}
            <div className="pt-2 border-t border-[#E5DFD3] flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={outfitName}
                onChange={(e) => setOutfitName(e.target.value)}
                placeholder="Name this look..."
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#D4CCB9]"
              />
              <button
                type="button"
                disabled={savingOutfit || selectedList.length === 0}
                onClick={() => void handleSaveOutfit()}
                className="px-4 py-2 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{savingOutfit ? 'Saving...' : 'Save Look'}</span>
              </button>
            </div>
          </div>

          {/* Gemini Styling Verdict */}
          <div className="bg-[#18181B] text-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#D4B475]">
                Sheru Bhai Styling Verdict
              </p>
              <select
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="bg-[#242429] border border-white/15 text-xs px-2.5 py-1 text-white"
              >
                <option value="Smart Casual / Gallery">Smart Casual</option>
                <option value="College / Streetwear">College / Street</option>
                <option value="Formal / Boardroom">Boardroom</option>
                <option value="Festive / Evening">Festive / Evening</option>
              </select>
            </div>

            {verdict ? (
              <div className="space-y-2 text-xs leading-relaxed text-[#EAE2D3]">
                <p className="font-serif text-xl text-white">{verdict.verdictTitle}</p>
                <p>{verdict.stylingNotes}</p>
                <p className="text-[#D4B475]">
                  Ideal for: {verdict.idealOccasions.join(' · ')}
                </p>
                <p className="text-[#B8B0A2]">Tip: {verdict.missingPieceTip}</p>
              </div>
            ) : (
              <p className="text-xs text-[#C8BFA8]">
                Ask Sheru Bhai to critique color harmony, fabric weight, and occasion fit for your current mix-and-match look.
              </p>
            )}

            <button
              type="button"
              disabled={verdictLoading || selectedList.length === 0}
              onClick={() => void handleGetStylistCritique()}
              className="w-full py-2.5 bg-white text-[#18181B] text-xs uppercase tracking-[0.14em] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#E8E2D6] disabled:opacity-40"
            >
              {verdictLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#7D612C]" />
              )}
              <span>{verdictLoading ? 'Evaluating Look...' : 'Get Sheru Styling Verdict'}</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Mix-and-Match Wardrobe Selector */}
        <div className="lg:col-span-7 space-y-6">
          {/* Slot Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-[#E5DFD3] pb-4">
            {SLOTS.map((slot) => {
              const hasItem = Boolean(selection[slot.key]);
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => setActiveSlot(slot.key)}
                  className={`px-3.5 py-2 text-xs uppercase tracking-[0.12em] border transition-colors inline-flex items-center gap-1.5 ${
                    activeSlot === slot.key
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA] hover:border-[#18181B]'
                  }`}
                >
                  <span>{slot.label}</span>
                  {hasItem && <Check className="w-3 h-3 text-[#A68446]" />}
                </button>
              );
            })}
          </div>

          {/* Items for Active Slot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {activeSlotItems.map((product) => {
              const current = selection[activeSlot];
              const isSelected = current?.product.id === product.id;
              const chosenColor = isSelected ? current.color : product.colors[0];

              return (
                <div
                  key={product.id}
                  className={`bg-white border p-4 flex flex-col justify-between gap-4 transition-colors ${
                    isSelected ? 'border-[#18181B] ring-1 ring-[#18181B]' : 'border-[#E5DFD3]'
                  }`}
                >
                  <div className="flex gap-4">
                    <div className="w-24 shrink-0">
                      <SheruProductVisual
                        product={product}
                        selectedColor={chosenColor}
                        aspectClass="aspect-[3/4]"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[#6B655D]">
                        {product.brand} · {product.subCategory}
                      </p>
                      <h3 className="font-medium text-sm text-[#18181B] leading-snug">
                        {product.name}
                      </h3>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#18181B]">
                        ₹{product.price.toLocaleString('en-IN')}
                      </p>

                      {/* Inline Color Swatches */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {product.colors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleSelectItem(activeSlot, product, c)}
                            className={`px-2 py-0.5 text-[11px] border ${
                              isSelected && chosenColor === c
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-[#F8F6F2] text-[#18181B] border-[#D4CCB9]'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectItem(activeSlot, product, chosenColor)}
                      className={`flex-1 py-2 text-xs uppercase tracking-[0.14em] transition-colors ${
                        isSelected
                          ? 'bg-[#7D612C] text-white'
                          : 'bg-[#18181B] text-white hover:bg-[#3F3F46]'
                      }`}
                    >
                      {isSelected ? 'Equipped on Sheru' : 'Try on Sheru'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void addToCart(product, product.sizes[0], chosenColor, 1)
                      }
                      className="px-3 py-2 border border-[#D4CCB9] text-xs hover:border-[#18181B]"
                      aria-label={`Add ${product.name} to bag`}
                    >
                      + Bag
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Saved Outfits */}
          {savedOutfits.length > 0 && (
            <div className="border-t border-[#E5DFD3] pt-6">
              <h2 className="font-serif text-2xl text-[#18181B] mb-4">
                Your Saved Sheru Outfits
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {savedOutfits.map((outfit) => (
                  <div
                    key={outfit.id}
                    className="bg-[#F1EDE4] border border-[#DED7CA] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-medium text-sm text-[#18181B]">{outfit.name}</p>
                      <p className="text-xs text-[#6B655D] font-mono tabular-nums mt-0.5">
                        {outfit.productIds.length} pieces · ₹{outfit.totalPrice.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadSavedOutfit(outfit)}
                        className="px-3 py-1.5 bg-[#18181B] text-white text-xs uppercase tracking-wider"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSavedOutfit(outfit.id)}
                        className="p-1.5 text-[#6B655D] hover:text-red-700"
                        aria-label={`Delete ${outfit.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
