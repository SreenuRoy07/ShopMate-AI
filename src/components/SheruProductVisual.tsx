import React, { useState } from 'react';
import { COLOR_HEX_MAP } from '../data/demoCatalog';
import { Product } from '../types/shop';

interface SheruProductVisualProps {
  product: Pick<
    Product,
    'name' | 'category' | 'subCategory' | 'sheruImageUrl' | 'accentColor' | 'colors'
  >;
  selectedColor?: string;
  className?: string;
  aspectClass?: string;
}

/**
 * Renders Sheru Bhai wearing or styling the product with graceful fallback
 * and subtle garment-focus framing so every product showcases Sheru Bhai cleanly.
 */
export const SheruProductVisual: React.FC<SheruProductVisualProps> = ({
  product,
  selectedColor,
  className = '',
  aspectClass = 'aspect-[3/4]',
}) => {
  const [imgError, setImgError] = useState(false);
  const activeColorName = selectedColor || product.colors[0] || 'Charcoal';
  const swatchHex = COLOR_HEX_MAP[activeColorName] || product.accentColor || '#18181B';

  // Choose focal crop position on Sheru Bhai's editorial frame based on product category
  const objectPositionClass = (() => {
    const sub = product.subCategory.toLowerCase();
    if (sub.includes('shoe') || sub.includes('sneaker') || sub.includes('loafer') || sub.includes('boot') || sub.includes('sandal') || sub.includes('runner')) {
      return 'object-[center_85%] scale-[1.08]';
    }
    if (sub.includes('sunglass') || sub.includes('chain') || sub.includes('hat') || sub.includes('cap')) {
      return 'object-[center_18%] scale-[1.06]';
    }
    if (sub.includes('watch') || sub.includes('bag') || sub.includes('wallet') || sub.includes('ring') || sub.includes('bracelet')) {
      return 'object-[center_45%] scale-[1.05]';
    }
    if (sub.includes('trouser') || sub.includes('jean') || sub.includes('short') || sub.includes('belt')) {
      return 'object-[center_62%] scale-[1.05]';
    }
    return 'object-[center_28%]';
  })();

  return (
    <div
      className={`relative overflow-hidden bg-[#EFEAE0] ${aspectClass} ${className}`}
    >
      {!imgError && product.sheruImageUrl ? (
        <img
          src={product.sheruImageUrl}
          alt={`Sheru Bhai styling ${product.name} in ${activeColorName}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] ${objectPositionClass}`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#F1EDE4] to-[#E5DDD0]">
          <svg
            viewBox="0 0 80 80"
            className="w-16 h-16 mb-3 text-[#7D612C]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            <circle cx="40" cy="34" r="18" />
            <path d="M24 28c-4-7 2-14 8-12M56 28c4-7-2-14-8-12" />
            <rect x="28" y="29" width="10" height="6" rx="2" fill="#18181B" />
            <rect x="42" y="29" width="10" height="6" rx="2" fill="#18181B" />
            <path d="M38 31h4" />
            <path d="M24 64c2-11 30-11 32 0" />
          </svg>
          <span className="font-serif text-lg text-[#18181B]">{product.name}</span>
          <span className="text-xs text-[#6B655D] mt-1">{product.subCategory}</span>
        </div>
      )}

      {/* Subtle color-swatch editorial framing indicator at bottom-left */}
      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 bg-[#F8F6F2]/90 backdrop-blur-sm px-2 py-1 border border-[#DED7CA]/80">
        <span
          className="w-2.5 h-2.5 border border-black/15 shrink-0"
          style={{ backgroundColor: swatchHex }}
          aria-hidden="true"
        />
        <span className="text-[11px] tracking-wide text-[#18181B] font-medium">
          {activeColorName}
        </span>
      </div>
    </div>
  );
};
