import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { ShopProvider, useShop } from './context/ShopContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppRoute, Header } from './components/Header';
import { BackButton } from './components/BackButton';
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
import {
  buildUrlFromNavSnapshot,
  CatalogFilterState,
  CheckoutDraftState,
  createNavId,
  DEFAULT_CATALOG_FILTERS,
  DEFAULT_CHECKOUT_DRAFT,
  getFallbackBackSnapshot,
  isNavSnapshot,
  NavSnapshot,
  parseUrlToNavSnapshot,
} from './lib/navigation';

function getInitialNavSnapshot(): NavSnapshot {
  if (typeof window === 'undefined') {
    return {
      navId: 'nav_init',
      route: 'home',
      catalog: DEFAULT_CATALOG_FILTERS,
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
      scrollY: 0,
    };
  }
  if (isNavSnapshot(window.history.state)) {
    return {
      ...DEFAULT_CATALOG_FILTERS_MERGED(window.history.state),
    };
  }
  return parseUrlToNavSnapshot(window.location.search);
}

function DEFAULT_CATALOG_FILTERS_MERGED(snap: NavSnapshot): NavSnapshot {
  return {
    ...snap,
    catalog: { ...DEFAULT_CATALOG_FILTERS, ...(snap.catalog || {}) },
    policySection: snap.policySection || 'faq',
    checkoutStep: snap.checkoutStep || 1,
    orderId: snap.orderId ?? null,
    accountSubMode: snap.accountSubMode || 'login',
    scrollY: typeof snap.scrollY === 'number' ? snap.scrollY : 0,
  };
}

