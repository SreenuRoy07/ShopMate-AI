import React, { useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User as UserIcon, X } from 'lucide-react';
import { CATEGORY_SUBCATEGORIES } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';

export type AppRoute =
  | 'home'
  | 'shop'
  | 'product'
  | 'style-sheru'
  | 'wishlist'
  | 'account'
  | 'checkout'
  | 'orders'
  | 'admin'
  | 'contact'
  | 'policies';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, params?: { category?: string; subCategory?: string; productId?: string; searchQuery?: string }) => void;
  onOpenSearch: () => void;
}

const MEGA_MENU_CATEGORIES = ['Clothing', 'Footwear', 'Accessories', 'Grooming'] as const;

export const Header: React.FC<HeaderProps> = ({
  currentRoute,
  onNavigate,
  onOpenSearch,
}) => {
  const { cartCount, wishlistIds, user, isAdmin, setCartDrawerOpen } = useShop();
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (
    route: AppRoute,
    params?: { category?: string; subCategory?: string }
  ) => {
    setHoveredMenu(null);
    setMobileMenuOpen(false);
    onNavigate(route, params);
  };

  return (
    <header
      className="sticky top-0 z-40 bg-[#F8F6F2]/95 backdrop-blur-md border-b border-[#E5DFD3]"
      onMouseLeave={() => setHoveredMenu(null)}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 hover:text-[#7D612C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#18181B]"
        >
          ShopMate AI
        </button>

        {/* Zone 2: Clean Single-Line Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-6 text-[13px] tracking-[0.06em] font-medium text-[#4A4640]"
        >
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
              currentRoute === 'home'
                ? 'text-[#18181B] border-[#18181B]'
                : 'border-transparent hover:text-[#18181B] hover:border-[#A68446]'
            }`}
          >
            Home
          </button>

          {(['Clothing', 'Footwear', 'Accessories'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onMouseEnter={() => setHoveredMenu(cat)}
              onFocus={() => setHoveredMenu(cat)}
              onClick={() => handleLinkClick('shop', { category: cat })}
              className="py-1 border-b border-transparent hover:text-[#18181B] hover:border-[#A68446] transition-colors whitespace-nowrap shrink-0"
            >
              {cat}
            </button>
          ))}

          <button
            type="button"
            onMouseEnter={() => setHoveredMenu('Accessories')}
            onClick={() => handleLinkClick('shop', { category: 'Accessories', subCategory: 'Watches' })}
            className="py-1 border-b border-transparent hover:text-[#18181B] hover:border-[#A68446] transition-colors whitespace-nowrap shrink-0"
          >
            Watches
          </button>

          <button
            type="button"
            onMouseEnter={() => setHoveredMenu('Grooming')}
            onClick={() => handleLinkClick('shop', { category: 'Grooming' })}
            className="py-1 border-b border-transparent hover:text-[#18181B] hover:border-[#A68446] transition-colors whitespace-nowrap shrink-0"
          >
            Grooming
          </button>

          <button
            type="button"
            onMouseEnter={() => setHoveredMenu(null)}
            onClick={() => handleLinkClick('style-sheru')}
            className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
              currentRoute === 'style-sheru'
                ? 'text-[#7D612C] border-[#7D612C]'
                : 'border-transparent text-[#7D612C] hover:text-[#18181B] hover:border-[#18181B]'
            }`}
          >
            Style Sheru
          </button>
        </nav>

        {/* Zone 3: Right Affordances (Search, Wishlist, Account, Cart) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search products by text, image, or voice"
            className="min-w-[40px] min-h-[40px] px-2 flex items-center justify-center text-[#18181B] hover:text-[#7D612C] transition-colors"
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('wishlist')}
            aria-label={`Wishlist (${wishlistIds.length} items)`}
            className="relative min-w-[40px] min-h-[40px] px-2 flex items-center justify-center text-[#18181B] hover:text-[#7D612C] transition-colors"
          >
            <Heart className="w-[18px] h-[18px]" strokeWidth={1.6} />
            {wishlistIds.length > 0 && (
              <span className="ml-1 text-[11px] font-mono tabular-nums text-[#6B655D]">
                {wishlistIds.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('account')}
            aria-label="My Account"
            className="min-w-[40px] min-h-[40px] px-2 flex items-center gap-1.5 text-[#18181B] hover:text-[#7D612C] transition-colors"
          >
            <UserIcon className="w-[18px] h-[18px]" strokeWidth={1.6} />
            <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">
              {user ? (user.displayName?.split(' ')[0] || 'Account') : 'Account'}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleLinkClick('admin')}
              className="hidden sm:inline-flex px-2.5 py-1.5 text-[11px] tracking-[0.12em] uppercase border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Admin
            </button>
          )}

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label={`Shopping bag (${cartCount} items)`}
            className="min-w-[40px] min-h-[40px] pl-2 pr-1 flex items-center gap-1.5 text-[#18181B] hover:text-[#7D612C] transition-colors"
          >
            <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={1.6} />
            <span className="text-xs font-mono tabular-nums font-medium">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-[#18181B]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Desktop Luxury Mega-Menu */}
      {hoveredMenu && MEGA_MENU_CATEGORIES.includes(hoveredMenu as (typeof MEGA_MENU_CATEGORIES)[number]) && (
        <div className="hidden lg:block absolute left-0 right-0 bg-[#F8F6F2] border-b border-[#DED7CA] shadow-sm">
          <div className="max-w-[1440px] mx-auto px-8 py-8 grid grid-cols-12 gap-8">
            <div className="col-span-4 border-r border-[#E5DFD3] pr-6">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#7D612C] mb-2">
                Curated Menswear
              </p>
              <h3 className="font-serif text-3xl text-[#18181B] mb-2">{hoveredMenu}</h3>
              <p className="text-sm text-[#6B655D] leading-relaxed mb-4">
                Every garment and accessory is modeled exclusively by Sheru Bhai in tailored, real-world editorial pairings.
              </p>
              <button
                type="button"
                onClick={() => handleLinkClick('shop', { category: hoveredMenu })}
                className="text-xs uppercase tracking-[0.14em] text-[#18181B] border-b border-[#18181B] pb-0.5 hover:text-[#7D612C] hover:border-[#7D612C] transition-colors"
              >
                Explore All {hoveredMenu}
              </button>
            </div>

            <div className="col-span-5">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#6B655D] mb-3">
                Categories
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
                {(CATEGORY_SUBCATEGORIES[hoveredMenu] || []).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() =>
                      handleLinkClick('shop', { category: hoveredMenu, subCategory: sub })
                    }
                    className="text-left text-sm text-[#18181B] hover:text-[#7D612C] transition-colors py-0.5"
                  >
                    {sub}
                  </button>
                ))}
                {hoveredMenu === 'Accessories' && (
                  <button
                    type="button"
                    onClick={() => handleLinkClick('shop', { category: 'Bags' })}
                    className="text-left text-sm font-medium text-[#7D612C] hover:text-[#18181B] transition-colors py-0.5"
                  >
                    Luxury Travel & Bags
                  </button>
                )}
              </div>
            </div>

            <div className="col-span-3 flex flex-col justify-between bg-[#F1EDE4] p-5 border border-[#E5DFD3]">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#7D612C] mb-1">
                  Virtual Atelier
                </p>
                <p className="font-serif text-xl text-[#18181B] mb-2">
                  Style Sheru Studio
                </p>
                <p className="text-xs text-[#6B655D] leading-relaxed">
                  Mix and match jackets, trousers, watches, and footwear on Sheru Bhai before adding to bag.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleLinkClick('style-sheru')}
                className="mt-4 w-full py-2.5 bg-[#18181B] text-white text-xs tracking-[0.14em] uppercase hover:bg-[#3F3F46] transition-colors"
              >
                Open Outfit Builder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#F8F6F2] border-t border-[#E5DFD3] px-5 py-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Home', route: 'home' as AppRoute },
              { label: 'All Menswear', route: 'shop' as AppRoute },
              { label: 'Clothing', route: 'shop' as AppRoute, category: 'Clothing' },
              { label: 'Footwear', route: 'shop' as AppRoute, category: 'Footwear' },
              { label: 'Accessories', route: 'shop' as AppRoute, category: 'Accessories' },
              { label: 'Watches', route: 'shop' as AppRoute, category: 'Accessories', subCategory: 'Watches' },
              { label: 'Bags', route: 'shop' as AppRoute, category: 'Bags' },
              { label: 'Grooming', route: 'shop' as AppRoute, category: 'Grooming' },
              { label: 'Style Sheru', route: 'style-sheru' as AppRoute },
              { label: 'My Orders', route: 'orders' as AppRoute },
              { label: 'Contact', route: 'contact' as AppRoute },
              ...(isAdmin ? [{ label: 'Admin Console', route: 'admin' as AppRoute }] : []),
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() =>
                  handleLinkClick(item.route, {
                    category: item.category,
                    subCategory: item.subCategory,
                  })
                }
                className="text-left px-3 py-2.5 bg-[#F1EDE4] border border-[#E5DFD3] text-sm font-medium text-[#18181B]"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
};
