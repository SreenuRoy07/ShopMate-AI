import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, CreditCard, Lock, Truck } from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useShop } from '../context/ShopContext';
import { AppRoute } from '../components/Header';
import { Order, PaymentMethod } from '../types/shop';
import { BackButton } from '../components/BackButton';
import { CheckoutDraftState } from '../lib/navigation';

interface CheckoutPageProps {
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
  step: 1 | 2 | 3;
  onStepChange: (nextStep: 1 | 2 | 3) => void;
  draft: CheckoutDraftState;
  onDraftChange: (updater: (prev: CheckoutDraftState) => CheckoutDraftState) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  onNavigate,
  onBack,
  step,
  onStepChange,
  draft,
  onDraftChange,
}) => {
  const {
    user,
    cart,
    cartSubtotal,
    addresses,
    coupons,
    publicConfig,
    clearCart,
    refreshOrders,
    refreshProducts,
    showToast,
  } = useShop();

  const {
    selectedAddressId,
    fullName,
    phone,
    line1,
    city,
    stateName,
    postalCode,
    deliveryOption,
    couponInput,
    appliedCouponCode,
    paymentMethod,
  } = draft;

  const setDraftField = <K extends keyof CheckoutDraftState>(
    key: K,
    value: CheckoutDraftState[K]
  ) => {
    onDraftChange((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (addresses.length > 0 && selectedAddressId === 'new' && !line1) {
      setDraftField('selectedAddressId', addresses[0].id);
    }
  }, [addresses]);

  useEffect(() => {
    if (user?.displayName && !fullName) {
      setDraftField('fullName', user.displayName);
    }
  }, [user?.displayName]);

  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId),
    [addresses, selectedAddressId]
  );

  const activeShipping = useMemo(() => {
    if (selectedAddress) {
      return {
        fullName: selectedAddress.fullName,
        phone: selectedAddress.phone,
        line1: selectedAddress.line1,
        city: selectedAddress.city,
        state: selectedAddress.state,
        postalCode: selectedAddress.postalCode,
      };
    }
    return {
      fullName: fullName.trim(),
      phone: phone.trim(),
      line1: line1.trim(),
      city: city.trim(),
      state: stateName.trim(),
      postalCode: postalCode.trim(),
    };
  }, [selectedAddress, fullName, phone, line1, city, stateName, postalCode]);

  const appliedCoupon = useMemo(
    () => coupons.find((c) => c.code === appliedCouponCode && c.active),
    [coupons, appliedCouponCode]
  );

  const discountAmount = useMemo(() => {
    if (!appliedCoupon || cartSubtotal < appliedCoupon.minOrderAmount) return 0;
    if (appliedCoupon.discountType === 'percent') {
      return Math.round((cartSubtotal * appliedCoupon.discountValue) / 100);
    }
    return Math.min(cartSubtotal, appliedCoupon.discountValue);
  }, [appliedCoupon, cartSubtotal]);

  const deliveryFee = useMemo(() => {
    if (deliveryOption === 'Atelier Concierge') return 499;
    if (deliveryOption === 'Express') return 199;
    return cartSubtotal >= 2499 ? 0 : 149;
  }, [deliveryOption, cartSubtotal]);

  const finalTotal = Math.max(1, cartSubtotal - discountAmount + deliveryFee);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const match = coupons.find((c) => c.code === code && c.active);
    if (!match) {
      showToast('Invalid or expired promotional code. Try SHERU10 or ATELIER500.', 'error');
      return;
    }
    if (cartSubtotal < match.minOrderAmount) {
      showToast(
        `${match.code} requires a minimum subtotal of ₹${match.minOrderAmount.toLocaleString('en-IN')}.`,
        'error'
      );
      return;
    }
    setDraftField('appliedCouponCode', match.code);
    showToast(`Applied ${match.code} (${match.description}).`, 'success');
  };

  const commitOrderToFirestore = async (
    method: PaymentMethod,
    paymentStatus: 'Pending' | 'Paid',
    razorpayOrderId?: string,
    razorpayPaymentId?: string
  ) => {
    if (!user || !user.emailVerified) {
      throw new Error('Verified customer sign-in is required to complete checkout.');
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const batch = writeBatch(db);
    const totalQty = cart.reduce((s, i) => s + i.quantity, 0);

    const orderPayload: Record<string, unknown> = {
      id: orderId,
      userId: user.uid,
      customerName: activeShipping.fullName,
      customerEmail: user.email || '',
      customerPhone: activeShipping.phone,
      shippingLine1: activeShipping.line1,
      shippingCity: activeShipping.city,
      shippingState: activeShipping.state,
      shippingPostalCode: activeShipping.postalCode,
      deliveryOption,
      paymentMethod: method,
      paymentStatus,
      orderStatus: 'Placed',
      refundStatus: 'None',
      subtotal: cartSubtotal,
      discountAmount,
      deliveryFee,
      totalAmount: finalTotal,
      itemCount: totalQty,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (appliedCouponCode) orderPayload.couponCode = appliedCouponCode;
    if (razorpayOrderId) orderPayload.razorpayOrderId = razorpayOrderId;
    if (razorpayPaymentId) orderPayload.razorpayPaymentId = razorpayPaymentId;

    batch.set(doc(db, 'orders', orderId), orderPayload);

    for (const item of cart) {
      const lineId = `${orderId}_${item.id}`.slice(0, 120);
      batch.set(doc(db, 'orders', orderId, 'items', lineId), {
        id: lineId,
        orderId,
        userId: user.uid,
        productId: item.productId,
        name: item.name,
        brand: item.brand,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
        unitPrice: item.price,
        sheruImageUrl: item.sheruImageUrl,
      });

      // Transaction-safe stock decrement if product exists in Firestore
      const prodSnap = await getDoc(doc(db, 'products', item.productId));
      if (prodSnap.exists()) {
        const currentStock = Number((prodSnap.data() as { stock?: number }).stock || 0);
        if (currentStock > 0) {
          const nextStock = Math.max(0, currentStock - item.quantity);
          if (nextStock < currentStock) {
            batch.update(doc(db, 'products', item.productId), {
              stock: nextStock,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    await batch.commit();
    await clearCart();
    await refreshOrders();
    await refreshProducts();

    setConfirmedOrder({
      ...(orderPayload as unknown as Order),
      items: cart.map((i) => ({
        id: i.id,
        orderId,
        userId: user.uid,
        productId: i.productId,
        name: i.name,
        brand: i.brand,
        size: i.size,
        color: i.color,
        quantity: i.quantity,
        unitPrice: i.price,
        sheruImageUrl: i.sheruImageUrl,
      })),
    });
    showToast(`Order ${orderId} confirmed!`, 'success');
  };

  const handlePlaceOrder = async () => {
    setCheckoutError(null);
    if (!user || !user.emailVerified) {
      setCheckoutError('Please sign in with a verified email account before placing an order.');
      return;
    }
    if (
      !activeShipping.fullName ||
      activeShipping.phone.length < 6 ||
      activeShipping.line1.length < 3 ||
      !activeShipping.city ||
      !activeShipping.state ||
      activeShipping.postalCode.length < 3
    ) {
      setCheckoutError('Please complete all required delivery address fields.');
      return;
    }

    setPlacingOrder(true);
    try {
      if (paymentMethod === 'COD') {
        await commitOrderToFirestore('COD', 'Pending');
        return;
      }

      // Razorpay online flow with server-side order creation & HMAC signature verification
      const idToken = await user.getIdToken();
      const createRes = await fetch('/api/payments/razorpay/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          amountInRupees: finalTotal,
          receiptId: `sm_${Date.now()}`,
        }),
      });
      const orderData = (await createRes.json()) as {
        configured?: boolean;
        keyId?: string;
        razorpayOrderId?: string;
        amount?: number;
        currency?: string;
        error?: string;
        checklist?: string[];
      };

      if (!createRes.ok || !orderData.razorpayOrderId || !orderData.keyId) {
        const checklistText = orderData.checklist?.length
          ? ` Required configuration: ${orderData.checklist.join(' ')}`
          : '';
        throw new Error((orderData.error || 'Razorpay unavailable.') + checklistText);
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'ShopMate AI',
        description: 'Luxury Menswear Order',
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: activeShipping.fullName,
          email: user.email || '',
          contact: activeShipping.phone,
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/payments/razorpay/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify(response),
            });
            const verifyData = (await verifyRes.json()) as {
              verified?: boolean;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(verifyData.error || 'Server payment verification failed.');
            }
            await commitOrderToFirestore(
              'RAZORPAY',
              'Paid',
              response.razorpay_order_id,
              response.razorpay_payment_id
            );
          } catch (err) {
            setCheckoutError(
              err instanceof Error ? err.message : 'Payment verification failed.'
            );
          } finally {
            setPlacingOrder(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPlacingOrder(false);
          },
        },
      });
      rzp.open();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
      setPlacingOrder(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 sm:py-14">
        <BackButton onClick={() => onNavigate('shop')} className="mb-6" />
        <div className="bg-[#F1EDE4] border border-[#DED7CA] p-8 sm:p-10 space-y-6">
          <div className="flex items-center gap-3 text-[#7D612C]">
            <CheckCircle2 className="w-7 h-7" />
            <span className="text-xs uppercase tracking-[0.2em] font-semibold">
              Order Confirmed
            </span>
          </div>

          <div>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#18181B]">
              Thank you, {confirmedOrder.customerName}
            </h1>
            <p className="text-sm text-[#6B655D] mt-1 font-mono">
              Order Reference: {confirmedOrder.id}
            </p>
          </div>

          <div className="bg-white border border-[#E5DFD3] p-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#6B655D]">Payment Method</span>
              <span className="font-medium">
                {confirmedOrder.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Razorpay Verified'} ({confirmedOrder.paymentStatus})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B655D]">Delivery Tier</span>
              <span className="font-medium">{confirmedOrder.deliveryOption}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B655D]">Destination</span>
              <span className="font-medium text-right">
                {confirmedOrder.shippingLine1}, {confirmedOrder.shippingCity}, {confirmedOrder.shippingPostalCode}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5DFD3] font-semibold">
              <span>Total Paid / Due</span>
              <span className="font-mono tabular-nums">
                ₹{confirmedOrder.totalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
            >
              View Order & Invoice
            </button>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-6 py-3 border border-[#18181B] text-xs uppercase tracking-[0.15em]"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
        <BackButton onClick={onBack} className="mb-6" />
        <div className="py-8 text-center">
          <h1 className="font-serif text-3xl text-[#18181B]">Your shopping bag is empty</h1>
          <p className="text-sm text-[#6B655D] mt-2 mb-6">
            Add garments or accessories before proceeding to checkout.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
          >
            Explore Collection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
      <BackButton onClick={onBack} className="mb-5" />
      <div className="border-b border-[#E5DFD3] pb-6 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
            Secure Checkout
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
            Complete Your Order
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#6B655D]">
          <Lock className="w-3.5 h-3.5 text-[#7D612C]" />
          <span>Server-Verified Payments & Encrypted Session</span>
        </div>
      </div>

      {!user && (
        <div className="mb-8 bg-[#F1EDE4] border border-[#A68446] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-[#18181B]">
            Sign in with Google or a verified email account to attach this order to your profile and track delivery.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('account')}
            className="px-5 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] shrink-0"
          >
            Sign In / Register
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Steps Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { n: 1 as const, label: '1. Address & Delivery' },
              { n: 2 as const, label: '2. Review Order' },
              { n: 3 as const, label: '3. Payment' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => onStepChange(s.n)}
                className={`py-3 px-3 text-xs uppercase tracking-[0.12em] border text-center transition-colors ${
                  step === s.n
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-6">
              <h2 className="font-serif text-2xl text-[#18181B]">Delivery Address</h2>

              {addresses.length > 0 && (
                <div className="space-y-2.5">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`block p-4 border cursor-pointer bg-white ${
                        selectedAddressId === addr.id ? 'border-[#18181B]' : 'border-[#DED7CA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="address"
                          checked={selectedAddressId === addr.id}
                          onChange={() => setDraftField('selectedAddressId', addr.id)}
                          className="accent-[#18181B]"
                        />
                        <span className="text-xs uppercase tracking-wider font-semibold text-[#7D612C]">
                          {addr.label}
                        </span>
                        <span className="text-sm font-medium">{addr.fullName}</span>
                      </div>
                      <p className="text-xs text-[#6B655D] mt-1 pl-6">
                        {addr.line1}, {addr.city}, {addr.state} — {addr.postalCode} · {addr.phone}
                      </p>
                    </label>
                  ))}
                  <label className="flex items-center gap-2 text-xs font-medium text-[#18181B] pt-1 cursor-pointer">
                    <input
                      type="radio"
                      name="address"
                      checked={selectedAddressId === 'new'}
                      onChange={() => setDraftField('selectedAddressId', 'new')}
                      className="accent-[#18181B]"
                    />
                    <span>Enter a different delivery address</span>
                  </label>
                </div>
              )}

              {(selectedAddressId === 'new' || addresses.length === 0) && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setDraftField('fullName', e.target.value)}
                      placeholder="Recipient Full Name"
                      className="px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                    />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setDraftField('phone', e.target.value)}
                      placeholder="Mobile Number"
                      className="px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                    />
                  </div>
                  <input
                    type="text"
                    value={line1}
                    onChange={(e) => setDraftField('line1', e.target.value)}
                    placeholder="Street Address, Building / Flat"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setDraftField('city', e.target.value)}
                      placeholder="City"
                      className="px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                    />
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setDraftField('stateName', e.target.value)}
                      placeholder="State"
                      className="px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                    />
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setDraftField('postalCode', e.target.value)}
                      placeholder="PIN Code"
                      className="px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                    />
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[#DED7CA] space-y-3">
                <h3 className="text-xs uppercase tracking-[0.14em] font-semibold text-[#18181B]">
                  Choose Delivery Speed
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: 'Standard',
                        desc: '3-5 business days',
                        fee: cartSubtotal >= 2499 ? 'Free' : '₹149',
                      },
                      { id: 'Express', desc: '1-2 business days', fee: '₹199' },
                      {
                        id: 'Atelier Concierge',
                        desc: 'Same/next-day garment bag',
                        fee: '₹499',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftField('deliveryOption', opt.id)}
                      className={`p-3.5 border text-left transition-colors ${
                        deliveryOption === opt.id
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#18181B] border-[#D4CCB9]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{opt.id}</span>
                        <span className="font-mono">{opt.fee}</span>
                      </div>
                      <p className="text-[11px] opacity-75 mt-1">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStepChange(2)}
                className="w-full py-3.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em]"
              >
                Continue to Review
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5">
              <h2 className="font-serif text-2xl text-[#18181B]">Review Items & Destination</h2>
              <div className="bg-white border border-[#E5DFD3] p-4 text-sm space-y-1">
                <p className="font-medium text-[#18181B]">
                  {activeShipping.fullName || 'Recipient missing'} · {activeShipping.phone || 'Phone missing'}
                </p>
                <p className="text-xs text-[#6B655D]">
                  {activeShipping.line1}, {activeShipping.city}, {activeShipping.state} — {activeShipping.postalCode}
                </p>
                <p className="text-xs text-[#7D612C] pt-1">
                  <Truck className="w-3.5 h-3.5 inline mr-1" />
                  {deliveryOption} Delivery
                </p>
              </div>

              <div className="divide-y divide-[#DED7CA] border-y border-[#DED7CA]">
                {cart.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-[#18181B]">{item.name}</p>
                      <p className="text-xs text-[#6B655D]">
                        Size {item.size} · {item.color} · Qty {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-medium">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-5 py-3 border border-[#18181B] text-xs uppercase tracking-[0.14em]"
                >
                  Back to Address
                </button>
                <button
                  type="button"
                  onClick={() => onStepChange(3)}
                  className="flex-1 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em]"
                >
                  Proceed to Payment
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5">
              <h2 className="font-serif text-2xl text-[#18181B]">Select Payment Method</h2>

              <div className="space-y-3">
                <label
                  className={`block p-4 border cursor-pointer bg-white ${
                    paymentMethod === 'COD' ? 'border-[#18181B]' : 'border-[#DED7CA]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="paymethod"
                        checked={paymentMethod === 'COD'}
                        onChange={() => setDraftField('paymentMethod', 'COD')}
                        className="accent-[#18181B]"
                      />
                      <span className="font-medium text-sm text-[#18181B]">
                        Cash on Delivery (COD)
                      </span>
                    </div>
                    <span className="text-xs text-[#7D612C]">Available</span>
                  </div>
                  <p className="text-xs text-[#6B655D] mt-1 pl-6">
                    Pay via cash or UPI at your doorstep upon garment inspection.
                  </p>
                </label>

                <label
                  className={`block p-4 border cursor-pointer bg-white ${
                    paymentMethod === 'RAZORPAY' ? 'border-[#18181B]' : 'border-[#DED7CA]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="paymethod"
                        checked={paymentMethod === 'RAZORPAY'}
                        onChange={() => setDraftField('paymentMethod', 'RAZORPAY')}
                        className="accent-[#18181B]"
                      />
                      <span className="font-medium text-sm text-[#18181B] inline-flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-[#7D612C]" />
                        Razorpay Online (UPI, Cards, NetBanking)
                      </span>
                    </div>
                    <span className="text-xs text-[#6B655D]">
                      {publicConfig.razorpayConfigured ? 'Configured' : 'Requires Keys'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B655D] mt-1 pl-6">
                    {publicConfig.razorpayConfigured
                      ? 'HMAC SHA-256 signature verification happens on our server before marking your order paid.'
                      : 'Requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets. Orders are never marked paid without server verification.'}
                  </p>
                </label>
              </div>

              {checkoutError && (
                <div className="bg-white border border-red-300 p-4 flex items-start gap-2.5 text-xs text-red-700 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-5 py-4 border border-[#18181B] text-xs uppercase tracking-[0.14em]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={placingOrder || !user || !user.emailVerified}
                  onClick={() => void handlePlaceOrder()}
                  className="flex-1 py-4 bg-[#18181B] text-white text-xs uppercase tracking-[0.16em] font-semibold hover:bg-[#3F3F46] disabled:opacity-40 transition-colors"
                >
                  {placingOrder
                    ? 'Confirming Order...'
                    : paymentMethod === 'RAZORPAY'
                    ? `Pay ₹${finalTotal.toLocaleString('en-IN')} with Razorpay`
                    : `Confirm COD Order (₹${finalTotal.toLocaleString('en-IN')})`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Summary Column */}
        <aside className="lg:col-span-5">
          <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5 sticky top-24">
            <h2 className="font-serif text-2xl text-[#18181B] border-b border-[#DED7CA] pb-3">
              Order Summary
            </h2>

            {/* Coupon */}
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setDraftField('couponInput', e.target.value)}
                placeholder="Promo code (SHERU10 / ATELIER500)"
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#D4CCB9] uppercase"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 bg-[#18181B] text-white text-xs uppercase tracking-wider"
              >
                Apply
              </button>
            </div>

            <div className="space-y-2 text-sm border-t border-[#DED7CA] pt-4">
              <div className="flex justify-between text-[#6B655D]">
                <span>Bag Subtotal</span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  ₹{cartSubtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#7D612C]">
                  <span>Coupon ({appliedCouponCode})</span>
                  <span className="font-mono tabular-nums">
                    -₹{discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#6B655D]">
                <span>{deliveryOption} Delivery</span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  {deliveryFee === 0 ? 'Complimentary' : `₹${deliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#18181B] pt-3 border-t border-[#DED7CA]">
                <span>Final Total</span>
                <span className="font-mono tabular-nums">
                  ₹{finalTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
