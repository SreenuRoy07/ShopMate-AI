import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { SheruProductVisual } from './SheruProductVisual';
import { BackButton } from './BackButton';

interface CartDrawerProps {
  onCheckout: () => void;
  onExplore: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onCheckout, onExplore }) => {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartOriginalTotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
  } = useShop();

  if (!cartDrawerOpen) return null;

  const savings = Math.max(0, cartOriginalTotal - cartSubtotal);
  const deliveryFee = cartSubtotal >= 2499 || cartSubtotal === 0 ? 0 : 149;
  const finalTotal = cartSubtotal + deliveryFee;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/55 backdrop-blur-xs"
    >
      <div
        className="flex-1"
        onClick={() => setCartDrawerOpen(false)}
        aria-hidden="true"
      />

      <div className="w-full max-w-md bg-[#F8F6F2] h-full border-l border-[#DED7CA] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5DFD3]">
          <div className="flex items-center justify-between mb-3">
            <BackButton onClick={() => setCartDrawerOpen(false)} className="px-3 py-1.5" />
            <button
              type="button"
              onClick={() => setCartDrawerOpen(false)}
              aria-label="Close shopping bag"
              className="p-2 text-[#6B655D] hover:text-[#18181B]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#7D612C]">
              ShopMate AI
            </p>
            <h2 className="font-serif text-2xl text-[#18181B]">
              Shopping Bag ({cartCount})
            </h2>
          </div>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E5DFD3]">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-[#A68446] mb-3" strokeWidth={1.3} />
              <h3 className="font-serif text-2xl text-[#18181B]">Your bag is empty</h3>
              <p className="text-sm text-[#6B655D] mt-1 mb-6 max-w-xs">
                Explore Sheru Bhai&apos;s curated menswear essentials or build a custom look in Style Sheru.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  onExplore();
                }}
                className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.id} className="py-4 flex gap-4">
                <div className="w-20 shrink-0">
                  <SheruProductVisual
                    product={{
                      name: item.name,
                      category: 'Clothing',
                      subCategory: item.subCategory || 'Atelier',
                      sheruImageUrl: item.sheruImageUrl,
                      accentColor: item.accentColor,
                      colors: [item.color],
                    }}
                    selectedColor={item.color}
                    aspectClass="aspect-[3/4]"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                        {item.brand}
                      </p>
                      <button
                        type="button"
                        onClick={() => void removeFromCart(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#8E877D] hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h4 className="text-sm font-medium text-[#18181B] line-clamp-1">
                      {item.name}
                    </h4>
                    <p className="text-xs text-[#6B655D] mt-0.5">
                      Size {item.size} · {item.color}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center border border-[#D4CCB9] bg-white">
                      <button
                        type="button"
                        onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-7 h-7 flex items-center justify-center hover:bg-[#F1EDE4]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-mono tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => void updateCartQuantity(item.id, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="w-7 h-7 flex items-center justify-center hover:bg-[#F1EDE4]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="font-mono tabular-nums text-sm font-semibold text-[#18181B]">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary Footer */}
        {cart.length > 0 && (
          <div className="border-t border-[#DED7CA] bg-[#F1EDE4] p-6 space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#6B655D]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  ₹{cartSubtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-[#7D612C]">
                  <span>Catalogue Savings</span>
                  <span className="font-mono tabular-nums">
                    -₹{savings.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#6B655D]">
                <span>Standard Delivery</span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  {deliveryFee === 0 ? 'Complimentary' : `₹${deliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-[#18181B] pt-2 border-t border-[#DED7CA]">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">
                  ₹{finalTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCartDrawerOpen(false);
                onCheckout();
              }}
              className="w-full py-3.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em] hover:bg-[#3F3F46] transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
