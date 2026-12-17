import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Filter, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { CATEGORY_SUBCATEGORIES } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { ProductCard } from '../components/ProductCard';
import { BackButton } from '../components/BackButton';
import { CatalogFilterState, CatalogSortOption, DEFAULT_CATALOG_FILTERS } from '../lib/navigation';

interface CatalogPageProps {
  filterState: CatalogFilterState;
  searchTriggerToken: number;
  onFilterChange: (next: CatalogFilterState, historyMode?: 'push' | 'replace') => void;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onQuickView: (product: Product) => void;
}

const PAGE_SIZE = 12;

export const CatalogPage: React.FC<CatalogPageProps> = ({
  filterState,
  searchTriggerToken,
  onFilterChange,
  onBack,
  onSelectProduct,
  onQuickView,
}) => {
  const { products, usingDemoFallback } = useShop();

  const {
    category: selectedCategory,
    subCategory: selectedSubCategory,
    searchTerm,
    brand: selectedBrand,
    size: selectedSize,
    color: selectedColor,
    maxPrice,
    minDiscount,
    minRating,
    inStockOnly,
    sortBy,
    page,
  } = filterState;

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [nlHint, setNlHint] = useState<string | null>(null);
  const lastParsedTokenRef = useRef<number>(0);

  const updateFilters = (
    patch: Partial<CatalogFilterState>,
    historyMode: 'push' | 'replace' = 'replace'
  ) => {
    onFilterChange({ ...filterState, ...patch }, historyMode);
  };

  // Parse natural-language search queries only when a new search is triggered (never on Back restoration)
  useEffect(() => {
    if (!searchTriggerToken || searchTriggerToken === lastParsedTokenRef.current) {
      return;
    }
    lastParsedTokenRef.current = searchTriggerToken;

    const queryText = filterState.searchTerm.trim();
    if (!queryText) {
      setNlHint(null);
      return;
    }

    const q = queryText.toLowerCase();
    const underMatch = q.match(/(?:under|below|less than|within|max)\s*₹?\s*([\d,]+)/);
    let nextState = filterState;
    if (underMatch?.[1]) {
      const parsedPrice = Number(underMatch[1].replace(/,/g, ''));
      if (parsedPrice > 0 && parsedPrice <= 25000) {
        nextState = { ...filterState, maxPrice: parsedPrice, page: 1 };
        onFilterChange(nextState, 'replace');
      }
    }

    let cancelled = false;
    fetch('/api/ai/parse-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: queryText }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (parsed: {
          category?: string;
          subCategory?: string;
          color?: string;
          maxPrice?: number;
          keywords?: string[];
        } | null) => {
          if (cancelled || !parsed) return;
          const hints: string[] = [];
          const patch: Partial<CatalogFilterState> = { page: 1 };
          if (parsed.maxPrice && parsed.maxPrice > 0) {
            patch.maxPrice = Math.min(25000, Math.round(parsed.maxPrice));
            hints.push(`Under ₹${parsed.maxPrice.toLocaleString('en-IN')}`);
          }
          if (parsed.color) {
            patch.color = parsed.color;
            hints.push(parsed.color);
          }
          if (parsed.category && ['Clothing', 'Footwear', 'Accessories', 'Bags', 'Grooming'].includes(parsed.category)) {
            patch.category = parsed.category;
            hints.push(parsed.category);
          }
          if (parsed.keywords?.length) {
            patch.searchTerm = parsed.keywords.join(' ');
          }
          if (Object.keys(patch).length > 1) {
            onFilterChange({ ...nextState, ...patch }, 'replace');
          }
          if (hints.length > 0) {
            setNlHint(`Applied smart filters: ${hints.join(' · ')}`);
          }
        }
      )
      .catch(() => {
        // Local filter matching continues seamlessly
      });

    return () => {
      cancelled = true;
    };
  }, [searchTriggerToken]);

  const allBrands = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.brand))).sort()],
    [products]
  );

  const allColors = useMemo(
    () => ['All', ...Array.from(new Set(products.flatMap((p) => p.colors))).sort()],
    [products]
  );

  const allSizes = useMemo(
    () => ['All', ...Array.from(new Set(products.flatMap((p) => p.sizes)))],
    [products]
  );

  const subCategoriesForCategory = useMemo(() => {
    if (selectedCategory === 'All') {
      return ['All', ...Array.from(new Set(products.map((p) => p.subCategory))).sort()];
    }
    return ['All', ...(CATEGORY_SUBCATEGORIES[selectedCategory] || [])];
  }, [selectedCategory, products]);

  const filteredProducts = useMemo(() => {
    const cleanQ = searchTerm
      .toLowerCase()
      .replace(/(?:show|find|suggest|me|under|below|rupees|rs\.?|₹|[\d,]+)/g, ' ')
      .trim();
    const tokens = cleanQ.split(/\s+/).filter((t) => t.length > 1);

    const list = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (
        selectedSubCategory !== 'All' &&
        p.subCategory.toLowerCase() !== selectedSubCategory.toLowerCase()
      ) {
        return false;
      }
      if (selectedBrand !== 'All' && p.brand !== selectedBrand) return false;
      if (
        selectedColor !== 'All' &&
        !p.colors.some((c) => c.toLowerCase() === selectedColor.toLowerCase())
      ) {
        return false;
      }
      if (selectedSize !== 'All' && !p.sizes.includes(selectedSize)) return false;
      if (p.price > maxPrice) return false;
      if (p.discountPercent < minDiscount) return false;
      if (p.rating < minRating) return false;
      if (inStockOnly && p.stock <= 0) return false;

      if (tokens.length > 0) {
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
        return tokens.some((tok) => haystack.includes(tok.replace(/s$/, '')));
      }
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price_asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'newest':
        sorted.sort((a, b) => Number(Boolean(b.isNewArrival)) - Number(Boolean(a.isNewArrival)));
        break;
      case 'rating':
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case 'best_selling':
        sorted.sort((a, b) => b.reviewCount - a.reviewCount);
        break;
      default:
        sorted.sort(
          (a, b) =>
            Number(Boolean(b.isTrending)) - Number(Boolean(a.isTrending)) || b.rating - a.rating
        );
    }
    return sorted;
  }, [
    products,
    selectedCategory,
    selectedSubCategory,
    selectedBrand,
    selectedColor,
    selectedSize,
    maxPrice,
    minDiscount,
    minRating,
    inStockOnly,
    searchTerm,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const resetAllFilters = () => {
    setNlHint(null);
    onFilterChange({ ...DEFAULT_CATALOG_FILTERS }, 'replace');
  };

  const FilterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-[#DED7CA] pb-3">
        <span className="text-xs uppercase tracking-[0.18em] font-semibold text-[#18181B]">
          Refine Catalogue
        </span>
        <button
          type="button"
          onClick={resetAllFilters}
          className="text-xs text-[#7D612C] hover:underline"
        >
          Reset All
        </button>
      </div>

      {/* Category */}
      <div>
        <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2.5">Category</p>
        <div className="space-y-1.5">
          {['All', 'Clothing', 'Footwear', 'Accessories', 'Bags', 'Grooming'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() =>
                updateFilters({ category: cat, subCategory: 'All', page: 1 }, 'push')
              }
              className={`block w-full text-left px-2.5 py-1.5 text-sm transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#18181B] text-white font-medium'
                  : 'text-[#18181B] hover:bg-[#EFEAE0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-category */}
      <div>
        <label className="block text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
          Sub-category
        </label>
        <select
          value={selectedSubCategory}
          onChange={(e) =>
            updateFilters({ subCategory: e.target.value, page: 1 }, 'push')
          }
          className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9] text-[#18181B]"
        >
          {subCategoriesForCategory.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>
      </div>

      {/* Price Range */}
      <div>
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="uppercase tracking-[0.14em] text-[#6B655D]">Max Price</span>
          <span className="font-mono tabular-nums font-semibold text-[#18181B]">
            ₹{maxPrice.toLocaleString('en-IN')}
          </span>
        </div>
        <input
          type="range"
          min={700}
          max={25000}
          step={250}
          value={maxPrice}
          onChange={(e) =>
            updateFilters({ maxPrice: Number(e.target.value), page: 1 })
          }
          className="w-full accent-[#18181B]"
        />
      </div>

      {/* Brand */}
      <div>
        <label className="block text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
          House / Brand
        </label>
        <select
          value={selectedBrand}
          onChange={(e) =>
            updateFilters({ brand: e.target.value, page: 1 })
          }
          className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9] text-[#18181B]"
        >
          {allBrands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {/* Colour */}
      <div>
        <label className="block text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
          Colour
        </label>
        <select
          value={selectedColor}
          onChange={(e) =>
            updateFilters({ color: e.target.value, page: 1 })
          }
          className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9] text-[#18181B]"
        >
          {allColors.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Size */}
      <div>
        <label className="block text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
          Size
        </label>
        <select
          value={selectedSize}
          onChange={(e) =>
            updateFilters({ size: e.target.value, page: 1 })
          }
          className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9] text-[#18181B]"
        >
          {allSizes.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Discount & Rating */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] uppercase tracking-[0.12em] text-[#6B655D] mb-1.5">
            Discount
          </label>
          <select
            value={minDiscount}
            onChange={(e) =>
              updateFilters({ minDiscount: Number(e.target.value), page: 1 })
            }
            className="w-full px-2.5 py-2 text-xs bg-white border border-[#D4CCB9]"
          >
            <option value={0}>Any</option>
            <option value={20}>20%+</option>
            <option value={25}>25%+</option>
            <option value={30}>30%+</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-[0.12em] text-[#6B655D] mb-1.5">
            Rating
          </label>
          <select
            value={minRating}
            onChange={(e) =>
              updateFilters({ minRating: Number(e.target.value), page: 1 })
            }
            className="w-full px-2.5 py-2 text-xs bg-white border border-[#D4CCB9]"
          >
            <option value={0}>Any</option>
            <option value={4.5}>4.5★ & up</option>
            <option value={4.8}>4.8★ & up</option>
          </select>
        </div>
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2.5 text-sm text-[#18181B] cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) =>
            updateFilters({ inStockOnly: e.target.checked, page: 1 })
          }
          className="w-4 h-4 accent-[#18181B]"
        />
        <span>In-stock pieces only</span>
      </label>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-14">
      <BackButton onClick={onBack} className="mb-5" />

      {/* Header Banner */}
      <div className="border-b border-[#E5DFD3] pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#7D612C] mb-1">
            Men&apos;s Atelier Collection {usingDemoFallback ? '· Demonstration Catalogue' : ''}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
            {selectedSubCategory !== 'All'
              ? selectedSubCategory
              : selectedCategory !== 'All'
              ? selectedCategory
              : 'All Menswear'}
          </h1>
          <p className="text-sm text-[#6B655D] mt-1.5">
            Every piece is styled on Sheru Bhai. Showing {filteredProducts.length} of {products.length} pieces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-white border border-[#D4CCB9] px-3 py-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) =>
                updateFilters({ searchTerm: e.target.value, page: 1 })
              }
              placeholder="Filter within results..."
              className="text-sm bg-transparent focus:outline-none w-44 sm:w-56"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => updateFilters({ searchTerm: '', page: 1 })}
                aria-label="Clear filter text"
                className="text-[#6B655D] hover:text-[#18181B]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden px-4 py-2.5 bg-[#F1EDE4] border border-[#D4CCB9] text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
          </button>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) =>
              updateFilters({ sortBy: e.target.value as CatalogSortOption })
            }
            className="px-3.5 py-2.5 bg-white border border-[#D4CCB9] text-xs uppercase tracking-[0.1em] text-[#18181B]"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest</option>
            <option value="rating">Customer Rating</option>
            <option value="best_selling">Best Selling</option>
          </select>
        </div>
      </div>

      {nlHint && (
        <div className="mb-6 bg-[#F1EDE4] border border-[#DED7CA] px-4 py-3 flex items-center justify-between gap-4 text-xs text-[#18181B]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7D612C]" />
            <span>{nlHint}</span>
          </div>
          <button type="button" onClick={resetAllFilters} className="underline text-[#7D612C]">
            Clear
          </button>
        </div>
      )}

      {/* Mobile Drawer Filters */}
      {mobileFiltersOpen && (
        <div className="lg:hidden mb-8 bg-[#F1EDE4] border border-[#DED7CA] p-5">
          {FilterPanel}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-24 bg-[#F1EDE4] border border-[#DED7CA] p-6">
            {FilterPanel}
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {paginatedProducts.length === 0 ? (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-12 text-center">
              <Filter className="w-8 h-8 text-[#7D612C] mx-auto mb-3" />
              <h2 className="font-serif text-2xl text-[#18181B] mb-2">
                No pieces match those filters
              </h2>
              <p className="text-sm text-[#6B655D] mb-6">
                Try widening your price ceiling or clearing a category filter.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                {paginatedProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onSelect={onSelectProduct}
                    onQuickView={onQuickView}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => {
                      updateFilters({ page: Math.max(1, page - 1) });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-4 py-2 border border-[#D4CCB9] text-xs uppercase tracking-[0.12em] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="px-4 text-xs font-mono tabular-nums text-[#6B655D]">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => {
                      updateFilters({ page: Math.min(totalPages, page + 1) });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-4 py-2 border border-[#D4CCB9] text-xs uppercase tracking-[0.12em] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
