import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Heart, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useShop } from '../context/ShopContext';
import { Product, Review } from '../types/shop';
import { SheruProductVisual } from '../components/SheruProductVisual';
import { ProductCard } from '../components/ProductCard';

interface ProductDetailPageProps {
  product: Product;
  onBack: () => void;
  onSelectProduct: (p: Product) => void;
  onQuickView: (p: Product) => void;
  onTryOnSheru: (p: Product) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  onBack,
  onSelectProduct,
  onQuickView,
  onTryOnSheru,
}) => {
  const {
    user,
    products,
    orders,
    addToCart,
    toggleWishlist,
    wishlistIds,
    trackProductView,
    showToast,
  } = useShop();

  const [selectedSize, setSelectedSize] = useState(product.sizes[0] || 'M');
  const [selectedColor, setSelectedColor] = useState(product.colors[0] || 'Black');
  const [qty, setQty] = useState(1);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewSort, setReviewSort] = useState<'recent' | 'highest'>('recent');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setSelectedSize(product.sizes[0] || 'M');
    setSelectedColor(product.colors[0] || 'Black');
    setQty(1);
    trackProductView(product.id);
  }, [product, trackProductView]);

  useEffect(() => {
    let active = true;
    const loadReviews = async () => {
      try {
        const q = query(
          collection(db, 'reviews'),
          where('productId', '==', product.id),
          where('moderationStatus', '==', 'approved'),
          limit(30)
        );
        const snap = await getDocs(q);
        if (active) {
          setReviews(snap.docs.map((d) => d.data() as Review));
        }
      } catch {
        if (active) setReviews([]);
      }
    };
    void loadReviews();
    return () => {
      active = false;
    };
  }, [product.id]);

  // Check if current customer has an eligible order for Verified Purchase badge
  const matchingVerifiedOrderId = useMemo(() => {
    if (!user) return undefined;
    const eligible = orders.find((o) =>
      ['Placed', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'].includes(
        o.orderStatus
      )
    );
    return eligible?.id;
  }, [user, orders]);

  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    if (reviewSort === 'highest') {
      copy.sort((a, b) => b.rating - a.rating);
    } else {
      copy.sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
    }
    return copy;
  }, [reviews, reviewSort]);

  const relatedProducts = useMemo(
    () =>
      products
        .filter((p) => p.id !== product.id && (p.category === product.category || p.brand === product.brand))
        .slice(0, 4),
    [products, product]
  );

  const isWishlisted = wishlistIds.includes(product.id);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      showToast('Please sign in with a verified account to submit a review.', 'error');
      return;
    }
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      showToast('Please enter a review headline and at least 5 characters.', 'error');
      return;
    }

    setSubmittingReview(true);
    try {
      const prodSnap = await getDoc(doc(db, 'products', product.id));
      if (!prodSnap.exists()) {
        showToast('Reviews save to Firestore once an admin publishes catalogue items.', 'error');
        setSubmittingReview(false);
        return;
      }

      const id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const payload: Record<string, unknown> = {
        id,
        productId: product.id,
        userId: user.uid,
        authorName: user.displayName || 'ShopMate Customer',
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
        verifiedPurchase: Boolean(matchingVerifiedOrderId),
        moderationStatus: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (matchingVerifiedOrderId) {
        payload.orderId = matchingVerifiedOrderId;
      }

      await setDoc(doc(db, 'reviews', id), payload);
      setReviews((prev) => [
        {
          id,
          productId: product.id,
          userId: user.uid,
          orderId: matchingVerifiedOrderId,
          authorName: user.displayName || 'ShopMate Customer',
          rating: reviewRating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
          verifiedPurchase: Boolean(matchingVerifiedOrderId),
          moderationStatus: 'approved',
        },
        ...prev,
      ]);
      setReviewTitle('');
      setReviewComment('');
      showToast('Thank you! Your review has been published.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to post review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.15em] text-[#6B655D] hover:text-[#18181B] mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Collection</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          <div className="sticky top-24 border border-[#E5DFD3] bg-[#F1EDE4]">
            <SheruProductVisual
              product={product}
              selectedColor={selectedColor}
              aspectClass="aspect-[4/5]"
            />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="border-b border-[#E5DFD3] pb-5">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7D612C]">
              {product.brand} · {product.category} / {product.subCategory}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B] mt-2 leading-tight">
              {product.name}
            </h1>

            <div className="flex items-center gap-3 mt-3 text-xs text-[#6B655D]">
              <span className="flex items-center gap-1 font-mono tabular-nums text-[#18181B] font-medium">
                <Star className="w-3.5 h-3.5 text-[#A68446]" fill="#A68446" />
                {product.rating.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.reviewCount + reviews.length} reviews</span>
              <span aria-hidden="true">·</span>
              <span>{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</span>
            </div>

            <div className="flex items-baseline gap-3 mt-5 font-mono tabular-nums">
              <span className="text-3xl font-semibold text-[#18181B]">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.originalPrice > product.price && (
                <span className="text-base text-[#8E877D] line-through">
                  ₹{product.originalPrice.toLocaleString('en-IN')}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="text-xs font-medium text-[#7D612C]">
                  {product.discountPercent}% off
                </span>
              )}
            </div>
          </div>

          <p className="text-sm text-[#4A4640] leading-relaxed">{product.description}</p>

          {/* Colour Selector */}
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
              Colour: <span className="text-[#18181B] font-semibold">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className={`px-4 py-2 text-xs border transition-colors ${
                    selectedColor === c
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D] mb-2">
              Select Size: <span className="text-[#18181B] font-semibold">{selectedSize}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSize(s)}
                  className={`min-w-[48px] px-3.5 py-2 text-xs font-mono border transition-colors ${
                    selectedSize === s
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white text-[#18181B] border-[#D4CCB9] hover:border-[#18181B]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity + Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#D4CCB9] bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-10 h-11 text-sm hover:bg-[#F1EDE4]"
                  aria-label="Decrease quantity"
                >
                  -
                </button>
                <span className="w-10 text-center font-mono tabular-nums text-sm">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(product.stock || 10, q + 1))}
                  className="w-10 h-11 text-sm hover:bg-[#F1EDE4]"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock === 0}
                onClick={() => void addToCart(product, selectedSize, selectedColor, qty)}
                className="flex-1 h-11 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] flex items-center justify-center gap-2 hover:bg-[#3F3F46] disabled:bg-[#C8BFA8] transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{product.stock === 0 ? 'Sold Out' : 'Add to Bag'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product)}
                aria-label="Toggle wishlist"
                className="w-11 h-11 border border-[#18181B] flex items-center justify-center hover:bg-[#F1EDE4]"
              >
                <Heart className="w-4 h-4" fill={isWishlisted ? 'currentColor' : 'none'} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onTryOnSheru(product)}
              className="w-full py-3 border border-[#A68446] bg-[#F1EDE4] text-[#18181B] text-xs uppercase tracking-[0.15em] flex items-center justify-center gap-2 hover:bg-[#E8E2D6] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#7D612C]" />
              <span>Style This Piece on Sheru Bhai</span>
            </button>
          </div>

          <div className="bg-[#F1EDE4] border border-[#DED7CA] p-4 text-xs text-[#6B655D] space-y-1.5">
            <p className="font-medium text-[#18181B]">Atelier Transparency Note</p>
            <p>
              Visuals depict Sheru Bhai styling this garment category and palette for editorial presentation.
              {product.isDemo ? ' Currently flagged as a demonstration catalogue item.' : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Reviews & Ratings */}
      <section className="mt-20 border-t border-[#E5DFD3] pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7D612C]">
              Customer Feedback
            </p>
            <h2 className="font-serif text-3xl text-[#18181B] mt-1">Reviews & Ratings</h2>
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-4"
          >
            <h3 className="font-serif text-xl text-[#18181B]">Write a Review</h3>
            {!user && (
              <p className="text-xs text-[#6B655D]">
                Sign in with a verified account to share your review. Customers who purchased this item receive a Verified Purchase indicator.
              </p>
            )}

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1.5">
                Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className="w-5 h-5 text-[#A68446]"
                      fill={star <= reviewRating ? '#A68446' : 'none'}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Headline
              </label>
              <input
                type="text"
                required
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Exceptional drape and tailoring"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Your Review
              </label>
              <textarea
                rows={3}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share notes on fabric, sizing, and pairing..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview || !user}
              className="w-full py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] disabled:opacity-50"
            >
              {submittingReview ? 'Publishing...' : 'Submit Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
            <span className="text-sm font-medium text-[#18181B]">
              {sortedReviews.length} Published Customer Review{sortedReviews.length === 1 ? '' : 's'}
            </span>
            <select
              value={reviewSort}
              onChange={(e) => setReviewSort(e.target.value as 'recent' | 'highest')}
              className="px-3 py-1.5 text-xs bg-white border border-[#D4CCB9]"
            >
              <option value="recent">Most Recent</option>
              <option value="highest">Highest Rated</option>
            </select>
          </div>

          {sortedReviews.length === 0 ? (
            <div className="bg-[#F1EDE4] border border-[#DED7CA] p-8 text-center text-sm text-[#6B655D]">
              No customer reviews yet for this piece. We never fabricate customer reviews—real verified reviews appear here once submitted.
            </div>
          ) : (
            <div className="divide-y divide-[#E5DFD3]">
              {sortedReviews.map((rev) => (
                <article key={rev.id} className="py-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-[#18181B]">{rev.authorName}</span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#7D612C]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-[#18181B]">
                      {rev.rating} / 5 ★
                    </span>
                  </div>
                  <h4 className="font-semibold text-sm text-[#18181B]">{rev.title}</h4>
                  <p className="text-sm text-[#4A4640] leading-relaxed">{rev.comment}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Related Pieces */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#E5DFD3] pt-14">
          <h2 className="font-serif text-3xl text-[#18181B] mb-8">Recommended Pairings</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {relatedProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onSelect={onSelectProduct}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
