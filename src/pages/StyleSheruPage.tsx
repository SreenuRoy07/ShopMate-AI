import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { CategoryGroup, Product, SavedOutfit } from '../types/shop';
import { SheruProductVisual } from '../components/SheruProductVisual';
import { BackButton } from '../components/BackButton';

export type OutfitSlot =
  | 'top'
  | 'outerwear'
  | 'bottom'
  | 'footwear'
  | 'watch'
  | 'sunglasses'
  | 'belt'
  | 'wallet'
  | 'chain'
  | 'bracelet'
  | 'ring'
  | 'cap'
  | 'bag';

export interface SlotConfig {
  key: OutfitSlot;
  label: string;
  shortLabel: string;
  collection: Exclude<CategoryGroup, 'Grooming'>;
  filter: (p: Product) => boolean;
}

export const OUTFIT_SLOTS: SlotConfig[] = [
  {
    key: 'top',
    label: 'Shirt / Polo / Tee / Hoodie',
    shortLabel: 'Topwear',
    collection: 'Clothing',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['T-shirts', 'Polo shirts', 'Casual shirts', 'Formal shirts', 'Hoodies', 'Sweatshirts'].includes(
        p.subCategory
      ),
  },
  {
    key: 'outerwear',
    label: 'Jacket / Blazer / Suit / Traditional',
    shortLabel: 'Outerwear',
    collection: 'Clothing',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['Jackets', 'Blazers', 'Suits', "Traditional men's wear"].includes(p.subCategory),
  },
  {
    key: 'bottom',
    label: 'Trousers / Jeans / Shorts',
    shortLabel: 'Bottomwear',
    collection: 'Clothing',
    filter: (p) =>
      p.category === 'Clothing' &&
      ['Trousers', 'Formal trousers', 'Casual trousers', 'Jeans', 'Shorts'].includes(p.subCategory),
  },
  {
    key: 'footwear',
    label: 'Footwear',
    shortLabel: 'Footwear',
    collection: 'Footwear',
    filter: (p) => p.category === 'Footwear',
  },
  {
    key: 'watch',
    label: 'Watch',
    shortLabel: 'Watch',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Watches',
  },
  {
    key: 'sunglasses',
    label: 'Sunglasses',
    shortLabel: 'Eyewear',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Sunglasses',
  },
  {
    key: 'belt',
    label: 'Belt',
    shortLabel: 'Belt',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Belts',
  },
  {
    key: 'wallet',
    label: 'Wallet',
    shortLabel: 'Wallet',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Wallets',
  },
  {
    key: 'chain',
    label: 'Chain',
    shortLabel: 'Chain',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Chains',
  },
  {
    key: 'bracelet',
    label: 'Bracelet',
    shortLabel: 'Bracelet',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Bracelets',
  },
  {
    key: 'ring',
    label: 'Ring',
    shortLabel: 'Ring',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && p.subCategory === 'Rings',
  },
  {
    key: 'cap',
    label: 'Cap & Hat',
    shortLabel: 'Cap',
    collection: 'Accessories',
    filter: (p) => p.category === 'Accessories' && (p.subCategory === 'Caps' || p.subCategory === 'Hats'),
  },
  {
    key: 'bag',
    label: 'Bag',
    shortLabel: 'Bag',
    collection: 'Bags',
    filter: (p) => p.category === 'Bags',
  },
];

type StyleCollection = Exclude<CategoryGroup, 'Grooming'>;

interface SubcategoryNavItem {
  key: string;
  label: string;
  matchSubcategories: string[];
}

