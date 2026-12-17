import React, { useEffect, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { ShopProvider, useShop } from './context/ShopContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppRoute, Header } from './components/Header';
import { SearchOverlay } from './components/SearchOverlay';
import { QuickViewModal } from './components/QuickViewModal';
import { CartDrawer } from './components/CartDrawer';
import { SheruStylistChat } from './components/SheruStylistChat';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { StyleSheruPage } from './pages/StyleSheruPage';
import { WishlistPage } from './pages/WishlistPage';
import { AccountPage } from './pages/AccountPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ContactPage } from './pages/ContactPage';
import { PoliciesPage, PolicySection } from './pages/PoliciesPage';
import { Product } from './types/shop';

const StorefrontShell: React.FC = () => {
  const { products, toasts, dismissToast } = useShop();

  const [route, setRoute] = useState<AppRoute>('home');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [tryOnProduct, setTryOnProduct] = useState<Product | null>(null);
  const [policySection, setPolicySection] = useState<PolicySection>('faq');

  const [searchOpen, setSearchOpen] = useState(false);
  const [stylistOpen, setStylistOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigateTo = (
    nextRoute: AppRoute,
    params?: {
      category?: string;
      subCategory?: string;
      productId?: string;
      searchQuery?: string;
      policy?: PolicySection;
    }
  ) => {
    setRoute(nextRoute);
    if (params?.category !== undefined) {
      setCategoryFilter(params.category);
      setSubCategoryFilter(params.subCategory || 'All');
    } else if (nextRoute === 'shop' && !params?.searchQuery) {
      setCategoryFilter('All');
      setSubCategoryFilter('All');
    }
    if (params?.searchQuery !== undefined) {
      setSearchQuery(params.searchQuery);
    } else if (nextRoute !== 'shop') {
      setSearchQuery('');
    }
    if (params?.policy) {
      setPolicySection(params.policy);
    }
    if (params?.productId) {
      const found = products.find((p) => p.id === params.productId);
      if (found) setSelectedProduct(found);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProductPage = (product: Product) => {
    setSelectedProduct(product);
    setRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F2] text-[#18181B]">
      <Header
        currentRoute={route}
        onNavigate={(r, params) => navigateTo(r, params)}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            onNavigate={(r, params) => navigateTo(r, params)}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
            onOpenStylist={() => setStylistOpen(true)}
          />
        )}

        {route === 'shop' && (
          <CatalogPage
            initialCategory={categoryFilter}
            initialSubCategory={subCategoryFilter}
            initialSearchQuery={searchQuery}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
          />
        )}

        {route === 'product' && selectedProduct && (
          <ProductDetailPage
            product={selectedProduct}
            onBack={() => navigateTo('shop', { category: selectedProduct.category })}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
            onTryOnSheru={(p) => {
              setTryOnProduct(p);
              navigateTo('style-sheru');
            }}
          />
        )}

        {route === 'style-sheru' && <StyleSheruPage preselectedProduct={tryOnProduct} />}

        {route === 'wishlist' && (
          <WishlistPage
            onSelectProduct={openProductPage}
            onExplore={() => navigateTo('shop')}
          />
        )}

        {route === 'account' && <AccountPage onNavigate={(r) => navigateTo(r)} />}

        {route === 'checkout' && <CheckoutPage onNavigate={(r) => navigateTo(r)} />}

        {route === 'orders' && <OrdersPage onExplore={() => navigateTo('shop')} />}

        {route === 'admin' && <AdminDashboardPage />}

        {route === 'contact' && <ContactPage />}

        {route === 'policies' && <PoliciesPage initialSection={policySection} />}
      </main>

      <Footer onNavigate={(r, params) => navigateTo(r, params)} />

      {/* Overlays & Drawers */}
      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onExecuteTextSearch={(q) => navigateTo('shop', { searchQuery: q })}
        onSelectProduct={openProductPage}
      />

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        onViewFullDetails={openProductPage}
      />

      <CartDrawer
        onCheckout={() => navigateTo('checkout')}
        onExplore={() => navigateTo('shop')}
      />

      <SheruStylistChat
        open={stylistOpen}
        onSetOpen={setStylistOpen}
        onSelectProduct={openProductPage}
      />

      {/* Back to Top Button */}
      {showBackToTop && !stylistOpen && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          className="fixed bottom-24 right-5 z-30 w-10 h-10 bg-[#F8F6F2] border border-[#DED7CA] shadow-md flex items-center justify-center text-[#18181B] hover:border-[#18181B] transition-colors"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 border shadow-lg text-xs flex items-center justify-between gap-3 ${
              t.tone === 'error'
                ? 'bg-red-950 text-white border-red-800'
                : t.tone === 'success'
                ? 'bg-[#18181B] text-white border-[#A68446]'
                : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA]'
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ShopProvider>
        <StorefrontShell />
      </ShopProvider>
    </ErrorBoundary>
  );
}
