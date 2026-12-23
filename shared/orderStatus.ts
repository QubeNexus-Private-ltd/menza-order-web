/**
 * Standardized Order & Kitchen Status Lifecycle shared by MenzaOrderAPP & menza-order-web.
 * Ensures terminal states (especially Cancelled / Rejected) are never masked by stale ranks.
 */

export const KITCHEN_PROGRESS_STATUSES = {
  Pending: {
    id: 1,
    statusCode: 'Pending',
    displayName: 'Pending Confirmation',
    displayOrder: 1,
    badgeColor: '#F59E0B',
    iconName: 'clock',
    description: 'Order placed by diner, pending cashier confirmation or online payment',
  },
  Confirmed: {
    id: 2,
    statusCode: 'Confirmed',
    displayName: 'Order Confirmed',
    displayOrder: 2,
    badgeColor: '#3B82F6',
    iconName: 'check-circle',
    description: 'Order accepted and queued on the Kitchen Display System (KDS)',
  },
  Preparing: {
    id: 3,
    statusCode: 'Preparing',
    displayName: 'In Preparation',
    displayOrder: 3,
    badgeColor: '#F97316',
    iconName: 'flame',
    description: 'Kitchen chef has started preparing the food',
  },
  Ready: {
    id: 4,
    statusCode: 'Ready',
    displayName: 'Ready to Serve',
    displayOrder: 4,
    badgeColor: '#10B981',
    iconName: 'bell',
    description: 'Cooking complete; plated and ready for pickup or delivery',
  },
  Served: {
    id: 5,
    statusCode: 'Served',
    displayName: 'Served / Delivered',
    displayOrder: 5,
    badgeColor: '#8B5CF6',
    iconName: 'utensils',
    description: 'Delivered or served to customer',
  },
} as const;

export const KITCHEN_PROGRESS_STEPS = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready',
  'Served',
] as const;

export const ORDER_STATUS_RANKS: Record<string, number> = {
  placed: 0,
  pending: 0,
  confirmed: 1,
  accepted: 1,
  preparing: 2,
  cooking: 2,
  in_preparation: 2,
  ready: 3,
  out_for_delivery: 4,
  dispatched: 4,
  served: 5,
  delivered: 5,
  picked_up: 5,
  completed: 5,
  settled: 5,
  cancelled: 99,
  canceled: 99,
  rejected: 99,
};

export function normalizeStatusKey(status?: string | null): string {
  return String(status || '').trim().toLowerCase();
}

export function isCancelledStatus(status?: string | null): boolean {
  const key = normalizeStatusKey(status);
  return key === 'cancelled' || key === 'canceled' || key === 'rejected';
}

export function isTerminalOrderStatus(status?: string | null): boolean {
  const key = normalizeStatusKey(status);
  return (
    key === 'cancelled' ||
    key === 'canceled' ||
    key === 'rejected' ||
    key === 'served' ||
    key === 'delivered' ||
    key === 'picked_up' ||
    key === 'completed' ||
    key === 'settled'
  );
}

export function getEffectiveOrderStatus(order: any): string {
  if (!order) return 'Pending';
  const orderSt = String(order.orderStatus || order.status || '').trim();
  const kitchenSt = String(order.kitchenStatus || order.kitchenOrderStatus || '').trim();

  if (isCancelledStatus(orderSt)) return 'Cancelled';
  if (isCancelledStatus(kitchenSt)) return 'Cancelled';

  const oRank = ORDER_STATUS_RANKS[normalizeStatusKey(orderSt)] ?? 0;
  const kRank = ORDER_STATUS_RANKS[normalizeStatusKey(kitchenSt)] ?? 0;

  if (kRank > oRank && kitchenSt) return kitchenSt;
  return orderSt || kitchenSt || 'Pending';
}

/**
 * Returns true if the incoming status should replace the previous cached status.
 * Always allows cancellations/rejections and terminal progression, while blocking stale regressions.
 */
export function shouldAcceptOrderStatusUpdate(
  prevStatus?: string | null,
  nextStatus?: string | null
): boolean {
  if (!nextStatus) return false;
  if (isCancelledStatus(nextStatus)) return true;
  if (isCancelledStatus(prevStatus)) return false;

  const prevRank = ORDER_STATUS_RANKS[normalizeStatusKey(prevStatus)] ?? 0;
  const nextRank = ORDER_STATUS_RANKS[normalizeStatusKey(nextStatus)] ?? 0;
  return nextRank >= prevRank;
}