const COLLECTION_NAV: Array<{
  key: StyleCollection;
  label: string;
  subcategories: SubcategoryNavItem[];
}> = [
  {
    key: 'Clothing',
    label: 'Clothing',
    subcategories: [
      { key: 'All', label: 'All Clothing', matchSubcategories: [] },
      { key: 'T-shirts', label: 'T-shirts', matchSubcategories: ['T-shirts'] },
      { key: 'Polo shirts', label: 'Polo T-shirts', matchSubcategories: ['Polo shirts'] },
      { key: 'Casual shirts', label: 'Casual shirts', matchSubcategories: ['Casual shirts'] },
      { key: 'Formal shirts', label: 'Formal shirts', matchSubcategories: ['Formal shirts'] },
      { key: 'Hoodies', label: 'Hoodies', matchSubcategories: ['Hoodies'] },
      { key: 'Sweatshirts', label: 'Sweatshirts', matchSubcategories: ['Sweatshirts'] },
      { key: 'Jackets', label: 'Jackets', matchSubcategories: ['Jackets'] },
      { key: 'Blazers', label: 'Blazers', matchSubcategories: ['Blazers'] },
      { key: 'Suits', label: 'Suits', matchSubcategories: ['Suits'] },
      { key: 'Jeans', label: 'Jeans', matchSubcategories: ['Jeans'] },
      {
        key: 'Formal trousers',
        label: 'Formal trousers',
        matchSubcategories: ['Formal trousers', 'Trousers'],
      },
      { key: 'Casual trousers', label: 'Casual trousers', matchSubcategories: ['Casual trousers'] },
      { key: 'Shorts', label: 'Shorts', matchSubcategories: ['Shorts'] },
      {
        key: "Traditional men's wear",
        label: 'Traditional wear',
        matchSubcategories: ["Traditional men's wear"],
      },
    ],
  },
  {
    key: 'Footwear',
    label: 'Footwear',
    subcategories: [
      { key: 'All', label: 'All Footwear', matchSubcategories: [] },
      { key: 'Sneakers', label: 'Sneakers', matchSubcategories: ['Sneakers'] },
      { key: 'Running shoes', label: 'Running shoes', matchSubcategories: ['Running shoes'] },
      { key: 'Formal shoes', label: 'Formal shoes', matchSubcategories: ['Formal shoes'] },
      { key: 'Loafers', label: 'Loafers', matchSubcategories: ['Loafers'] },
      { key: 'Boots', label: 'Boots', matchSubcategories: ['Boots'] },
      { key: 'Sandals', label: 'Sandals', matchSubcategories: ['Sandals'] },
    ],
  },
  {
    key: 'Accessories',
    label: 'Accessories',
    subcategories: [
      { key: 'All', label: 'All Accessories', matchSubcategories: [] },
      { key: 'Watches', label: 'Watches', matchSubcategories: ['Watches'] },
      { key: 'Sunglasses', label: 'Sunglasses', matchSubcategories: ['Sunglasses'] },
      { key: 'Belts', label: 'Belts', matchSubcategories: ['Belts'] },
      { key: 'Wallets', label: 'Wallets', matchSubcategories: ['Wallets'] },
      { key: 'Chains', label: 'Chains', matchSubcategories: ['Chains'] },
      { key: 'Bracelets', label: 'Bracelets', matchSubcategories: ['Bracelets'] },
      { key: 'Rings', label: 'Rings', matchSubcategories: ['Rings'] },
      { key: 'Caps', label: 'Caps', matchSubcategories: ['Caps', 'Hats'] },
    ],
  },
  {
    key: 'Bags',
    label: 'Bags',
    subcategories: [
      { key: 'All', label: 'All Bags', matchSubcategories: [] },
      { key: 'Backpacks', label: 'Backpacks', matchSubcategories: ['Backpacks'] },
      { key: 'Laptop bags', label: 'Laptop bags', matchSubcategories: ['Laptop bags'] },
      { key: 'Sling bags', label: 'Sling bags', matchSubcategories: ['Sling bags'] },
      { key: 'Travel bags', label: 'Travel bags', matchSubcategories: ['Travel bags'] },
      { key: 'Gym bags', label: 'Gym bags', matchSubcategories: ['Gym bags'] },
    ],
  },
];

