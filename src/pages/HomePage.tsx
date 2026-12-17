import React, { useMemo } from 'react';
import { ArrowRight, MessageSquare, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { LOOK_OF_THE_DAY_IDS, SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { AppRoute } from '../components/Header';
import { ProductCard } from '../components/ProductCard';

interface HomePageProps {
  onNavigate: (
    route: AppRoute,
    params?: { category?: string; subCategory?: string; productId?: string }
  ) => void;
  onSelectProduct: (product: Product) => void;
  onQuickView: (product: Product) => void;
  onOpenStylist: () => void;
}

const FEATURED_COLLECTIONS = [
  {
    title: 'Casual Wear',
    subtitle: 'Supima Oxford shirts, knit polos & linen essentials',
    category: 'Clothing',
    subCategory: 'Casual shirts',
    imageUrl: SHERU_ASSETS.lookOfDay,
  },
  {
    title: 'Streetwear',
    subtitle: '480GSM loopback hoodies, selvedge denim & court sneakers',
    category: 'Clothing',
    subCategory: 'Hoodies',
    imageUrl: SHERU_ASSETS.streetwear,
  },
  {
    title: 'Formal Wear',
    subtitle: 'Double-breasted wool blazers, Giza shirts & tailored suits',
    category: 'Clothing',
    subCategory: 'Blazers',
    imageUrl: SHERU_ASSETS.formal,
  },
  {
    title: 'Luxury Accessories',
    subtitle: 'Gold chronographs, black aviators, vermeil chains & bags',
    category: 'Accessories',
    imageUrl: SHERU_ASSETS.accessories,
  },
  {
    title: 'Footwear',
    subtitle: 'Suede Chelsea boots, Siena loafers & Nappa leather sneakers',
    category: 'Footwear',
    imageUrl: SHERU_ASSETS.groomingFootwear,
  },
  {
    title: 'Grooming Essentials',
    subtitle: 'Assam oud parfum, Atlas cedar beard oils & botanical care',
    category: 'Grooming',
    imageUrl: SHERU_ASSETS.groomingFootwear,
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onSelectProduct,
  onQuickView,
  onOpenStylist,
}) => {
  const { products, addToCart, recentlyViewedIds, showToast } = useShop();

  const lookOfDayItems = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return LOOK_OF_THE_DAY_IDS.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  }, [products]);

  const lookTotal = useMemo(
    () => lookOfDayItems.reduce((sum, p) => sum + p.price, 0),
    [lookOfDayItems]
  );

  const trendingProducts = useMemo(
    () => products.filter((p) => p.isTrending).slice(0, 8),
    [products]
  );

  const newArrivals = useMemo(
    () => products.filter((p) => p.isNewArrival).slice(0, 4),
    [products]
  );

  const recentlyViewed = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return recentlyViewedIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p)).slice(0, 4);
  }, [recentlyViewedIds, products]);

  const handleShopLookOfDay = async () => {
    for (const item of lookOfDayItems) {
      await addToCart(item, item.sizes[0], item.colors[0], 1);
    }
    showToast("Added Sheru's complete Look of the Day to your bag.", 'success');
  };

  return (
    <div className="bg-[#F8F6F2]">
      {/* SECTION 1: HERO BANNER */}
      <section className="relative bg-[#18181B] text-white overflow-hidden">
        <div className="relative h-[78vh] min-h-[540px] max-h-[820px] w-full">
          <img
            src={SHERU_ASSETS.hero}
            alt="Sheru Bhai wearing bespoke charcoal wool overcoat in sunlit travertine gallery"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20"
            aria-hidden="true"
          />
          <div className="absolute inset-0 max-w-[1440px] mx-auto px-6 sm:px-12 flex flex-col justify-end pb-14 sm:pb-20">
            <div className="max-w-2xl">
              <p className="text-xs uppercase tracking-[0.26em] text-[#E5C98B] mb-3">
                ShopMate AI · Featuring Sheru Bhai
              </p>
              <h1 className="font-serif text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.05] text-white text-balance">
                THE ART OF MEN&apos;S STYLE
              </h1>
              <p className="mt-4 text-base sm:text-lg text-[#EAE2D3] max-w-xl leading-relaxed">
                Discover your style. Build your identity. Shop with Sheru.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="px-7 py-3.5 bg-white text-[#18181B] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E8E2D6] transition-colors whitespace-nowrap"
                >
                  EXPLORE COLLECTION
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('style-sheru')}
                  className="px-7 py-3.5 bg-[#18181B]/80 text-white border border-white/50 text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#A68446] hover:border-[#A68446] transition-colors whitespace-nowrap"
                >
                  STYLE WITH SHERU
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: FEATURED COLLECTIONS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5DFD3] pb-6 mb-10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1.5">
              Curated Capsules
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B]">
              Featured Collections
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#18181B] hover:text-[#7D612C] transition-colors whitespace-nowrap"
          >
            <span>View Full Catalogue</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURED_COLLECTIONS.map((col) => (
            <button
              key={col.title}
              type="button"
              onClick={() =>
                onNavigate('shop', { category: col.category, subCategory: col.subCategory })
              }
              className="group relative text-left bg-[#F1EDE4] border border-[#E5DFD3] overflow-hidden hover:border-[#B59456] transition-colors"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#E8E2D6]">
                <img
                  src={col.imageUrl}
                  alt={`Sheru Bhai modeling ${col.title}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-500"
                />
              </div>
              <div className="p-5 flex items-center justify-between gap-4 bg-[#F8F6F2]">
                <div>
                  <h3 className="font-serif text-2xl text-[#18181B] group-hover:text-[#7D612C] transition-colors">
                    {col.title}
                  </h3>
                  <p className="text-xs text-[#6B655D] mt-1 line-clamp-1">{col.subtitle}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#18181B] shrink-0 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 3: SHERU'S LOOK OF THE DAY */}
      <section className="bg-[#F1EDE4] border-y border-[#E5DFD3]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[420px] bg-[#E8E2D6] border border-[#DED7CA] overflow-hidden">
              <img
                src={SHERU_ASSETS.lookOfDay}
                alt="Sheru Bhai full-body Look of the Day outfit"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-2">
                Daily Editorial Ensemble
              </p>
              <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
                Sheru&apos;s Look of the Day
              </h2>
              <p className="text-sm sm:text-base text-[#4A4640] mt-3 max-w-xl leading-relaxed">
                A sun-drenched Mediterranean-meets-Colaba pairing curated by Sheru Bhai—crisp Supima Oxford shirting balanced with sand pleated tailoring, cognac leather accents, and a brushed-gold chronograph.
              </p>

              <div className="mt-8 divide-y divide-[#DED7CA] border-y border-[#DED7CA]">
                {lookOfDayItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(item)}
                      className="text-left group"
                    >
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#6B655D]">
                        {item.subCategory} · {item.brand}
                      </p>
                      <p className="text-sm font-medium text-[#18181B] group-hover:text-[#7D612C] transition-colors">
                        {item.name}
                      </p>
                    </button>
                    <span className="font-mono tabular-nums text-sm font-semibold text-[#18181B] shrink-0">
                      ₹{item.price.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8F6F2] p-5 border border-[#DED7CA]">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B655D]">
                  Complete 5-Piece Outfit Price
                </p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-0.5">
                  ₹{lookTotal.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleShopLookOfDay()}
                  className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] hover:bg-[#3F3F46] transition-colors"
                >
                  Shop This Look
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('style-sheru')}
                  className="px-5 py-3 border border-[#18181B] text-[#18181B] text-xs uppercase tracking-[0.15em] hover:bg-[#E8E2D6] transition-colors"
                >
                  Customize on Sheru
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: TRENDING PRODUCTS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5DFD3] pb-6 mb-10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1.5">
              Most Requested · Demonstration Catalogue
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B]">
              Trending Now
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#18181B] hover:text-[#7D612C]"
          >
            <span>Explore All {products.length} Pieces</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
          {trendingProducts.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onSelect={onSelectProduct}
              onQuickView={onQuickView}
            />
          ))}
        </div>
      </section>

      {/* SECTION 5: NEW ARRIVALS */}
      <section className="bg-[#EFEAE0] border-y border-[#E5DFD3]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DED7CA] pb-6 mb-10">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1.5">
                Fresh From The Atelier
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B]">
                New Arrivals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#18181B] hover:text-[#7D612C]"
            >
              <span>Shop New Season</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
            {newArrivals.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onSelect={onSelectProduct}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: AI PERSONAL STYLIST */}
      <section className="bg-[#18181B] text-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#D4B475]">
              Sheru Bhai AI Stylist
            </p>
            <h2 className="font-serif text-4xl sm:text-5xl font-semibold text-white leading-tight text-balance">
              NOT SURE WHAT TO WEAR?
            </h2>
            <p className="text-base text-[#D6CFC2] max-w-xl leading-relaxed">
              Tell Sheru Bhai your occasion, budget and preferences. Let him create your perfect look—whether in English, Hindi, or Hinglish—using real in-stock pieces from our catalogue.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenStylist}
                className="px-7 py-3.5 bg-white text-[#18181B] text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 hover:bg-[#E8E2D6] transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>ASK SHERU BHAI</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('style-sheru')}
                className="px-7 py-3.5 border border-white/40 text-white text-xs font-semibold uppercase tracking-[0.16em] hover:border-[#D4B475] hover:text-[#D4B475] transition-colors"
              >
                OPEN VIRTUAL TRY-ON
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#242429] border border-white/10 p-5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#D4B475] mb-2">
                Budget-Aware
              </p>
              <p className="text-sm text-[#EAE2D3] leading-relaxed">
                Ask &ldquo;Bhai, suggest a college outfit under ₹2,000&rdquo; and receive exact, in-stock outfit combinations.
              </p>
            </div>
            <div className="bg-[#242429] border border-white/10 p-5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#D4B475] mb-2">
                Multilingual Fluency
              </p>
              <p className="text-sm text-[#EAE2D3] leading-relaxed">
                Chat naturally in English, Hindi, or Hinglish—Sheru Bhai compares fabrics, fits, and pricing effortlessly.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: BRAND EXPERIENCE & RECENTLY VIEWED */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-b border-[#E5DFD3] pb-14">
          <div className="space-y-2.5">
            <Sparkles className="w-5 h-5 text-[#7D612C]" strokeWidth={1.5} />
            <h3 className="font-serif text-2xl text-[#18181B]">Exclusive Sheru Modeling</h3>
            <p className="text-sm text-[#6B655D] leading-relaxed">
              Every garment, timepiece, and leather accessory is styled directly on Sheru Bhai so proportions, drape, and pairing harmony are crystal clear.
            </p>
          </div>
          <div className="space-y-2.5">
            <Truck className="w-5 h-5 text-[#7D612C]" strokeWidth={1.5} />
            <h3 className="font-serif text-2xl text-[#18181B]">Insured Atelier Dispatch</h3>
            <p className="text-sm text-[#6B655D] leading-relaxed">
              Complimentary standard shipping above ₹2,499, express courier options, and transparent order tracking from confirmation to doorstep.
            </p>
          </div>
          <div className="space-y-2.5">
            <ShieldCheck className="w-5 h-5 text-[#7D612C]" strokeWidth={1.5} />
            <h3 className="font-serif text-2xl text-[#18181B]">Verified Server Security</h3>
            <p className="text-sm text-[#6B655D] leading-relaxed">
              Server-verified Razorpay signatures, Cash on Delivery support, and strict Firestore privacy controls protect every order.
            </p>
          </div>
        </div>

        {recentlyViewed.length > 0 && (
          <div className="pt-14">
            <div className="flex items-end justify-between mb-8">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#7D612C]">
                  Continue Exploring
                </p>
                <h2 className="font-serif text-3xl text-[#18181B]">Recently Viewed</h2>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {recentlyViewed.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onSelect={onSelectProduct}
                  onQuickView={onQuickView}
                />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
