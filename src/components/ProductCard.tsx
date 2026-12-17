import React, { useState } from 'react';
import { Eye, Heart, ShoppingBag, Star } from 'lucide-react';
import { COLOR_HEX_MAP } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { Product } from '../types/shop';
import { SheruProductVisual } from './SheruProductVisual';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onQuickView: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
  onQuickView,
}) => {
  const { wishlistIds, toggleWishlist, addToCart } = useShop();
  const [activeColor, setActiveColor] = useState(product.colors[0] || 'Black');
  const isWishlisted = wishlistIds.includes(product.id);

  return (
    <article className="group flex flex-col bg-[#F8F6F2] border border-[#E5DFD3] hover:border-[#B59456] transition-all duration-200 hover:-translate-y-0.5">
      {/* Sheru Bhai Visual Frame */}
      <div className="relative">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="w-full block text-left focus-visible:outline-2 focus-visible:outline-[#18181B]"
          aria-label={`View ${product.name}`}
        >
          <SheruProductVisual
            product={product}
            selectedColor={activeColor}
            aspectClass="aspect-[3/4]"
          />
        </button>

        {/* Top-right functional icon affordances */}
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void toggleWishlist(product)}
            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
            className="w-9 h-9 bg-[#F8F6F2]/92 border border-[#DED7CA] flex items-center justify-center text-[#18181B] hover:bg-[#18181B] hover:text-white transition-colors"
          >
            <Heart
              className="w-4 h-4"
              strokeWidth={1.6}
              fill={isWishlisted ? 'currentColor' : 'none'}
            />
          </button>
          <button
            type="button"
            onClick={() => onQuickView(product)}
            aria-label={`Quick view ${product.name}`}
            className="w-9 h-9 bg-[#F8F6F2]/92 border border-[#DED7CA] flex items-center justify-center text-[#18181B] hover:bg-[#18181B] hover:text-white transition-colors"
          >
            <Eye className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Product Metadata & Action Zone */}
      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.12em] text-[#6B655D] mb-1">
            <span className="truncate">{product.brand} · {product.subCategory}</span>
            <span className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[#18181B]">
              <Star className="w-3 h-3 text-[#A68446]" fill="#A68446" />
              {product.rating.toFixed(1)}
              <span className="text-[#6B655D]">({product.reviewCount})</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left block w-full"
          >
            <h3 className="text-[15px] font-semibold text-[#18181B] leading-snug line-clamp-2 group-hover:text-[#7D612C] transition-colors">
              {product.name}
            </h3>
          </button>
        </div>

        {/* Swatches + Tabular Pricing + Add to Bag */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="Available colours">
              {product.colors.slice(0, 4).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setActiveColor(col)}
                  title={col}
                  aria-label={`Select colour ${col}`}
                  className={`w-4 h-4 border transition-transform ${
                    activeColor === col
                      ? 'border-[#18181B] scale-110 ring-1 ring-[#18181B] ring-offset-1'
                      : 'border-[#C8BFA8]'
                  }`}
                  style={{ backgroundColor: COLOR_HEX_MAP[col] || '#18181B' }}
                />
              ))}
            </div>

            {product.stock <= 5 && product.stock > 0 && (
              <span className="text-[11px] text-[#7D612C]">Only {product.stock} left</span>
            )}
            {product.stock === 0 && (
              <span className="text-[11px] text-red-700">Out of stock</span>
            )}
          </div>

          <div className="border-t border-[#ECE6DA] pt-2.5 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono tabular-nums">
              <div className="flex items-baseline gap-2">
                <span className="text-[15px] font-semibold text-[#18181B]">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
                {product.originalPrice > product.price && (
                  <span className="text-xs text-[#8E877D] line-through">
                    ₹{product.originalPrice.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              {product.originalPrice > product.price && product.discountPercent > 0 && (
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#7D612C]">
                  {product.discountPercent}% OFF
                </span>
              )}
            </div>
            {product.originalPrice > product.price && (
              <p className="text-[11px] font-mono tabular-nums text-[#4D5B47]">
                You save ₹{(product.originalPrice - product.price).toLocaleString('en-IN')}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={product.stock === 0}
            onClick={() => void addToCart(product, product.sizes[0], activeColor, 1)}
            className="w-full py-2.5 px-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] flex items-center justify-center gap-2 hover:bg-[#3F3F46] disabled:bg-[#C8BFA8] disabled:cursor-not-allowed transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{product.stock === 0 ? 'Sold Out' : 'Add to Bag'}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