export interface SelectedSlotItem {
  product: Product;
  color: string;
}

export function getProductSlot(product: Product): OutfitSlot | null {
  return OUTFIT_SLOTS.find((slot) => slot.filter(product))?.key ?? null;
}

export function calculateProductDiscount(product: Product): {
  sellingPrice: number;
  originalPrice: number;
  discountPercent: number;
  savings: number;
  hasDiscount: boolean;
} {
  const sellingPrice = Math.max(0, Math.round(product.price));
  const rawOriginal = Math.max(sellingPrice, Math.round(product.originalPrice || product.price));
  const savings = Math.max(0, rawOriginal - sellingPrice);
  const hasDiscount = savings > 0 && rawOriginal > 0;
  const computedPercent = hasDiscount
    ? product.discountPercent > 0
      ? product.discountPercent
      : Math.round((savings / rawOriginal) * 100)
    : 0;
  return {
    sellingPrice,
    originalPrice: rawOriginal,
    discountPercent: computedPercent,
    savings,
    hasDiscount,
  };
}

export function calculateOutfitTotals(items: SelectedSlotItem[]): {
  totalOriginalPrice: number;
  totalSavings: number;
  finalOutfitPrice: number;
} {
  let totalOriginalPrice = 0;
  let finalOutfitPrice = 0;

  for (const entry of items) {
    const { sellingPrice, originalPrice } = calculateProductDiscount(entry.product);
    totalOriginalPrice += originalPrice;
    finalOutfitPrice += sellingPrice;
  }

  return {
    totalOriginalPrice,
    totalSavings: Math.max(0, totalOriginalPrice - finalOutfitPrice),
    finalOutfitPrice,
  };
}

interface StyleSheruPageProps {
  preselectedProduct?: Product | null;
  preselectedOutfit?: Product[] | null;
  onBack?: () => void;
}

interface StylistVerdict {
  verdictTitle: string;
  stylingNotes: string;
  idealOccasions: string[];
  missingPieceTip: string;
}

