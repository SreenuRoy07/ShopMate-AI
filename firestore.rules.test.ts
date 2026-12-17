/**
 * Payload-First Security TDD Spec for ShopMate AI Firestore Rules.
 * Verifies the 12 adversarial "Dirty Dozen" payloads against the Eight Pillars invariants.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow field injection (isAdmin) on user profile create',
    collectionPath: '/users/user_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user_1', displayName: 'Test', accountStatus: 'active', isAdmin: true },
  },
  {
    id: 'DD-02',
    name: 'Cross-user PII read on users/{id}/private/info',
    collectionPath: '/users/victim_1/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Self-granted admin role in /adminRoles',
    collectionPath: '/adminRoles/user_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user_1', email: 'user1@example.com', role: 'super_admin' },
  },
  {
    id: 'DD-04',
    name: 'Forged userId on order creation',
    collectionPath: '/orders/order_forged',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'other_user', totalAmount: 2999 },
  },
  {
    id: 'DD-05',
    name: 'Negative totalAmount on order creation',
    collectionPath: '/orders/order_neg',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'user_1', totalAmount: -100, itemCount: 1 },
  },
  {
    id: 'DD-06',
    name: 'Reopening a Delivered order as customer',
    collectionPath: '/orders/order_delivered',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { orderStatus: 'Placed' },
  },
  {
    id: 'DD-07',
    name: 'Forged verifiedPurchase review without valid order',
    collectionPath: '/reviews/rev_fake',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { productId: 'prod_1', userId: 'user_1', orderId: 'nonexistent', verifiedPurchase: true },
  },
  {
    id: 'DD-08',
    name: 'Unscoped blanket list query on orders',
    collectionPath: '/orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Unverified email token claiming admin privilege',
    collectionPath: '/products/prod_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'ID poisoning with oversized invalid characters',
    collectionPath: `/orders/${'x'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Client-backdated createdAt timestamp',
    collectionPath: '/reviews/rev_backdate',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-12',
    name: 'Unbounded array (>15 items) in savedOutfits',
    collectionPath: '/savedOutfits/outfit_spam',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { productIds: Array.from({ length: 20 }, (_, i) => `p_${i}`) },
  },
];
