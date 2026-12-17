import React, { useState } from 'react';
import { Heart, ShoppingBag, Star, X } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { SheruProductVisual } from './SheruProductVisual';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
  onViewFullDetails: (product: Product) => void;
}

export const QuickViewModal: React.FC<QuickViewModalProps> = ({
  product,
  onClose,
  onViewFullDetails,
}) => {
  const { addToCart, toggleWishlist, wishlistIds } = useShop();
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');

  if (!product) return null;

  const activeSize = selectedSize && product.sizes.includes(selectedSize) ? selectedSize : product.sizes[0];
  const activeColor = selectedColor && product.colors.includes(selectedColor) ? selectedColor : product.colors[0];
  const isWishlisted = wishlistIds.includes(product.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view ${product.name}`}
      className="fixed inset-0 z-50 bg-[#18181B]/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#F8F6F2] border border-[#DED7CA] max-w-3xl w-full grid grid-cols-1 md:grid-cols-2 overflow-hidden shadow-2xl">
        <SheruProductVisual
          product={product}
          selectedColor={activeColor}
          aspectClass="aspect-[3/4] md:h-full"
        />

        <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-start justify-between gap-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#7D612C]">
                {product.brand} · {product.subCategory}
              </p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick view"
                className="p-1 text-[#6B655D] hover:text-[#18181B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl text-[#18181B] mt-2 leading-tight">
              {product.name}
            </h2>

            <div className="flex items-center gap-3 mt-2 text-xs text-[#6B655D]">
              <span className="flex items-center gap-1 text-[#18181B] font-mono tabular-nums">
                <Star className="w-3.5 h-3.5 text-[#A68446]" fill="#A68446" />
                {product.rating.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.reviewCount} reviews</span>
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Demo Atelier Item</span>
                </>
              )}
            </div>

            <div className="flex items-baseline gap-3 mt-4 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-[#18181B]">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.originalPrice > product.price && (
                <span className="text-sm text-[#8E877D] line-through">
                  ₹{product.originalPrice.toLocaleString('en-IN')}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="text-xs font-medium text-[#7D612C]">
                  Save {product.discountPercent}%
                </span>
              )}
            </div>

            <p className="text-sm text-[#4A4640] leading-relaxed mt-4">
              {product.description}
            </p>

            {/* Color Selection */}
            <div className="mt-5">
              <p className="text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-2">
                Colour: <span className="text-[#18181B] font-medium">{activeColor}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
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

            {/* Size Selection */}
            <div className="mt-4">
              <p className="text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-2">
                Size: <span className="text-[#18181B] font-medium">{activeSize}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`min-w-[44px] px-3 py-1.5 text-xs font-mono border transition-colors ${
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
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#E5DFD3]">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={product.stock === 0}
                onClick={() => {
                  void addToCart(product, activeSize, activeColor, 1);
                  onClose();
                }}
                className="flex-1 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] flex items-center justify-center gap-2 hover:bg-[#3F3F46] disabled:bg-[#C8BFA8] transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{product.stock === 0 ? 'Out of Stock' : 'Add to Bag'}</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleWishlist(product)}
                aria-label="Toggle wishlist"
                className="w-12 border border-[#18181B] flex items-center justify-center text-[#18181B] hover:bg-[#F1EDE4]"
              >
                <Heart className="w-4 h-4" fill={isWishlisted ? 'currentColor' : 'none'} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onViewFullDetails(product);
                onClose();
              }}
              className="w-full py-2.5 text-xs uppercase tracking-[0.14em] text-[#18181B] border border-[#D4CCB9] hover:border-[#18181B] transition-colors"
            >
              View Full Product Details
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
