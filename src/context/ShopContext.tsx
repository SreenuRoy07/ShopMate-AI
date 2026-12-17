import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEMO_BANNERS,
  DEMO_COUPONS,
  DEMO_PRODUCTS,
} from '../data/demoCatalog';
import {
  Address,
  Banner,
  CartItem,
  Coupon,
  Order,
  Product,
  PublicConfig,
} from '../types/shop';

const GUEST_CART_KEY = 'shopmate_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'shopmate_guest_wishlist_v1';
const RECENT_VIEWED_KEY = 'shopmate_recent_viewed_v1';
const RECENT_SEARCH_KEY = 'shopmate_recent_searches_v1';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

interface ShopContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profilePhone: string;
  updateCustomerProfile: (name: string, phone: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;

  products: Product[];
  productsLoading: boolean;
  usingDemoFallback: boolean;
  refreshProducts: () => Promise<void>;
  seedDemoCatalogToFirestore: () => Promise<void>;
  purgeDemoCatalogFromFirestore: () => Promise<void>;

  banners: Banner[];
  coupons: Coupon[];

  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartOriginalTotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (product: Product, size?: string, color?: string, quantity?: number) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;

  wishlistIds: string[];
  toggleWishlist: (product: Product) => Promise<void>;

  addresses: Address[];
  refreshAddresses: () => Promise<void>;
  saveAddress: (address: Omit<Address, 'id' | 'userId'> & { id?: string }) => Promise<void>;
  deleteAddress: (addressId: string) => Promise<void>;

  orders: Order[];
  refreshOrders: () => Promise<void>;

  recentlyViewedIds: string[];
  trackProductView: (productId: string) => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;

  publicConfig: PublicConfig;
  toasts: ToastMessage[];
  showToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
  dismissToast: (id: string) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

function makeCartItemId(productId: string, size: string, color: string): string {
  return `${productId}_${size}_${color}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profilePhone, setProfilePhone] = useState('');

  const [products, setProducts] = useState<Product[]>(DEMO_PRODUCTS);
  const [productsLoading, setProductsLoading] = useState(true);
  const [usingDemoFallback, setUsingDemoFallback] = useState(true);

  const [banners, setBanners] = useState<Banner[]>(DEMO_BANNERS);
  const [coupons] = useState<Coupon[]>(DEMO_COUPONS);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_WISHLIST_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_VIEWED_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCH_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [publicConfig, setPublicConfig] = useState<PublicConfig>({
    businessEmail: 'concierge@shopmate-ai.example',
    businessPhone: '+91 22 4000 0000',
    businessAddress: 'Atelier 14, Colaba Causeway, Mumbai 400001',
    razorpayConfigured: false,
    courierConfigured: false,
    geminiConfigured: true,
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (message: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch public server config
  useEffect(() => {
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setPublicConfig(data as PublicConfig);
      })
      .catch(() => {
        // Ignore network errors during initial boot
      });
  }, []);

  // Load products & banners from Firestore (falling back cleanly to demo catalog if unseeded)
  const refreshProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const q = query(
        collection(db, 'products'),
        where('available', '==', true),
        limit(100)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const list = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
        setProducts(list);
        setUsingDemoFallback(false);
      } else {
        setProducts(DEMO_PRODUCTS);
        setUsingDemoFallback(true);
      }

      const bq = query(collection(db, 'banners'), where('active', '==', true), limit(10));
      const bSnap = await getDocs(bq);
      if (!bSnap.empty) {
        setBanners(bSnap.docs.map((d) => d.data() as Banner));
      }
    } catch {
      // If rules or network prevent read before setup, retain curated demonstration catalogue
      setProducts(DEMO_PRODUCTS);
      setUsingDemoFallback(true);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProducts();
  }, [refreshProducts]);

  // Sync user profile, admin status, cart, wishlist, addresses, and orders on auth changes
  const syncUserAccount = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    let adminFlag =
      Boolean(firebaseUser.emailVerified) && firebaseUser.email === 'sreenuroy6@gmail.com';
    try {
      const adminSnap = await getDoc(doc(db, 'adminRoles', uid));
      if (adminSnap.exists() && firebaseUser.emailVerified) {
        adminFlag = true;
      }
    } catch {
      // Not an admin
    }
    setIsAdmin(adminFlag);

    if (!firebaseUser.emailVerified) {
      return;
    }

    // Ensure user public & isolated private PII documents exist
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Gentleman',
          accountStatus: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const privRef = doc(db, 'users', uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          uid,
          email: firebaseUser.email || '',
          phone: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const privData = privSnap.data() as { phone?: string };
        setProfilePhone(privData.phone || '');
      }
    } catch (err) {
      console.warn('Profile sync note:', err);
    }

    // Merge guest cart into Firestore cart if products exist in Firestore
    try {
      const cartHeaderRef = doc(db, 'carts', uid);
      const cartHeaderSnap = await getDoc(cartHeaderRef);
      if (!cartHeaderSnap.exists()) {
        await setDoc(cartHeaderRef, { userId: uid, updatedAt: serverTimestamp() });
      }

      const guestRaw = localStorage.getItem(GUEST_CART_KEY);
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw) as CartItem[];
        for (const item of guestItems) {
          const itemId = makeCartItemId(item.productId, item.size, item.color);
          const prodExists = await getDoc(doc(db, 'products', item.productId));
          if (prodExists.exists()) {
            await setDoc(
              doc(db, 'carts', uid, 'items', itemId),
              {
                id: itemId,
                userId: uid,
                productId: item.productId,
                name: item.name,
                brand: item.brand,
                price: item.price,
                originalPrice: item.originalPrice || item.price,
                size: item.size,
                color: item.color,
                quantity: Math.min(20, item.quantity),
                sheruImageUrl: item.sheruImageUrl,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        }
      }

      const itemsSnap = await getDocs(
        query(collection(db, 'carts', uid, 'items'), where('userId', '==', uid), limit(50))
      );
      if (!itemsSnap.empty) {
        const merged = itemsSnap.docs.map((d) => d.data() as CartItem);
        setCart(merged);
        localStorage.removeItem(GUEST_CART_KEY);
      }
    } catch {
      // Retain local cart cleanly if Firestore products aren't seeded yet
    }

    // Sync wishlist
    try {
      const wlHeaderRef = doc(db, 'wishlists', uid);
      const wlHeaderSnap = await getDoc(wlHeaderRef);
      if (!wlHeaderSnap.exists()) {
        await setDoc(wlHeaderRef, { userId: uid, updatedAt: serverTimestamp() });
      }
      const wlSnap = await getDocs(
        query(collection(db, 'wishlists', uid, 'items'), where('userId', '==', uid), limit(50))
      );
      if (!wlSnap.empty) {
        const ids = wlSnap.docs.map((d) => d.id);
        setWishlistIds((prev) => Array.from(new Set([...prev, ...ids])));
      }
    } catch {
      // Keep local wishlist
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setAddresses([]);
      return;
    }
    try {
      const snap = await getDocs(
        query(collection(db, 'users', user.uid, 'addresses'), limit(20))
      );
      setAddresses(snap.docs.map((d) => d.data() as Address));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/addresses`);
    }
  }, [user]);

  const refreshOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'orders'),
        where('userId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const loaded = snap.docs
        .map((d) => d.data() as Order)
        .sort((a, b) => {
          const at = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bt - at;
        });
      setOrders(loaded);
    } catch (err) {
      console.warn('Order fetch error:', err);
    }
  }, [user]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await syncUserAccount(nextUser);
      } else {
        setIsAdmin(false);
        setProfilePhone('');
        setAddresses([]);
        setOrders([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncUserAccount]);

  useEffect(() => {
    if (authReady && user) {
      void refreshAddresses();
      void refreshOrders();
    }
  }, [authReady, user, refreshAddresses, refreshOrders]);

  // Auth Actions
  const loginWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
    showToast('Welcome back to ShopMate AI.', 'success');
  }, [showToast]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      await signInWithEmailAndPassword(auth, email, password);
      showToast('Signed in successfully.', 'success');
    },
    [showToast]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
      showToast('Account created. Verification email sent — please verify to unlock checkout.', 'success');
    },
    [showToast]
  );

  const resetPassword = useCallback(
    async (email: string) => {
      await sendPasswordResetEmail(auth, email);
      showToast('Password reset link dispatched to your email.', 'success');
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification link sent to your inbox.', 'success');
  }, [showToast]);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setUser({ ...refreshed } as User);
    await syncUserAccount(refreshed);
  }, [syncUserAccount]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    showToast('Signed out of ShopMate AI.', 'neutral');
  }, [showToast]);

  const updateCustomerProfile = useCallback(
    async (name: string, phone: string) => {
      if (!user || !user.emailVerified) {
        throw new Error('Please verify your account before updating profile details.');
      }
      await updateProfile(user, { displayName: name.trim() });
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: name.trim(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: user.email || '',
          phone: phone.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setProfilePhone(phone.trim());
      showToast('Profile saved.', 'success');
    },
    [user, showToast]
  );

  // Admin Demo Catalogue Seeding & Purge
  const seedDemoCatalogToFirestore = useCallback(async () => {
    if (!isAdmin) {
      throw new Error('Administrator sign-in required.');
    }
    const batch = writeBatch(db);
    for (const p of DEMO_PRODUCTS) {
      batch.set(doc(db, 'products', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventory', p.id), {
        productId: p.id,
        sku: `SM-${p.id.replace('prod_', '').toUpperCase().slice(0, 12)}`,
        stock: p.stock,
        lowStockThreshold: 10,
        updatedAt: serverTimestamp(),
      });
    }
    for (const banner of DEMO_BANNERS) {
      batch.set(doc(db, 'banners', banner.id), banner);
    }
    for (const coupon of DEMO_COUPONS) {
      batch.set(doc(db, 'coupons', coupon.code), coupon);
    }
    await batch.commit();
    await refreshProducts();
    showToast('32 demonstration menswear products seeded to Cloud Firestore.', 'success');
  }, [isAdmin, refreshProducts, showToast]);

  const purgeDemoCatalogFromFirestore = useCallback(async () => {
    if (!isAdmin) throw new Error('Administrator sign-in required.');
    const snap = await getDocs(query(collection(db, 'products'), where('isDemo', '==', true), limit(100)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();
    await refreshProducts();
    showToast(`Removed ${snap.size} demonstration records from Firestore.`, 'neutral');
  }, [isAdmin, refreshProducts, showToast]);

  // Cart Operations
  const persistGuestCart = useCallback((next: CartItem[]) => {
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const addToCart = useCallback(
    async (product: Product, sizeArg?: string, colorArg?: string, quantity = 1) => {
      const size = sizeArg || product.sizes[0] || 'M';
      const color = colorArg || product.colors[0] || 'Black';
      const itemId = makeCartItemId(product.id, size, color);

      setCart((prev) => {
        const existing = prev.find((i) => i.id === itemId);
        const next = existing
          ? prev.map((i) =>
              i.id === itemId
                ? { ...i, quantity: Math.min(20, i.quantity + quantity) }
                : i
            )
          : [
              ...prev,
              {
                id: itemId,
                productId: product.id,
                name: product.name,
                brand: product.brand,
                price: product.price,
                originalPrice: product.originalPrice,
                size,
                color,
                quantity,
                sheruImageUrl: product.sheruImageUrl,
                sheruPose: product.sheruPose,
                accentColor: product.accentColor,
                subCategory: product.subCategory,
              },
            ];
        if (!user) persistGuestCart(next);
        return next;
      });

      if (user && user.emailVerified) {
        try {
          const prodSnap = await getDoc(doc(db, 'products', product.id));
          if (prodSnap.exists()) {
            const existingSnap = await getDoc(doc(db, 'carts', user.uid, 'items', itemId));
            const nextQty = existingSnap.exists()
              ? Math.min(20, ((existingSnap.data() as CartItem).quantity || 0) + quantity)
              : quantity;
            await setDoc(doc(db, 'carts', user.uid, 'items', itemId), {
              id: itemId,
              userId: user.uid,
              productId: product.id,
              name: product.name,
              brand: product.brand,
              price: product.price,
              originalPrice: product.originalPrice,
              size,
              color,
              quantity: nextQty,
              sheruImageUrl: product.sheruImageUrl,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Cart Firestore sync skipped:', err);
        }
      }

      setCartDrawerOpen(true);
      showToast(`Added ${product.name} (${size}) to bag.`, 'success');
    },
    [user, persistGuestCart, showToast]
  );

  const updateCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => {
          const next = prev.filter((i) => i.id !== itemId);
          if (!user) persistGuestCart(next);
          return next;
        });
        if (user && user.emailVerified) {
          try {
            await deleteDoc(doc(db, 'carts', user.uid, 'items', itemId));
          } catch {
            // Ignore if item only existed locally
          }
        }
        return;
      }

      const clamped = Math.min(20, quantity);
      setCart((prev) => {
        const next = prev.map((i) => (i.id === itemId ? { ...i, quantity: clamped } : i));
        if (!user) persistGuestCart(next);
        return next;
      });
      if (user && user.emailVerified) {
        try {
          await updateDoc(doc(db, 'carts', user.uid, 'items', itemId), {
            quantity: clamped,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore if product isn't seeded in Firestore yet
        }
      }
    },
    [user, persistGuestCart]
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      await updateCartQuantity(itemId, 0);
      showToast('Removed item from bag.', 'neutral');
    },
    [updateCartQuantity, showToast]
  );

  const clearCart = useCallback(async () => {
    const current = [...cart];
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    if (user && user.emailVerified) {
      for (const item of current) {
        try {
          await deleteDoc(doc(db, 'carts', user.uid, 'items', item.id));
        } catch {
          // Ignore missing docs
        }
      }
    }
  }, [cart, user]);

  // Wishlist Operations
  const toggleWishlist = useCallback(
    async (product: Product) => {
      const exists = wishlistIds.includes(product.id);
      const next = exists
        ? wishlistIds.filter((id) => id !== product.id)
        : [...wishlistIds, product.id];
      setWishlistIds(next);
      try {
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }

      if (user && user.emailVerified) {
        try {
          const ref = doc(db, 'wishlists', user.uid, 'items', product.id);
          if (exists) {
            await deleteDoc(ref);
          } else {
            const prodSnap = await getDoc(doc(db, 'products', product.id));
            if (prodSnap.exists()) {
              await setDoc(ref, {
                productId: product.id,
                userId: user.uid,
                addedAt: serverTimestamp(),
              });
            }
          }
        } catch {
          // Ignore if demo product not seeded
        }
      }

      showToast(
        exists ? `Removed ${product.name} from wishlist.` : `Saved ${product.name} to wishlist.`,
        exists ? 'neutral' : 'success'
      );
    },
    [wishlistIds, user, showToast]
  );

  // Addresses
  const saveAddress = useCallback(
    async (address: Omit<Address, 'id' | 'userId'> & { id?: string }) => {
      if (!user || !user.emailVerified) {
        throw new Error('Please sign in with a verified account to save addresses.');
      }
      const id = address.id || `addr_${Date.now()}`;
      const ref = doc(db, 'users', user.uid, 'addresses', id);
      const payload = {
        id,
        userId: user.uid,
        label: address.label.trim(),
        fullName: address.fullName.trim(),
        phone: address.phone.trim(),
        line1: address.line1.trim(),
        line2: address.line2?.trim() || '',
        city: address.city.trim(),
        state: address.state.trim(),
        postalCode: address.postalCode.trim(),
        country: address.country.trim() || 'India',
        isDefault: Boolean(address.isDefault),
        updatedAt: serverTimestamp(),
      };
      if (address.id) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      await refreshAddresses();
      showToast('Delivery address saved.', 'success');
    },
    [user, refreshAddresses, showToast]
  );

  const deleteAddress = useCallback(
    async (addressId: string) => {
      if (!user || !user.emailVerified) return;
      await deleteDoc(doc(db, 'users', user.uid, 'addresses', addressId));
      await refreshAddresses();
      showToast('Address removed.', 'neutral');
    },
    [user, refreshAddresses, showToast]
  );

  // Recently viewed & searched
  const trackProductView = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const addRecentSearch = useCallback((q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const cartOriginalTotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + (item.originalPrice || item.price) * item.quantity,
        0
      ),
    [cart]
  );

  const value: ShopContextValue = {
    user,
    authReady,
    isAdmin,
    profilePhone,
    updateCustomerProfile,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    products,
    productsLoading,
    usingDemoFallback,
    refreshProducts,
    seedDemoCatalogToFirestore,
    purgeDemoCatalogFromFirestore,
    banners,
    coupons,
    cart,
    cartCount,
    cartSubtotal,
    cartOriginalTotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    wishlistIds,
    toggleWishlist,
    addresses,
    refreshAddresses,
    saveAddress,
    deleteAddress,
    orders,
    refreshOrders,
    recentlyViewedIds,
    trackProductView,
    recentSearches,
    addRecentSearch,
    publicConfig,
    toasts,
    showToast,
    dismissToast,
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
};

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used within ShopProvider');
  return ctx;
}
