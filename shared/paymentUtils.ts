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
  hasGateway: boolean;
}

/**
 * Resolves allowed payment options dynamically from store config & order mode.
 * Replaces the old delivery-only hardcode so Dine-In ("pay from your seat") and Takeaway
 * can also pay online via UPI/Razorpay/Cashfree when configured.
 */
export function resolveStorePaymentCapabilities(
  catalog: any,
  storeOperatingStatus: any,
  gatewayConfig: any,
  orderTypeId: number,
  isTableOrder: boolean
): StorePaymentCapabilities {
  const isDelivery = !isTableOrder && orderTypeId === 3;
  const hasUpi = Boolean((catalog?.bankerUpiId || catalog?.upiId || '').trim());
  const hasRazorpay = Boolean(
    catalog?.isRazorpayEnabled ||
      catalog?.razorpay ||
      catalog?.razorpayKeyId ||
      gatewayConfig?.isRazorpay
  );
  const hasCashfree = Boolean(gatewayConfig?.isCashfree ?? true);
  const hasGateway = hasRazorpay || hasCashfree;

  const isPrepaidTable =
    Boolean(isTableOrder && (catalog?.dineInPaymentMode === 'PRE_PAID' || catalog?.isPrepaidDineIn));

  const allowCodForDelivery =
    catalog?.allowCashOnDelivery !== false &&
    storeOperatingStatus?.allowCashOnDelivery !== false;

  const requireOnlineForDelivery = Boolean(
    isDelivery &&
      (catalog?.isPaymentRequiredForDelivery ||
        storeOperatingStatus?.isPaymentRequiredForDelivery)
  );

  // Dine-In / Takeaway / Delivery all support Online Payment when gateway or UPI is configured
  const allowOnlinePayment = Boolean(hasGateway || hasUpi);

  const allowPayAtCounterOrCod = isDelivery
    ? allowCodForDelivery && !requireOnlineForDelivery
    : !isPrepaidTable;

  return {
    allowOnlinePayment,
    allowPayAtCounterOrCod,
    requireOnlinePayment: isDelivery ? requireOnlineForDelivery || !allowPayAtCounterOrCod : isPrepaidTable,
    hasDirectUpi: hasUpi,
    hasRazorpay,
    hasGateway,
  };
}
