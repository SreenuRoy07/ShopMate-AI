export type CategoryGroup = 'Clothing' | 'Footwear' | 'Accessories' | 'Bags' | 'Grooming';

export type SheruPose =
  | 'hero-overcoat'
  | 'streetwear-overshirt'
  | 'formal-blazer'
  | 'look-of-day'
  | 'watch-bag'
  | 'footwear-grooming';

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: CategoryGroup;
  subCategory: string;
  description: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  sizes: string[];
  colors: string[];
  stock: number;
  rating: number;
  reviewCount: number;
  sheruPose?: SheruPose;
  accentColor?: string;
  imageUrl: string;
  sheruImageUrl: string;
  available: boolean;
  isTrending?: boolean;
  isNewArrival?: boolean;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  group: CategoryGroup;
  description?: string;
  imageUrl?: string;
  displayOrder: number;
  active: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  brand: string;
  price: number;
  originalPrice?: number;
  size: string;
  color: string;
  quantity: number;
  sheruImageUrl: string;
  sheruPose?: SheruPose;
  accentColor?: string;
  subCategory?: string;
}

export interface Address {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export type OrderStatus =
  | 'Placed'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentMethod = 'RAZORPAY' | 'COD';
export type PaymentStatus = 'Pending' | 'AwaitingVerification' | 'Paid' | 'Refunded' | 'Failed';

export interface OrderItem {
  id: string;
  orderId: string;
  userId: string;
  productId: string;
  name: string;
  brand: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  sheruImageUrl?: string;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingLine1: string;
  shippingCity: string;
  shippingState: string;
  shippingPostalCode: string;
  deliveryOption: 'Standard' | 'Express' | 'Atelier Concierge';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  orderStatus: OrderStatus;
  refundStatus: 'None' | 'Requested' | 'Processed';
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  couponCode?: string;
  totalAmount: number;
  itemCount: number;
  trackingNumber?: string;
  courierName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  items?: OrderItem[];
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  orderId?: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  moderationStatus: 'approved' | 'pending' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  active: boolean;
  description?: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  section: 'hero' | 'collection' | 'promo' | 'look_of_day';
  ctaLabel?: string;
  targetCategory?: string;
  imageUrl?: string;
  active: boolean;
  displayOrder: number;
}

export interface SavedOutfit {
  id: string;
  userId: string;
  name: string;
  productIds: string[];
  totalPrice: number;
  createdAt?: unknown;
}

export interface PublicConfig {
  businessEmail: string;
  businessPhone: string;
  businessAddress: string;
  razorpayConfigured: boolean;
  razorpayKeyId?: string;
  courierConfigured: boolean;
  geminiConfigured: boolean;
}
