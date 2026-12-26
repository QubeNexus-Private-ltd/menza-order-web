/**
 * Shared Payment Status Verification & Store Payment Capability helpers.
 * Prevents unverified Cashfree/Razorpay redirects from falsely marking orders as Paid
 * and unlocks seat-side online UPI/Gateway payments for Dine-In & Takeaway when enabled.
 */

export const CASHFREE_PAID_STATUSES = [
  'PAID',
  'SUCCESS',
  'COMPLETED',
  'CAPTURED',
  'CHARGED',
] as const;

export const CASHFREE_FAILED_STATUSES = [
  'FAILED',
  'CANCELLED',
  'USER_DROPPED',
  'EXPIRED',
  'VOID',
  'TERMINATED',
] as const;

export function normalizeGatewayStatus(raw: any): string {
  return String(
    raw?.orderStatus ||
      raw?.order_status ||
      raw?.paymentStatus ||
      raw?.status ||
      raw?.data?.orderStatus ||
      raw?.data?.order_status ||
      raw?.data?.status ||
      ''
  )
    .trim()
    .toUpperCase();
}

export function isCashfreeStatusPaid(rawOrStatus: any): boolean {
  const st =
    typeof rawOrStatus === 'string'
      ? rawOrStatus.trim().toUpperCase()
      : normalizeGatewayStatus(rawOrStatus);
  return (CASHFREE_PAID_STATUSES as readonly string[]).includes(st);
}

export function isCashfreeStatusFailed(rawOrStatus: any): boolean {
  const st =
    typeof rawOrStatus === 'string'
      ? rawOrStatus.trim().toUpperCase()
      : normalizeGatewayStatus(rawOrStatus);
  return (CASHFREE_FAILED_STATUSES as readonly string[]).includes(st);
}

export interface StorePaymentCapabilities {
  allowOnlinePayment: boolean;
  allowPayAtCounterOrCod: boolean;
  requireOnlinePayment: boolean;
  hasDirectUpi: boolean;
  hasRazorpay: boolean;
  isRazorpayOAuthConnected: boolean;
  razorpayAccountId: string | null;
  hasGateway: boolean;
  onlinePaymentUnavailableReason?: string | null;
}

/**
 * Resolves allowed payment options dynamically from store config & order mode.
 * In Direct B2B SaaS mode, strictly gates online checkout on the store's connected
 * Razorpay OAuth account so customer funds settle directly to the restaurant.
 */
export function resolveStorePaymentCapabilities(
  catalog: any,
  storeOperatingStatus: any,
  gatewayConfig: any,
  orderTypeId: number,
  isTableOrder: boolean,
  directSaasMode: boolean = true
): StorePaymentCapabilities {
  const isDelivery = !isTableOrder && orderTypeId === 3;
  const isSelfPickup = !isTableOrder && orderTypeId === 2;
  const isOnlinePrepaidMode = isDelivery || isSelfPickup;
  const hasUpi = Boolean((catalog?.bankerUpiId || catalog?.upiId || '').trim());
  const isRazorpayOAuthConnected = Boolean(
    catalog?.isRazorpayOAuthConnected ||
      (catalog?.razorpayAccountId && catalog?.razorpayKeyId)
  );
  const hasRazorpay = directSaasMode
    ? isRazorpayOAuthConnected
    : Boolean(
        isRazorpayOAuthConnected ||
          catalog?.isRazorpayEnabled ||
          catalog?.razorpay ||
          catalog?.razorpayKeyId ||
          gatewayConfig?.isRazorpay
      );
  const hasCashfree = directSaasMode ? false : Boolean(gatewayConfig?.isCashfree ?? true);
  const hasGateway = hasRazorpay || hasCashfree;

  // Business policy:
  // - Home Delivery (3) & Self-Pickup (2): Pay Online ONLY.
  // - Dine-In (1 / table order) & Counter (4): Pay Online via Razorpay (when connected) alongside Pay at Counter.
  const allowOnlinePayment = directSaasMode
    ? isRazorpayOAuthConnected
    : Boolean(hasGateway || hasUpi);
  const allowPayAtCounterOrCod = !isOnlinePrepaidMode;
  const onlinePaymentUnavailableReason =
    isOnlinePrepaidMode && !allowOnlinePayment
      ? 'This restaurant has not connected online payments yet. Please choose Dine-In / Counter ordering or contact the restaurant.'
      : null;

  return {
    allowOnlinePayment,
    allowPayAtCounterOrCod,
    requireOnlinePayment: isOnlinePrepaidMode,
    hasDirectUpi: hasUpi,
    hasRazorpay,
    isRazorpayOAuthConnected,
    razorpayAccountId: catalog?.razorpayAccountId || null,
    hasGateway,
    onlinePaymentUnavailableReason,
  };
}