const StorefrontShell: React.FC = () => {
  const { user, products, toasts, dismissToast } = useShop();

  const initialNav = useMemo(() => getInitialNavSnapshot(), []);
  const [nav, setNav] = useState<NavSnapshot>(initialNav);
  const navRef = useRef<NavSnapshot>(initialNav);
  navRef.current = nav;

  const historyStackRef = useRef<NavSnapshot[]>([initialNav]);
  const historyIndexRef = useRef<number>(0);

  const [searchTriggerToken, setSearchTriggerToken] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [tryOnProduct, setTryOnProduct] = useState<Product | null>(null);
  const [tryOnOutfit, setTryOnOutfit] = useState<Product[] | null>(null);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraftState>(DEFAULT_CHECKOUT_DRAFT);

  const [searchOpen, setSearchOpen] = useState(false);
  const [stylistOpen, setStylistOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const resolvedProduct = useMemo(() => {
    if (nav.route !== 'product') return null;
    if (nav.productId) {
      const fromCatalog = products.find((p) => p.id === nav.productId);
      if (fromCatalog) return fromCatalog;
    }
    return selectedProduct;
  }, [nav.route, nav.productId, products, selectedProduct]);

  const productsRef = useRef(products);
  productsRef.current = products;

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Stamp initial history entry once and subscribe to browser Back / Forward (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.history.replaceState(initialNav, '', buildUrlFromNavSnapshot(initialNav));

    const onPopState = (event: PopStateEvent) => {
      const rawTarget = isNavSnapshot(event.state)
        ? DEFAULT_CATALOG_FILTERS_MERGED(event.state)
        : parseUrlToNavSnapshot(window.location.search);

      const existingIdx = historyStackRef.current.findIndex(
        (entry) => entry.navId === rawTarget.navId
      );
      if (existingIdx >= 0) {
        historyIndexRef.current = existingIdx;
      } else {
        historyStackRef.current = [rawTarget];
        historyIndexRef.current = 0;
      }

      if (rawTarget.productId) {
        const found = productsRef.current.find((p) => p.id === rawTarget.productId);
        if (found) setSelectedProduct(found);
      }

      setNav(rawTarget);

      const targetScroll = rawTarget.scrollY || 0;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetScroll, behavior: 'auto' });
        });
      });
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [initialNav]);

  const commitNav = useCallback(
    (
      nextPartial: Omit<NavSnapshot, 'navId' | 'scrollY'>,
      mode: 'push' | 'replace' = 'push',
      scrollBehavior: 'top' | 'preserve' = 'top'
    ) => {
      const current = navRef.current;

      if (mode === 'push' && typeof window !== 'undefined') {
        const currentScroll = window.scrollY;
        const stampedCurrent: NavSnapshot = { ...current, scrollY: currentScroll };
        historyStackRef.current[historyIndexRef.current] = stampedCurrent;
        window.history.replaceState(stampedCurrent, '', window.location.href);
      }

      const nextSnap: NavSnapshot = {
        ...nextPartial,
        navId: mode === 'push' ? createNavId() : current.navId,
        scrollY: scrollBehavior === 'top' ? 0 : current.scrollY,
      };

      if (mode === 'push') {
        const nextStack = [
          ...historyStackRef.current.slice(0, historyIndexRef.current + 1),
          nextSnap,
        ];
        historyStackRef.current = nextStack;
        historyIndexRef.current = nextStack.length - 1;
        if (typeof window !== 'undefined') {
          window.history.pushState(nextSnap, '', buildUrlFromNavSnapshot(nextSnap));
        }
      } else {
        historyStackRef.current[historyIndexRef.current] = nextSnap;
        if (typeof window !== 'undefined') {
          window.history.replaceState(nextSnap, '', buildUrlFromNavSnapshot(nextSnap));
        }
      }

      setNav(nextSnap);
      if (scrollBehavior === 'top' && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && historyIndexRef.current > 0) {
      window.history.back();
      return;
    }

    const fallback = getFallbackBackSnapshot(navRef.current, {
      productCategory: resolvedProduct?.category,
      hasUser: Boolean(user),
    });
    commitNav(fallback, 'replace', 'top');
  }, [commitNav, resolvedProduct?.category, user]);

  const navigateTo = useCallback(
    (
      nextRoute: AppRoute,
      params?: {
        category?: string;
        subCategory?: string;
        productId?: string;
        searchQuery?: string;
        policy?: PolicySection;
      }
    ) => {
      let nextCatalog: CatalogFilterState = { ...navRef.current.catalog };

      if (nextRoute === 'shop') {
        if (params?.searchQuery !== undefined) {
          nextCatalog = {
            ...DEFAULT_CATALOG_FILTERS,
            searchTerm: params.searchQuery,
          };
          setSearchTriggerToken((t) => t + 1);
        } else if (params?.category !== undefined) {
          nextCatalog = {
            ...DEFAULT_CATALOG_FILTERS,
            category: params.category,
            subCategory: params.subCategory || 'All',
          };
        } else {
          nextCatalog = { ...DEFAULT_CATALOG_FILTERS };
        }
      }

      let nextProductId = navRef.current.productId;
      if (params?.productId) {
        const found = products.find((p) => p.id === params.productId);
        if (found) setSelectedProduct(found);
        nextProductId = params.productId;
      } else if (nextRoute !== 'product') {
        nextProductId = undefined;
      }

      const nextSnap: Omit<NavSnapshot, 'navId' | 'scrollY'> = {
        route: nextRoute,
        catalog: nextCatalog,
        productId: nextProductId,
        policySection: params?.policy || (nextRoute === 'policies' ? navRef.current.policySection : 'faq'),
        checkoutStep: 1,
        orderId: null,
        accountSubMode: 'login',
      };

      commitNav(nextSnap, 'push', 'top');
    },
    [commitNav, products]
  );

  const openProductPage = useCallback(
    (product: Product) => {
      setSelectedProduct(product);
      commitNav(
        {
          route: 'product',
          catalog: navRef.current.catalog,
          productId: product.id,
          policySection: navRef.current.policySection,
          checkoutStep: 1,
          orderId: null,
          accountSubMode: 'login',
        },
        'push',
        'top'
      );
    },
    [commitNav]
  );

  const handleCatalogFilterChange = useCallback(
    (nextCatalog: CatalogFilterState, historyMode: 'push' | 'replace' = 'replace') => {
      commitNav(
        {
          ...navRef.current,
          route: 'shop',
          catalog: nextCatalog,
        },
        historyMode,
        historyMode === 'push' ? 'top' : 'preserve'
      );
    },
    [commitNav]
  );

  const handleCheckoutStepChange = useCallback(
    (nextStep: 1 | 2 | 3) => {
      if (nextStep === navRef.current.checkoutStep) return;
      commitNav(
        {
          ...navRef.current,
          route: 'checkout',
          checkoutStep: nextStep,
        },
        'push',
        'top'
      );
    },
    [commitNav]
  );

  const handleCheckoutBack = useCallback(() => {
    const current = navRef.current;
    if (current.checkoutStep > 1) {
      const prevEntry =
        historyIndexRef.current > 0
          ? historyStackRef.current[historyIndexRef.current - 1]
          : null;
      if (
        prevEntry &&
        prevEntry.route === 'checkout' &&
        prevEntry.checkoutStep === current.checkoutStep - 1
      ) {
        window.history.back();
        return;
      }
      commitNav(
        {
          ...current,
          route: 'checkout',
          checkoutStep: current.checkoutStep === 3 ? 2 : 1,
        },
        'replace',
        'top'
      );
      return;
    }
    goBack();
  }, [commitNav, goBack]);

  const handleSelectOrderId = useCallback(
    (orderId: string | null) => {
      const current = navRef.current;
      if (orderId === current.orderId) return;
      if (orderId === null) {
        const prevEntry =
          historyIndexRef.current > 0
            ? historyStackRef.current[historyIndexRef.current - 1]
            : null;
        if (prevEntry && prevEntry.route === 'orders' && !prevEntry.orderId) {
          window.history.back();
          return;
        }
        commitNav({ ...current, route: 'orders', orderId: null }, 'replace', 'preserve');
        return;
      }
      commitNav({ ...current, route: 'orders', orderId }, 'push', 'top');
    },
    [commitNav]
  );

  const handlePolicySectionChange = useCallback(
    (section: PolicySection) => {
      if (section === navRef.current.policySection) return;
      commitNav(
        { ...navRef.current, route: 'policies', policySection: section },
        'push',
        'top'
      );
    },
    [commitNav]
  );

  const handleAccountSubModeChange = useCallback(
    (mode: 'login' | 'register' | 'reset') => {
      if (mode === navRef.current.accountSubMode) return;
      commitNav(
        { ...navRef.current, route: 'account', accountSubMode: mode },
        mode === 'login' ? 'replace' : 'push',
        'top'
      );
    },
    [commitNav]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F2] text-[#18181B]">
      <Header
        currentRoute={nav.route}
        onNavigate={(r, params) => navigateTo(r, params)}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1">
        {nav.route === 'home' && (
          <HomePage
            onNavigate={(r, params) => navigateTo(r, params)}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
            onOpenStylist={() => setStylistOpen(true)}
          />
        )}

        {nav.route === 'shop' && (
          <CatalogPage
            filterState={nav.catalog}
            searchTriggerToken={searchTriggerToken}
            onFilterChange={handleCatalogFilterChange}
            onBack={goBack}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
          />
        )}

        {nav.route === 'product' && resolvedProduct && (
          <ProductDetailPage
            product={resolvedProduct}
            onBack={goBack}
            onSelectProduct={openProductPage}
            onQuickView={(p) => setQuickViewProduct(p)}
            onTryOnSheru={(p) => {
              setTryOnOutfit(null);
              setTryOnProduct(p);
              navigateTo('style-sheru');
            }}
          />
        )}

        {nav.route === 'product' && !resolvedProduct && (
          <div className="max-w-xl mx-auto px-4 py-14">
            <BackButton onClick={goBack} className="mb-6" />
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-8 text-center">
              <h1 className="font-serif text-2xl text-[#18181B]">Piece Not Found</h1>
              <p className="text-sm text-[#6B655D] mt-2 mb-6">
                That garment may have moved or is no longer available in the active catalogue.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('shop')}
                className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
              >
                Browse Menswear
              </button>
            </div>
          </div>
        )}

        {nav.route === 'style-sheru' && (
          <StyleSheruPage
            preselectedProduct={tryOnProduct}
            preselectedOutfit={tryOnOutfit}
            onBack={goBack}
          />
        )}

        {nav.route === 'wishlist' && (
          <WishlistPage
            onBack={goBack}
            onSelectProduct={openProductPage}
            onExplore={() => navigateTo('shop')}
          />
        )}

        {nav.route === 'account' && (
          <AccountPage
            onNavigate={(r) => navigateTo(r)}
            onBack={goBack}
            authSubMode={nav.accountSubMode}
            onAuthSubModeChange={handleAccountSubModeChange}
          />
        )}

        {nav.route === 'checkout' && (
          <CheckoutPage
            onNavigate={(r) => navigateTo(r)}
            onBack={handleCheckoutBack}
            step={nav.checkoutStep}
            onStepChange={handleCheckoutStepChange}
            draft={checkoutDraft}
            onDraftChange={setCheckoutDraft}
          />
        )}

        {nav.route === 'orders' && (
          <OrdersPage
            onExplore={() => navigateTo('shop')}
            onBack={goBack}
            selectedOrderId={nav.orderId}
            onSelectOrderId={handleSelectOrderId}
          />
        )}

        {nav.route === 'admin' && <AdminDashboardPage onBack={goBack} />}

        {nav.route === 'contact' && <ContactPage onBack={goBack} />}

        {nav.route === 'policies' && (
          <PoliciesPage
            initialSection={nav.policySection}
            onSectionChange={handlePolicySectionChange}
            onBack={goBack}
          />
        )}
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
        activeProduct={nav.route === 'product' ? resolvedProduct : null}
        onTryOnSheru={(p) => {
          setTryOnOutfit(null);
          setTryOnProduct(p);
          navigateTo('style-sheru');
        }}
        onBuildOutfit={(items) => {
          setTryOnProduct(null);
          setTryOnOutfit(items);
          navigateTo('style-sheru');
        }}
        onBrowseCatalog={(cat) => navigateTo('shop', { category: cat || 'All' })}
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
