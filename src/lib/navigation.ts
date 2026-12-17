import { AppRoute } from '../components/Header';
import { PolicySection } from '../pages/PoliciesPage';
import { PaymentMethod } from '../types/shop';

export type CatalogSortOption =
  | 'recommended'
  | 'price_asc'
  | 'price_desc'
  | 'newest'
  | 'rating'
  | 'best_selling';

export interface CatalogFilterState {
  category: string;
  subCategory: string;
  searchTerm: string;
  brand: string;
  size: string;
  color: string;
  maxPrice: number;
  minDiscount: number;
  minRating: number;
  inStockOnly: boolean;
  sortBy: CatalogSortOption;
  page: number;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilterState = {
  category: 'All',
  subCategory: 'All',
  searchTerm: '',
  brand: 'All',
  size: 'All',
  color: 'All',
  maxPrice: 25000,
  minDiscount: 0,
  minRating: 0,
  inStockOnly: false,
  sortBy: 'recommended',
  page: 1,
};

export interface CheckoutDraftState {
  selectedAddressId: string;
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  stateName: string;
  postalCode: string;
  deliveryOption: 'Standard' | 'Express' | 'Atelier Concierge';
  couponInput: string;
  appliedCouponCode: string;
  paymentMethod: PaymentMethod;
}

export const DEFAULT_CHECKOUT_DRAFT: CheckoutDraftState = {
  selectedAddressId: 'new',
  fullName: '',
  phone: '',
  line1: '',
  city: '',
  stateName: '',
  postalCode: '',
  deliveryOption: 'Standard',
  couponInput: '',
  appliedCouponCode: '',
  paymentMethod: 'COD',
};

export interface NavSnapshot {
  navId: string;
  route: AppRoute;
  catalog: CatalogFilterState;
  productId?: string;
  policySection: PolicySection;
  checkoutStep: 1 | 2 | 3;
  orderId: string | null;
  accountSubMode: 'login' | 'register' | 'reset';
  scrollY: number;
}

const VALID_ROUTES = new Set<AppRoute>([
  'home',
  'shop',
  'product',
  'style-sheru',
  'wishlist',
  'account',
  'checkout',
  'orders',
  'admin',
  'contact',
  'policies',
]);

const VALID_POLICIES = new Set<PolicySection>([
  'faq',
  'shipping',
  'returns',
  'refunds',
  'privacy',
  'terms',
]);

const VALID_SORTS = new Set<CatalogSortOption>([
  'recommended',
  'price_asc',
  'price_desc',
  'newest',
  'rating',
  'best_selling',
]);

export function createNavId(): string {
  return `nav_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isNavSnapshot(value: unknown): value is NavSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<NavSnapshot>;
  return (
    typeof obj.navId === 'string' &&
    typeof obj.route === 'string' &&
    VALID_ROUTES.has(obj.route as AppRoute)
  );
}

export function parseUrlToNavSnapshot(search: string): NavSnapshot {
  const params = new URLSearchParams(search);
  const rawRoute = params.get('view') as AppRoute | null;
  const route: AppRoute = rawRoute && VALID_ROUTES.has(rawRoute) ? rawRoute : 'home';

  const rawSort = params.get('sort') as CatalogSortOption | null;
  const rawPolicy = params.get('policy') as PolicySection | null;
  const rawStep = Number(params.get('step'));
  const checkoutStep: 1 | 2 | 3 = rawStep === 2 ? 2 : rawStep === 3 ? 3 : 1;

  const maxPriceNum = Number(params.get('maxPrice'));
  const minDiscountNum = Number(params.get('minDiscount'));
  const minRatingNum = Number(params.get('minRating'));
  const pageNum = Number(params.get('page'));

  return {
    navId: createNavId(),
    route,
    catalog: {
      category: params.get('category') || 'All',
      subCategory: params.get('subCategory') || 'All',
      searchTerm: params.get('q') || '',
      brand: params.get('brand') || 'All',
      size: params.get('size') || 'All',
      color: params.get('color') || 'All',
      maxPrice:
        Number.isFinite(maxPriceNum) && maxPriceNum >= 700 && maxPriceNum <= 25000
          ? maxPriceNum
          : 25000,
      minDiscount: Number.isFinite(minDiscountNum) && minDiscountNum > 0 ? minDiscountNum : 0,
      minRating: Number.isFinite(minRatingNum) && minRatingNum > 0 ? minRatingNum : 0,
      inStockOnly: params.get('inStock') === '1',
      sortBy: rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'recommended',
      page: Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1,
    },
    productId: params.get('productId') || undefined,
    policySection: rawPolicy && VALID_POLICIES.has(rawPolicy) ? rawPolicy : 'faq',
    checkoutStep,
    orderId: params.get('orderId') || null,
    accountSubMode: 'login',
    scrollY: 0,
  };
}

export function buildUrlFromNavSnapshot(snap: NavSnapshot): string {
  const params = new URLSearchParams();
  if (snap.route !== 'home') {
    params.set('view', snap.route);
  }

  if (snap.route === 'shop') {
    if (snap.catalog.category !== 'All') params.set('category', snap.catalog.category);
    if (snap.catalog.subCategory !== 'All') params.set('subCategory', snap.catalog.subCategory);
    if (snap.catalog.searchTerm.trim()) params.set('q', snap.catalog.searchTerm.trim());
    if (snap.catalog.brand !== 'All') params.set('brand', snap.catalog.brand);
    if (snap.catalog.size !== 'All') params.set('size', snap.catalog.size);
    if (snap.catalog.color !== 'All') params.set('color', snap.catalog.color);
    if (snap.catalog.maxPrice !== 25000) params.set('maxPrice', String(snap.catalog.maxPrice));
    if (snap.catalog.minDiscount > 0) params.set('minDiscount', String(snap.catalog.minDiscount));
    if (snap.catalog.minRating > 0) params.set('minRating', String(snap.catalog.minRating));
    if (snap.catalog.inStockOnly) params.set('inStock', '1');
    if (snap.catalog.sortBy !== 'recommended') params.set('sort', snap.catalog.sortBy);
    if (snap.catalog.page > 1) params.set('page', String(snap.catalog.page));
  } else if (snap.route === 'product' && snap.productId) {
    params.set('productId', snap.productId);
  } else if (snap.route === 'policies' && snap.policySection !== 'faq') {
    params.set('policy', snap.policySection);
  } else if (snap.route === 'checkout' && snap.checkoutStep !== 1) {
    params.set('step', String(snap.checkoutStep));
  } else if (snap.route === 'orders' && snap.orderId) {
    params.set('orderId', snap.orderId);
  }

  const query = params.toString();
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  return query ? `${pathname}?${query}` : pathname;
}

export function getFallbackBackSnapshot(
  current: NavSnapshot,
  options?: { productCategory?: string; hasUser?: boolean }
): Omit<NavSnapshot, 'navId' | 'scrollY'> {
  if (current.route === 'product') {
    return {
      route: 'shop',
      catalog: {
        ...DEFAULT_CATALOG_FILTERS,
        category: options?.productCategory || 'All',
      },
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
    };
  }

  if (current.route === 'shop') {
    if (current.catalog.subCategory !== 'All') {
      return {
        route: 'shop',
        catalog: {
          ...DEFAULT_CATALOG_FILTERS,
          category: current.catalog.category,
        },
        policySection: 'faq',
        checkoutStep: 1,
        orderId: null,
        accountSubMode: 'login',
      };
    }
    return {
      route: 'home',
      catalog: DEFAULT_CATALOG_FILTERS,
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
    };
  }

  if (current.route === 'checkout') {
    if (current.checkoutStep > 1) {
      return {
        route: 'checkout',
        catalog: current.catalog,
        policySection: 'faq',
        checkoutStep: current.checkoutStep === 3 ? 2 : 1,
        orderId: null,
        accountSubMode: 'login',
      };
    }
    return {
      route: 'shop',
      catalog: DEFAULT_CATALOG_FILTERS,
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
    };
  }

  if (current.route === 'orders') {
    if (current.orderId) {
      return {
        route: 'orders',
        catalog: current.catalog,
        policySection: 'faq',
        checkoutStep: 1,
        orderId: null,
        accountSubMode: 'login',
      };
    }
    return {
      route: options?.hasUser ? 'account' : 'home',
      catalog: DEFAULT_CATALOG_FILTERS,
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
    };
  }

  if (current.route === 'account' && current.accountSubMode !== 'login') {
    return {
      route: 'account',
      catalog: current.catalog,
      policySection: 'faq',
      checkoutStep: 1,
      orderId: null,
      accountSubMode: 'login',
    };
  }

  return {
    route: 'home',
    catalog: DEFAULT_CATALOG_FILTERS,
    policySection: 'faq',
    checkoutStep: 1,
    orderId: null,
    accountSubMode: 'login',
  };
}
