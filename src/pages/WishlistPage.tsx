import React, { useMemo } from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { SheruProductVisual } from '../components/SheruProductVisual';
import { BackButton } from '../components/BackButton';

interface WishlistPageProps {
  onBack: () => void;
  onSelectProduct: (p: Product) => void;
  onExplore: () => void;
}

export const WishlistPage: React.FC<WishlistPageProps> = ({
  onBack,
  onSelectProduct,
  onExplore,
}) => {
  const { products, wishlistIds, toggleWishlist, addToCart } = useShop();

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
      <BackButton onClick={onBack} className="mb-6" />
      <div className="border-b border-[#E5DFD3] pb-6 mb-10">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
          Curated Wardrobe
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
          Saved Wishlist ({savedProducts.length})
        </h1>
      </div>

      {savedProducts.length === 0 ? (
        <div className="bg-[#F1EDE4] border border-[#DED7CA] p-14 text-center max-w-xl mx-auto">
          <Heart className="w-9 h-9 text-[#A68446] mx-auto mb-3" strokeWidth={1.4} />
          <h2 className="font-serif text-2xl text-[#18181B]">No saved pieces yet</h2>
          <p className="text-sm text-[#6B655D] mt-2 mb-6">
            Save garments, footwear, watches, or grooming rituals while browsing to revisit or move them to your bag later.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
          >
            Browse Menswear
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {savedProducts.map((p) => (
            <div key={p.id} className="bg-white border border-[#E5DFD3] flex flex-col justify-between">
              <button
                type="button"
                onClick={() => onSelectProduct(p)}
                className="text-left block w-full"
              >
                <SheruProductVisual product={p} aspectClass="aspect-[3/4]" />
                <div className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                    {p.brand} · {p.subCategory}
                  </p>
                  <h3 className="font-medium text-sm text-[#18181B] mt-1 line-clamp-1">
                    {p.name}
                  </h3>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#18181B] mt-1">
                    ₹{p.price.toLocaleString('en-IN')}
                  </p>
                </div>
              </button>

              <div className="px-4 pb-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void addToCart(p, p.sizes[0], p.colors[0], 1);
                  }}
                  className="flex-1 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Move to Bag</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggleWishlist(p)}
                  aria-label={`Remove ${p.name} from wishlist`}
                  className="px-3 border border-[#D4CCB9] text-[#6B655D] hover:text-red-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