export const StyleSheruPage: React.FC<StyleSheruPageProps> = ({
  preselectedProduct,
  preselectedOutfit,
  onBack,
}) => {
  const { user, products, addToCart, showToast } = useShop();
  const [activeCollection, setActiveCollection] = useState<StyleCollection>('Clothing');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');
  const [selection, setSelection] = useState<Partial<Record<OutfitSlot, SelectedSlotItem>>>({});
  const [outfitName, setOutfitName] = useState('Colaba Evening Look');
  const [savingOutfit, setSavingOutfit] = useState(false);
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>([]);
  const [occasion, setOccasion] = useState('Smart Casual / Gallery');
  const [verdict, setVerdict] = useState<StylistVerdict | null>(null);
  const [verdictLoading, setVerdictLoading] = useState(false);
  const browserRef = useRef<HTMLDivElement | null>(null);
  const hasInitializedRef = useRef(false);

  // Initialize default Sheru look once products load
  useEffect(() => {
    if (products.length === 0 || hasInitializedRef.current) return;
    hasInitializedRef.current = true;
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

  // Apply preselected product if routed from PDP (updates only that independent slot)
  useEffect(() => {
    if (!preselectedProduct) return;
    const matchedSlot = getProductSlot(preselectedProduct);
    if (matchedSlot) {
      const slotCfg = OUTFIT_SLOTS.find((s) => s.key === matchedSlot);
      if (slotCfg) {
        setActiveCollection(slotCfg.collection);
        setActiveSubcategory(
          preselectedProduct.subCategory === 'Trousers'
            ? 'Formal trousers'
            : preselectedProduct.subCategory === 'Hats'
            ? 'Caps'
            : preselectedProduct.subCategory
        );
      }
      setSelection((prev) => ({
        ...prev,
        [matchedSlot]: {
          product: preselectedProduct,
          color: preselectedProduct.colors[0] || 'Black',
        },
      }));
    }
  }, [preselectedProduct]);

  // Apply curated multi-item outfit when routed from Ask Sheru Bhai chatbot
  useEffect(() => {
    if (!preselectedOutfit || preselectedOutfit.length === 0) return;
    setSelection((prev) => {
      const next = { ...prev };
      for (const prod of preselectedOutfit) {
        const slot = getProductSlot(prod);
        if (slot) {
          next[slot] = {
            product: prod,
            color: prod.colors[0] || 'Black',
          };
        }
      }
      return next;
    });
  }, [preselectedOutfit]);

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

  // All style-builder compatible products (Clothing, Footwear, Accessories, Bags)
  const builderProducts = useMemo(
    () => products.filter((p) => p.category !== 'Grooming' && getProductSlot(p) !== null),
    [products]
  );

  const activeCollectionMeta = useMemo(
    () => COLLECTION_NAV.find((c) => c.key === activeCollection) || COLLECTION_NAV[0],
    [activeCollection]
  );

  const collectionProducts = useMemo(
    () => builderProducts.filter((p) => p.category === activeCollection),
    [builderProducts, activeCollection]
  );

  const visibleProducts = useMemo(() => {
    if (activeSubcategory === 'All') return collectionProducts;
    const subCfg = activeCollectionMeta.subcategories.find((s) => s.key === activeSubcategory);
    if (!subCfg || subCfg.matchSubcategories.length === 0) return collectionProducts;
    return collectionProducts.filter((p) => subCfg.matchSubcategories.includes(p.subCategory));
  }, [collectionProducts, activeCollectionMeta, activeSubcategory]);

  const selectedList = useMemo(
    () =>
      OUTFIT_SLOTS.map((s) => ({ slot: s, item: selection[s.key] })).filter(
        (x): x is { slot: SlotConfig; item: SelectedSlotItem } => Boolean(x.item)
      ),
    [selection]
  );

  const { totalOriginalPrice, totalSavings, finalOutfitPrice: totalPrice } = useMemo(
    () => calculateOutfitTotals(selectedList.map((e) => e.item)),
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

  // Independent slot selection: only updates the targeted slot; all other slots remain unchanged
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

  // Independent slot removal: removes only the specified slot
  const handleRemoveSlot = (slot: OutfitSlot) => {
    setSelection((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setVerdict(null);
  };

  // Jump straight to a slot's category/subcategory to pick a replacement
  const handleJumpToReplace = (slot: SlotConfig, product: Product) => {
    setActiveCollection(slot.collection);
    const normalizedSub =
      product.subCategory === 'Trousers'
        ? 'Formal trousers'
        : product.subCategory === 'Hats'
        ? 'Caps'
        : product.subCategory;
    const hasSub =
      COLLECTION_NAV.find((c) => c.key === slot.collection)?.subcategories.some(
        (s) => s.key === normalizedSub
      ) ?? false;
    setActiveSubcategory(hasSub ? normalizedSub : 'All');
    browserRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    showToast(
      `Added all ${selectedList.length} outfit pieces (₹${totalPrice.toLocaleString('en-IN')}) to your bag.`,
      'success'
    );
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
      const slot = getProductSlot(prod);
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-14">
      {onBack && <BackButton onClick={onBack} className="mb-5" />}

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
            Mix and match shirts, trousers, jackets, footwear, watches, eyewear, belts, accessories, and bags independently. Each slot updates on its own while preserving the rest of Sheru Bhai&apos;s look.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        {/* LEFT COLUMN: Sheru Bhai Interactive Look Canvas & Outfit Summary */}
        <div className="lg:col-span-5 space-y-5">
          {/* Clean, Unobstructed Sheru Bhai Fashion Preview */}
          <div className="bg-[#F1EDE4] border border-[#DED7CA] overflow-hidden">
            <div className="relative aspect-[3/4] bg-[#E8E2D6]">
              <img
                src={sheruBaseImage}
                alt="Sheru Bhai Virtual Outfit Model"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          {/* Equipped Outfit Summary */}
          <div className="bg-[#F8F6F2] border border-[#E5DFD3] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-xl text-[#18181B]">Outfit Summary</h2>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6B655D]">
                  {selectedList.length} {selectedList.length === 1 ? 'Piece' : 'Pieces'} Equipped
                </p>
              </div>
              <span className="font-mono tabular-nums text-base font-semibold text-[#18181B]">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            {selectedList.length === 0 ? (
              <p className="text-sm text-[#6B655D] py-2">
                Select garments, footwear, accessories, or bags on the right to build Sheru Bhai&apos;s outfit.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE6DA]">
                {selectedList.map(({ slot, item }) => {
                  const pricing = calculateProductDiscount(item.product);
                  return (
                    <div
                      key={slot.key}
                      className="py-3 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="uppercase tracking-[0.12em] text-[#6B655D] text-[10px]">
                          {slot.shortLabel} · Colour: {item.color}
                        </p>
                        <p className="font-medium text-[#18181B] mt-0.5 leading-snug">
                          {item.product.name}
                        </p>
                        <div className="flex flex-wrap items-baseline gap-2 mt-1 font-mono tabular-nums">
                          <span className="font-semibold text-[#18181B]">
                            ₹{pricing.sellingPrice.toLocaleString('en-IN')}
                          </span>
                          {pricing.hasDiscount && (
                            <>
                              <span className="text-[11px] text-[#8E877D] line-through">
                                ₹{pricing.originalPrice.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[10px] font-medium uppercase text-[#7D612C]">
                                {pricing.discountPercent}% OFF · Save ₹{pricing.savings.toLocaleString('en-IN')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleJumpToReplace(slot, item.product)}
                          title={`Replace ${slot.shortLabel}`}
                          className="px-2 py-1 border border-[#D4CCB9] bg-white text-[10px] uppercase tracking-[0.12em] text-[#18181B] hover:border-[#18181B] inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Replace</span>
                        </button>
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
                          className="p-1.5 border border-[#D4CCB9] bg-white hover:border-[#18181B]"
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
                  );
                })}
              </div>
            )}

            {/* Totals Breakdown: Original, Discount Savings, Final Outfit Price */}
            {selectedList.length > 0 && (
              <div className="pt-3 border-t border-[#E5DFD3] space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-[#6B655D] font-mono tabular-nums">
                  <span>Total Original Price</span>
                  <span className={totalSavings > 0 ? 'line-through' : ''}>
                    ₹{totalOriginalPrice.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#4D5B47] font-mono tabular-nums">
                  <span>Total Discount Savings</span>
                  <span>-₹{totalSavings.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#ECE6DA] text-sm font-semibold text-[#18181B] font-mono tabular-nums">
                  <span className="font-sans uppercase tracking-[0.12em] text-xs">
                    Final Outfit Price
                  </span>
                  <span>₹{totalPrice.toLocaleString('en-IN')}</span>
                </div>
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

        {/* RIGHT COLUMN: Expanded Collection & Independent Slot Wardrobe Browser */}
        <div ref={browserRef} className="lg:col-span-7 space-y-5">
          {/* Primary Collection Category Navigation */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-[#E5DFD3] pb-4">
            {COLLECTION_NAV.map((col) => {
              const count = builderProducts.filter((p) => p.category === col.key).length;
              const equippedCount = OUTFIT_SLOTS.filter(
                (s) => s.collection === col.key && Boolean(selection[s.key])
              ).length;
              const isActive = activeCollection === col.key;
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => {
                    setActiveCollection(col.key);
                    setActiveSubcategory('All');
                  }}
                  className={`px-3.5 py-2.5 text-left border transition-colors ${
                    isActive
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA] hover:border-[#18181B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs uppercase tracking-[0.14em] font-medium">
                      {col.label}
                    </span>
                    {equippedCount > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-[#C9A65B]">
                        {equippedCount} on
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                      isActive ? 'text-[#C8BFA8]' : 'text-[#6B655D]'
                    }`}
                  >
                    {count} pieces
                  </p>
                </button>
              );
            })}
          </div>

          {/* Subcategory Filter Navigation */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#ECE6DA] pb-4">
            {activeCollectionMeta.subcategories.map((sub) => {
              const count =
                sub.key === 'All'
                  ? collectionProducts.length
                  : collectionProducts.filter((p) => sub.matchSubcategories.includes(p.subCategory))
                      .length;
              if (count === 0 && sub.key !== 'All') return null;
              const isSubActive = activeSubcategory === sub.key;
              return (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => setActiveSubcategory(sub.key)}
                  className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] border transition-colors inline-flex items-center gap-1.5 ${
                    isSubActive
                      ? 'bg-[#7D612C] text-white border-[#7D612C]'
                      : 'bg-white text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                  }`}
                >
                  <span>{sub.label}</span>
                  <span className={isSubActive ? 'text-[#F1EDE4]' : 'text-[#6B655D]'}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Product Grid for Selected Category / Subcategory */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {visibleProducts.map((product) => {
              const productSlot = getProductSlot(product);
              if (!productSlot) return null;
              const slotMeta = OUTFIT_SLOTS.find((s) => s.key === productSlot);
              const currentInSlot = selection[productSlot];
              const isSelected = currentInSlot?.product.id === product.id;
              const chosenColor = isSelected ? currentInSlot.color : product.colors[0] || 'Black';
              const pricing = calculateProductDiscount(product);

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
                      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.12em] text-[#6B655D]">
                        <span className="truncate">
                          {product.brand} · {product.subCategory}
                        </span>
                        {slotMeta && (
                          <span className="shrink-0 text-[#7D612C] font-medium">
                            {slotMeta.shortLabel}
                          </span>
                        )}
                      </div>
                      <h3 className="font-medium text-sm text-[#18181B] leading-snug">
                        {product.name}
                      </h3>

                      {/* Discount Pricing Display */}
                      <div className="space-y-0.5 pt-0.5 font-mono tabular-nums">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-semibold text-[#18181B]">
                            ₹{pricing.sellingPrice.toLocaleString('en-IN')}
                          </span>
                          {pricing.hasDiscount && (
                            <>
                              <span className="text-xs text-[#8E877D] line-through">
                                ₹{pricing.originalPrice.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[11px] font-medium uppercase text-[#7D612C]">
                                {pricing.discountPercent}% OFF
                              </span>
                            </>
                          )}
                        </div>
                        {pricing.hasDiscount && (
                          <p className="text-[11px] text-[#4D5B47]">
                            You save ₹{pricing.savings.toLocaleString('en-IN')}
                          </p>
                        )}
                      </div>

                      {/* Inline Color Swatches (updates only this slot) */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {product.colors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleSelectItem(productSlot, product, c)}
                            className={`px-2 py-0.5 text-[11px] border ${
                              isSelected && chosenColor === c
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-[#F8F6F2] text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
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
                      onClick={() => handleSelectItem(productSlot, product, chosenColor)}
                      className={`flex-1 py-2 text-xs uppercase tracking-[0.14em] transition-colors inline-flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#7D612C] text-white'
                          : 'bg-[#18181B] text-white hover:bg-[#3F3F46]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Equipped on Sheru' : `Select ${slotMeta?.shortLabel || ''}`}</span>
                    </button>
                    {isSelected && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(productSlot)}
                        className="px-3 py-2 border border-[#D4CCB9] text-xs text-[#6B655D] hover:text-red-700 hover:border-red-700"
                        title={`Remove ${product.name}`}
                      >
                        Remove
                      </button>
                    )}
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
