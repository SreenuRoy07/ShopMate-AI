import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Edit3,
  Package,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SHERU_ASSETS } from '../data/demoCatalog';
import { useShop } from '../context/ShopContext';
import { CategoryGroup, Order, OrderStatus, Product } from '../types/shop';
import { BackButton } from '../components/BackButton';

type AdminTab = 'overview' | 'products' | 'orders' | 'customers' | 'content';

interface CustomerSummary {
  uid: string;
  displayName: string;
  accountStatus: 'active' | 'suspended';
}

export const AdminDashboardPage: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const {
    user,
    isAdmin,
    products,
    usingDemoFallback,
    refreshProducts,
    seedDemoCatalogToFirestore,
    purgeDemoCatalogFromFirestore,
    banners,
    coupons,
    showToast,
  } = useShop();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [diagnostics, setDiagnostics] = useState<{
    geminiConfigured?: boolean;
    razorpayConfigured?: boolean;
    courierConfigured?: boolean;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Add/Edit Product State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('Sheru Atelier');
  const [prodCategory, setProdCategory] = useState<CategoryGroup>('Clothing');
  const [prodSubCat, setProdSubCat] = useState('Casual shirts');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState(2499);
  const [prodOrigPrice, setProdOrigPrice] = useState(3299);
  const [prodStock, setProdStock] = useState(20);
  const [prodSizes, setProdSizes] = useState('S, M, L, XL');
  const [prodColors, setProdColors] = useState('Black, Ivory');
  const [prodSheruImg, setProdSheruImg] = useState<string>(SHERU_ASSETS.lookOfDay);
  const [prodAvailable, setProdAvailable] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);

  // Banner Edit State
  const [heroTitle, setHeroTitle] = useState(banners[0]?.title || "THE ART OF MEN'S STYLE");
  const [heroSubtitle, setHeroSubtitle] = useState(
    banners[0]?.subtitle || 'Discover your style. Build your identity. Shop with Sheru.'
  );

  // Coupon Create State
  const [couponCode, setCouponCode] = useState('');
  const [couponValue, setCouponValue] = useState(15);
  const [couponMinOrder, setCouponMinOrder] = useState(1999);

  useEffect(() => {
    if (!isAdmin || !user) return;
    const loadAdminData = async () => {
      try {
        const token = await user.getIdToken();
        const diagRes = await fetch('/api/admin/diagnostics', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (diagRes.ok) {
          setDiagnostics((await diagRes.json()) as Record<string, boolean>);
        }
      } catch {
        // Ignore diagnostics failure
      }

      try {
        const ordSnap = await getDocs(query(collection(db, 'orders'), limit(100)));
        setAllOrders(ordSnap.docs.map((d) => d.data() as Order));
      } catch {
        setAllOrders([]);
      }

      try {
        const custSnap = await getDocs(query(collection(db, 'users'), limit(100)));
        setCustomers(custSnap.docs.map((d) => d.data() as CustomerSummary));
      } catch {
        setCustomers([]);
      }
    };
    void loadAdminData();
  }, [isAdmin, user]);

  const totalSales = useMemo(
    () =>
      allOrders
        .filter((o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Refunded')
        .reduce((s, o) => s + o.totalAmount, 0),
    [allOrders]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 10),
    [products]
  );

  if (!user || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-[#7D612C] mx-auto mb-3" />
        <h1 className="font-serif text-3xl text-[#18181B]">Protected Admin Console</h1>
        <p className="text-sm text-[#6B655D] mt-2">
          Administrator privileges are verified server-side and via Firestore security rules. Sign in with an authorized administrator account to access this console.
        </p>
      </div>
    );
  }

  const resetProductForm = () => {
    setEditingId(null);
    setProdName('');
    setProdBrand('Sheru Atelier');
    setProdCategory('Clothing');
    setProdSubCat('Casual shirts');
    setProdDesc('');
    setProdPrice(2499);
    setProdOrigPrice(3299);
    setProdStock(20);
    setProdSizes('S, M, L, XL');
    setProdColors('Black, Ivory');
    setProdSheruImg(SHERU_ASSETS.lookOfDay);
    setProdAvailable(true);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdBrand(p.brand);
    setProdCategory(p.category);
    setProdSubCat(p.subCategory);
    setProdDesc(p.description);
    setProdPrice(p.price);
    setProdOrigPrice(p.originalPrice);
    setProdStock(p.stock);
    setProdSizes(p.sizes.join(', '));
    setProdColors(p.colors.join(', '));
    setProdSheruImg(p.sheruImageUrl);
    setProdAvailable(p.available);
    setTab('products');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const id =
        editingId ||
        `prod_${prodName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 32)}_${Date.now().toString(36)}`;
      const sizes = prodSizes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const colors = prodColors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const orig = Math.max(prodPrice, prodOrigPrice);
      const discount = orig > prodPrice ? Math.round(((orig - prodPrice) / orig) * 100) : 0;

      const payload: Record<string, unknown> = {
        id,
        name: prodName.trim(),
        brand: prodBrand.trim(),
        category: prodCategory,
        subCategory: prodSubCat.trim(),
        description: prodDesc.trim(),
        price: Number(prodPrice),
        originalPrice: Number(orig),
        discountPercent: discount,
        sizes: sizes.length ? sizes : ['M'],
        colors: colors.length ? colors : ['Black'],
        stock: Number(prodStock),
        rating: 4.8,
        reviewCount: 0,
        imageUrl: prodSheruImg,
        sheruImageUrl: prodSheruImg,
        available: prodAvailable,
        isTrending: true,
        isNewArrival: true,
        isDemo: false,
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, 'products', id), payload);
      } else {
        await setDoc(doc(db, 'products', id), { ...payload, createdAt: serverTimestamp() });
      }
      await setDoc(doc(db, 'inventory', id), {
        productId: id,
        sku: `SM-${id.slice(5, 15).toUpperCase()}`,
        stock: Number(prodStock),
        lowStockThreshold: 10,
        updatedAt: serverTimestamp(),
      });
      await refreshProducts();
      resetProductForm();
      showToast('Product saved to Cloud Firestore.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product.', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      await refreshProducts();
      showToast('Product deleted from catalogue.', 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete product.', 'error');
    }
  };

  const handleUpdateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      const updates: Record<string, unknown> = {
        orderStatus: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'Refunded') {
        updates.refundStatus = 'Processed';
        updates.paymentStatus = 'Refunded';
      }
      await updateDoc(doc(db, 'orders', order.id), updates);
      setAllOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, orderStatus: nextStatus } : o))
      );
      showToast(`Order ${order.id} updated to ${nextStatus}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order update failed.', 'error');
    }
  };

  const handleToggleCustomerStatus = async (cust: CustomerSummary) => {
    const next = cust.accountStatus === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users', cust.uid), {
        accountStatus: next,
        updatedAt: serverTimestamp(),
      });
      setCustomers((prev) =>
        prev.map((c) => (c.uid === cust.uid ? { ...c, accountStatus: next } : c))
      );
      showToast(`Customer account marked ${next}.`, 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update customer.', 'error');
    }
  };

  const handleSaveHeroBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'banners', 'banner_hero_main'), {
        id: 'banner_hero_main',
        title: heroTitle.trim(),
        subtitle: heroSubtitle.trim(),
        section: 'hero',
        ctaLabel: 'EXPLORE COLLECTION',
        targetCategory: 'All',
        imageUrl: SHERU_ASSETS.hero,
        active: true,
        displayOrder: 1,
      });
      showToast('Homepage hero banner updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Banner save failed.', 'error');
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) return;
    try {
      await setDoc(doc(db, 'coupons', code), {
        code,
        discountType: 'percent',
        discountValue: Number(couponValue),
        minOrderAmount: Number(couponMinOrder),
        active: true,
        description: `${couponValue}% off orders above ₹${couponMinOrder}`,
      });
      setCouponCode('');
      showToast(`Coupon ${code} published.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create coupon.', 'error');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 space-y-8">
      {onBack && <BackButton onClick={onBack} className="mb-1" />}
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
            Protected Operations Console
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
            ShopMate AI Admin
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await seedDemoCatalogToFirestore();
              } finally {
                setSeeding(false);
              }
            }}
            className="px-4 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{seeding ? 'Seeding...' : 'Seed 32 Demo Products'}</span>
          </button>

          {!usingDemoFallback && (
            <button
              type="button"
              onClick={() => void purgeDemoCatalogFromFirestore()}
              className="px-4 py-2.5 border border-[#18181B] text-xs uppercase tracking-[0.14em]"
            >
              Purge Demo Records
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5DFD3] pb-4">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'products', label: `Products (${products.length})` },
            { id: 'orders', label: `Orders (${allOrders.length})` },
            { id: 'customers', label: `Customers (${customers.length})` },
            { id: 'content', label: 'Banners & Coupons' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs uppercase tracking-[0.14em] border transition-colors ${
              tab === t.id
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA] hover:border-[#18181B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Total Sales</p>
              <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
                ₹{totalSales.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Total Orders</p>
              <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
                {allOrders.length}
              </p>
            </div>
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Customers</p>
              <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
                {customers.length}
              </p>
            </div>
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Low Stock (&le;10)</p>
              <p className="font-mono tabular-nums text-3xl font-semibold text-[#7D612C] mt-2">
                {lowStockProducts.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-3">
              <h2 className="font-serif text-2xl text-[#18181B] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#7D612C]" />
                <span>Low Stock Alerts</span>
              </h2>
              <div className="divide-y divide-[#DED7CA]">
                {lowStockProducts.slice(0, 6).map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="truncate pr-4">{p.name}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#7D612C]">
                      {p.stock} left
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-3">
              <h2 className="font-serif text-2xl text-[#18181B]">
                External Integration Checklist
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-2 border-b border-[#DED7CA]">
                  <span>Gemini AI (Stylist & Image Search)</span>
                  <span className="font-mono">
                    {diagnostics?.geminiConfigured ? 'Configured' : 'Set GEMINI_API_KEY'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#DED7CA]">
                  <span>Razorpay Gateway (Online Payments)</span>
                  <span className="font-mono">
                    {diagnostics?.razorpayConfigured
                      ? 'Configured'
                      : 'Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#DED7CA]">
                  <span>Courier Tracking API</span>
                  <span className="font-mono">
                    {diagnostics?.courierConfigured
                      ? 'Configured'
                      : 'Optional COURIER_TRACKING_API_URL'}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span>Catalogue Mode</span>
                  <span className="font-mono">
                    {usingDemoFallback ? 'Demo Fallback (Unseeded)' : 'Live Cloud Firestore'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCT MANAGEMENT */}
      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between border-b border-[#DED7CA] pb-3">
              <h2 className="font-serif text-2xl text-[#18181B] flex items-center gap-2">
                <Plus className="w-4 h-4" />
                <span>{editingId ? 'Edit Product' : 'Add New Product'}</span>
              </h2>
              {editingId && (
                <button type="button" onClick={resetProductForm} className="text-xs underline">
                  Cancel Edit
                </button>
              )}
            </div>

            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Product Name"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="Brand"
                className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              />
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value as CategoryGroup)}
                className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              >
                <option value="Clothing">Clothing</option>
                <option value="Footwear">Footwear</option>
                <option value="Accessories">Accessories</option>
                <option value="Bags">Bags</option>
                <option value="Grooming">Grooming</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={prodSubCat}
                onChange={(e) => setProdSubCat(e.target.value)}
                placeholder="Sub-category (e.g. Hoodies)"
                className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              />
              <select
                value={prodSheruImg}
                onChange={(e) => setProdSheruImg(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              >
                <option value={SHERU_ASSETS.hero}>Sheru: Overcoat Editorial</option>
                <option value={SHERU_ASSETS.streetwear}>Sheru: Streetwear Hoodie</option>
                <option value={SHERU_ASSETS.formal}>Sheru: Formal Blazer</option>
                <option value={SHERU_ASSETS.lookOfDay}>Sheru: Look of the Day</option>
                <option value={SHERU_ASSETS.accessories}>Sheru: Watch & Leather Bag</option>
                <option value={SHERU_ASSETS.groomingFootwear}>Sheru: Boots & Grooming</option>
              </select>
            </div>

            <textarea
              rows={3}
              required
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Fabric, fit, and styling description..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] uppercase text-[#6B655D]">Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={prodPrice}
                  onChange={(e) => setProdPrice(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-[#6B655D]">MRP (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={prodOrigPrice}
                  onChange={(e) => setProdOrigPrice(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-[#6B655D]">Stock</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={prodStock}
                  onChange={(e) => setProdStock(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
            </div>

            <input
              type="text"
              value={prodSizes}
              onChange={(e) => setProdSizes(e.target.value)}
              placeholder="Sizes (comma separated: S, M, L, XL)"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />
            <input
              type="text"
              value={prodColors}
              onChange={(e) => setProdColors(e.target.value)}
              placeholder="Colors (comma separated: Black, Ivory, Navy)"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={prodAvailable}
                onChange={(e) => setProdAvailable(e.target.checked)}
                className="accent-[#18181B]"
              />
              <span>Visible on Storefront</span>
            </label>

            <button
              type="submit"
              disabled={savingProduct}
              className="w-full py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em]"
            >
              {savingProduct ? 'Saving...' : editingId ? 'Update Product' : 'Publish Product'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-[#E5DFD3] p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                    {p.brand} · {p.category}/{p.subCategory} {p.isDemo ? '· Demo' : ''}
                  </p>
                  <p className="font-medium text-sm text-[#18181B] truncate">{p.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#6B655D] mt-0.5">
                    ₹{p.price.toLocaleString('en-IN')} · Stock: {p.stock}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditProduct(p)}
                    aria-label={`Edit ${p.name}`}
                    className="p-2 border border-[#D4CCB9] hover:border-[#18181B]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteProduct(p.id)}
                    aria-label={`Delete ${p.name}`}
                    className="p-2 border border-[#D4CCB9] text-red-700 hover:border-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ORDER MANAGEMENT */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {allOrders.length === 0 ? (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-10 text-center text-sm text-[#6B655D]">
              <Package className="w-7 h-7 mx-auto mb-2 text-[#7D612C]" />
              No customer orders have been placed yet.
            </div>
          ) : (
            allOrders.map((ord) => (
              <div
                key={ord.id}
                className="bg-white border border-[#E5DFD3] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-mono text-xs text-[#6B655D]">{ord.id}</p>
                  <p className="font-medium text-sm text-[#18181B] mt-0.5">
                    {ord.customerName} · {ord.customerEmail}
                  </p>
                  <p className="text-xs text-[#6B655D] mt-0.5 font-mono">
                    ₹{ord.totalAmount.toLocaleString('en-IN')} · {ord.paymentMethod} ({ord.paymentStatus})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={ord.orderStatus}
                    onChange={(e) =>
                      void handleUpdateOrderStatus(ord, e.target.value as OrderStatus)
                    }
                    className="px-3 py-2 text-xs bg-[#F8F6F2] border border-[#D4CCB9]"
                  >
                    {[
                      'Placed',
                      'Confirmed',
                      'Processing',
                      'Shipped',
                      'Out for Delivery',
                      'Delivered',
                      'Cancelled',
                      'Refunded',
                    ].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: CUSTOMER MANAGEMENT */}
      {tab === 'customers' && (
        <div className="space-y-3">
          {customers.length === 0 ? (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-10 text-center text-sm text-[#6B655D]">
              <Users className="w-7 h-7 mx-auto mb-2 text-[#7D612C]" />
              No registered customers found yet.
            </div>
          ) : (
            customers.map((c) => (
              <div
                key={c.uid}
                className="bg-white border border-[#E5DFD3] p-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-sm text-[#18181B]">{c.displayName}</p>
                  <p className="text-xs font-mono text-[#6B655D]">
                    UID: {c.uid} · Status: {c.accountStatus}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleCustomerStatus(c)}
                  className="px-3 py-1.5 border border-[#18181B] text-xs uppercase tracking-wider"
                >
                  {c.accountStatus === 'active' ? 'Suspend' : 'Reactivate'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: CONTENT & OFFERS */}
      {tab === 'content' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form
            onSubmit={handleSaveHeroBanner}
            className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl text-[#18181B]">Hero Editorial Banner</h2>
            <input
              type="text"
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />
            <textarea
              rows={2}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em]"
            >
              Save Hero Copy
            </button>
          </form>

          <form
            onSubmit={handleAddCoupon}
            className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl text-[#18181B]">Promotional Coupons</h2>
            <div className="space-y-2 text-xs">
              {coupons.map((cp) => (
                <div key={cp.code} className="flex justify-between bg-white p-2.5 border border-[#E5DFD3]">
                  <span className="font-mono font-semibold">{cp.code}</span>
                  <span className="text-[#6B655D]">{cp.description}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <input
                type="text"
                required
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="CODE (e.g. SHERU15)"
                className="px-3 py-2 text-xs bg-white border border-[#D4CCB9] uppercase"
              />
              <input
                type="number"
                min={1}
                max={90}
                value={couponValue}
                onChange={(e) => setCouponValue(Number(e.target.value))}
                placeholder="% Off"
                className="px-3 py-2 text-xs bg-white border border-[#D4CCB9]"
              />
              <input
                type="number"
                min={0}
                value={couponMinOrder}
                onChange={(e) => setCouponMinOrder(Number(e.target.value))}
                placeholder="Min ₹"
                className="px-3 py-2 text-xs bg-white border border-[#D4CCB9]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em]"
            >
              Add Coupon
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
