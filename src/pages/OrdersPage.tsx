import React, { useEffect, useState } from 'react';
import { FileText, Package, Printer, Truck, XCircle } from 'lucide-react';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useShop } from '../context/ShopContext';
import { Order, OrderItem } from '../types/shop';
import { BackButton } from '../components/BackButton';

const ORDER_STEPS = [
  'Placed',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

interface OrdersPageProps {
  onExplore: () => void;
  onBack: () => void;
  selectedOrderId?: string | null;
  onSelectOrderId?: (orderId: string | null) => void;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  onExplore,
  onBack,
  selectedOrderId = null,
  onSelectOrderId,
}) => {
  const { user, orders, refreshOrders, showToast } = useShop();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [trackingInfo, setTrackingInfo] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadOrderMetadata = async (order: Order) => {
    setSelectedOrder(order);
    setTrackingInfo(null);
    try {
      const snap = await getDocs(query(collection(db, 'orders', order.id, 'items'), limit(50)));
      setOrderItems(snap.docs.map((d) => d.data() as OrderItem));
    } catch {
      setOrderItems([]);
    }

    if (order.trackingNumber && user) {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/tracking/${encodeURIComponent(order.trackingNumber)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { message?: string; error?: string };
        setTrackingInfo(data.message || data.error || null);
      } catch {
        setTrackingInfo(null);
      }
    }
  };

  useEffect(() => {
    if (!selectedOrderId) {
      setSelectedOrder(null);
      setOrderItems([]);
      setTrackingInfo(null);
      return;
    }
    const found = orders.find((o) => o.id === selectedOrderId);
    if (found && selectedOrder?.id !== found.id) {
      void loadOrderMetadata(found);
    }
  }, [selectedOrderId, orders]);

  const openOrderDetails = async (order: Order) => {
    onSelectOrderId?.(order.id);
    await loadOrderMetadata(order);
  };

  const closeOrderDetails = () => {
    setSelectedOrder(null);
    setOrderItems([]);
    setTrackingInfo(null);
    onSelectOrderId?.(null);
  };

  const handleCancelOrder = async (order: Order) => {
    if (!['Placed', 'Confirmed'].includes(order.orderStatus)) {
      showToast('Orders already in processing or transit cannot be cancelled directly.', 'error');
      return;
    }
    setCancellingId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        orderStatus: 'Cancelled',
        refundStatus: order.paymentStatus === 'Paid' ? 'Requested' : 'None',
        updatedAt: serverTimestamp(),
      });
      await refreshOrders();
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({
          ...order,
          orderStatus: 'Cancelled',
          refundStatus: order.paymentStatus === 'Paid' ? 'Requested' : 'None',
        });
      }
      showToast('Order cancelled.', 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel order.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
        <BackButton onClick={onBack} className="mb-6" />
        <div className="py-6 text-center">
          <Package className="w-10 h-10 text-[#A68446] mx-auto mb-3" strokeWidth={1.3} />
          <h1 className="font-serif text-3xl text-[#18181B]">Sign in to view your orders</h1>
          <p className="text-sm text-[#6B655D] mt-2">
            Track shipments, download invoices, and manage cancellations from your customer account.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
      <BackButton onClick={onBack} className="mb-5" />
      <div className="border-b border-[#E5DFD3] pb-6 mb-8">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
          Order Ledger
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
          Your Orders ({orders.length})
        </h1>
      </div>

      {orders.length === 0 ? (
        <div className="bg-[#F1EDE4] border border-[#DED7CA] p-12 text-center max-w-lg mx-auto">
          <h2 className="font-serif text-2xl text-[#18181B]">No orders placed yet</h2>
          <p className="text-sm text-[#6B655D] mt-2 mb-6">
            Explore our menswear collection and place your first order with Sheru Bhai.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em]"
          >
            Shop Menswear
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className={`lg:col-span-5 space-y-3 ${selectedOrder ? 'hidden lg:block' : 'block'}`}>
            {orders.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => void openOrderDetails(ord)}
                className={`w-full text-left p-5 border transition-colors ${
                  selectedOrder?.id === ord.id
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA] hover:border-[#18181B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono">{ord.id}</span>
                  <span className="uppercase tracking-wider font-semibold">
                    {ord.orderStatus}
                  </span>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-xs opacity-75">
                    {ord.itemCount} item{ord.itemCount === 1 ? '' : 's'} · {ord.paymentMethod}
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    ₹{ord.totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {!selectedOrder ? (
              <div className="bg-[#F1EDE4] border border-[#DED7CA] p-10 text-center text-sm text-[#6B655D]">
                Select an order on the left to inspect delivery milestones, line items, and invoice.
              </div>
            ) : (
              <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 sm:p-8 space-y-6">
                <BackButton onClick={closeOrderDetails} className="mb-1" />
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DED7CA] pb-4">
                  <div>
                    <p className="font-mono text-xs text-[#6B655D]">{selectedOrder.id}</p>
                    <h2 className="font-serif text-2xl text-[#18181B] mt-1">
                      Status: {selectedOrder.orderStatus}
                    </h2>
                    <p className="text-xs text-[#6B655D] mt-0.5">
                      Payment: {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus}) · Refund: {selectedOrder.refundStatus}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3.5 py-2 border border-[#18181B] text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>
                    {['Placed', 'Confirmed'].includes(selectedOrder.orderStatus) && (
                      <button
                        type="button"
                        disabled={cancellingId === selectedOrder.id}
                        onClick={() => void handleCancelOrder(selectedOrder)}
                        className="px-3.5 py-2 border border-red-700 text-red-700 text-xs uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-red-700 hover:text-white transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel Order</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Delivery Tracking Milestones */}
                {!['Cancelled', 'Refunded'].includes(selectedOrder.orderStatus) && (
                  <div>
                    <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-3">
                      <Truck className="w-3.5 h-3.5 inline mr-1.5 text-[#7D612C]" />
                      Shipment Progress {selectedOrder.trackingNumber ? `· AWB ${selectedOrder.trackingNumber}` : ''}
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {ORDER_STEPS.map((st, idx) => {
                        const activeIdx = ORDER_STEPS.indexOf(
                          selectedOrder.orderStatus as (typeof ORDER_STEPS)[number]
                        );
                        const completed = idx <= activeIdx;
                        return (
                          <div
                            key={st}
                            className={`p-2 text-center border text-[11px] ${
                              completed
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-white text-[#8E877D] border-[#DED7CA]'
                            }`}
                          >
                            {st}
                          </div>
                        );
                      })}
                    </div>
                    {trackingInfo && (
                      <p className="text-xs text-[#6B655D] mt-2">{trackingInfo}</p>
                    )}
                  </div>
                )}

                {/* Items */}
                <div className="bg-white border border-[#E5DFD3] p-4 divide-y divide-[#ECE6DA]">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D] pb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Invoice Line Items</span>
                  </p>
                  {orderItems.map((it) => (
                    <div key={it.id} className="py-2.5 flex justify-between text-sm">
                      <div>
                        <p className="font-medium text-[#18181B]">{it.name}</p>
                        <p className="text-xs text-[#6B655D]">
                          {it.brand} · Size {it.size} · {it.color} · Qty {it.quantity}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-medium">
                        ₹{(it.unitPrice * it.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                  <div className="pt-3 text-xs space-y-1 text-[#6B655D]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono">₹{selectedOrder.subtotal.toLocaleString('en-IN')}</span>
                    </div>
                    {selectedOrder.discountAmount > 0 && (
                      <div className="flex justify-between text-[#7D612C]">
                        <span>Discount</span>
                        <span className="font-mono">-₹{selectedOrder.discountAmount.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Delivery ({selectedOrder.deliveryOption})</span>
                      <span className="font-mono">₹{selectedOrder.deliveryFee.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-sm font-semibold text-[#18181B] pt-2 border-t border-[#ECE6DA]">
                      <span>Total</span>
                      <span className="font-mono">₹{selectedOrder.totalAmount.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
