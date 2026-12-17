# Security Specification — ShopMate AI

## 1. Data Invariants
1. **Owner Isolation (PII & Private State)**: `users/{userId}/private/{docId}`, `users/{userId}/addresses/{addressId}`, `carts/{userId}`, `wishlists/{userId}`, `conversations/{conversationId}`, and `savedOutfits/{outfitId}` are readable and writable exclusively by `request.auth.uid == userId` (or `isAdmin()` where operationally required for support/orders).
2. **No Self-Assigned Privileges**: A customer cannot create or mutate `adminRoles/{userId}` or elevate `accountStatus` or `role`. Only `isAdmin()` (backed by verified bootstrapped admin email `sreenuroy6@gmail.com` or an existing `adminRoles/{uid}` document) may write `adminRoles`, `products`, `categories`, `brands`, `coupons`, `banners`, and `inventory`.
3. **Order & Payment Integrity**: Orders must reference `userId == request.auth.uid`, enforce positive `totalAmount` and `itemCount`, preserve `createdAt` and `userId` immutability, and lock terminal statuses (`Delivered`, `Cancelled`, `Refunded`) from customer tampering.
4. **Master Gate on Subcollections**: `orders/{orderId}/items/{itemId}` and `conversations/{conversationId}/messages/{messageId}` fetch their parent document via `get()` to verify ownership synchronously.
5. **Temporal Integrity & Strict Schema Keys**: Every document create validates `createdAt == request.time`, `updatedAt == request.time`, `keys().hasAll(...)`, `keys().hasOnly(...)`, and bounded string/array sizes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Ghost Field Shadow Write on User Profile**: `{ uid: "u1", displayName: "A", accountStatus: "active", isAdmin: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }` -> Rejected by `keys().hasOnly(...)`.
2. **Cross-User PII Read**: Authenticated `u2` attempting `get(/users/u1/private/info)` -> Rejected by `isOwner(userId) || isAdmin()`.
3. **Self-Granted Admin Role**: Authenticated `u1` creating `/adminRoles/u1` with `{ uid: "u1", email: "u1@x.com", role: "super_admin" }` -> Rejected by `isAdmin()`.
4. **Forged Order Owner**: Authenticated `u1` creating `/orders/ord1` with `userId: "u2"` -> Rejected by `incoming().userId == request.auth.uid`.
5. **Negative Order Total**: Authenticated `u1` creating `/orders/ord2` with `totalAmount: -500` -> Rejected by `incoming().totalAmount > 0`.
6. **Terminal Order Reopen**: Authenticated `u1` updating `/orders/ord_delivered` from `orderStatus: "Delivered"` to `"Placed"` -> Rejected by terminal state lock.
7. **Unverified Verified-Purchase Review**: Authenticated `u1` creating `/reviews/r1` with `verifiedPurchase: true` and nonexistent `orderId: "fake_order"` -> Rejected by `get(/orders/fake_order)` check.
8. **Blanket List Scrape on Orders**: Authenticated `u1` querying `/orders` without `where('userId', '==', 'u1')` -> Rejected by `allow list: if isSignedIn() && (resource.data.userId == request.auth.uid || isAdmin())`.
9. **Spoofed Unverified Admin Email**: Unverified token (`email_verified: false`) matching admin email -> Rejected by `request.auth.token.email_verified == true`.
10. **ID Poisoning**: Creating `/orders/<2000-char-id>` -> Rejected by `isValidId(orderId)` (`size() <= 128 && matches('^[a-zA-Z0-9_\\-]+$')`).
11. **Backdated Timestamp**: Creating `/reviews/r2` with client-supplied `createdAt: "2020-01-01"` -> Rejected by `incoming().createdAt == request.time`.
12. **Unbounded Array Denial-of-Wallet**: Creating `/savedOutfits/o1` with 100 `productIds` -> Rejected by `data.productIds.size() <= 15`.
