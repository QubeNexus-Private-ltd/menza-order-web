/**
 * Shared Cart Helpers implementing Single-Store Active Cart rules,
 * variant/modifier-aware cart keys, and consistent fee/minimum-order calculations.
 */

export interface CartConflictResult {
  hasConflict: boolean;
  existingRestaurantId: number | null;
  existingRestaurantName?: string;
}

export function getCartLineKey(item: {
  itemId?: number;
  id?: number;
  variantId?: number | string | null;
  variantName?: string | null;
  modifiers?: Array<{ id?: number | string; modifierId?: number | string; name?: string; modifierName?: string }>;
  cookingInstruction?: string | null;
}): string {
  const baseId = Number(item.itemId ?? item.id ?? 0);
  const variant = item.variantId ? `v:${item.variantId}` : item.variantName ? `vn:${item.variantName}` : '';
  const mods = Array.isArray(item.modifiers) && item.modifiers.length > 0
    ? 'm:' +
      item.modifiers
        .map((m) => String(m.modifierId ?? m.id ?? m.modifierName ?? m.name ?? ''))
        .sort()
        .join(',')
    : '';
  const note = (item.cookingInstruction || '').trim() ? `n:${(item.cookingInstruction || '').trim().toLowerCase()}` : '';
  return [baseId, variant, mods, note].filter(Boolean).join('|');
}

export function getItemEffectiveUnitPrice(item: any): number {
  const base = Number(item?.variantPrice ?? item?.price ?? item?.amount ?? item?.unitPrice ?? 0);
  const modsTotal = Array.isArray(item?.modifiers)
    ? item.modifiers.reduce((sum: number, m: any) => sum + Number(m?.extraPrice ?? m?.price ?? 0), 0)
    : 0;
  return Math.max(0, base + modsTotal);
}

/**
 * Enforces the Single-Store Active Cart rule across cold starts and navigation changes.
 */
export function checkCartStoreConflict(
  cartItems: any[],
  targetRestaurantId: number | null | undefined,
  existingCartRestaurantName?: string
): CartConflictResult {
  if (!Array.isArray(cartItems) || cartItems.length === 0 || !targetRestaurantId) {
    return { hasConflict: false, existingRestaurantId: null };
  }

  const firstRestId = Number(
    cartItems.find((i) => i?.restaurantId)?.restaurantId || 0
  );

  if (firstRestId > 0 && Number(targetRestaurantId) > 0 && firstRestId !== Number(targetRestaurantId)) {
    return {
      hasConflict: true,
      existingRestaurantId: firstRestId,
      existingRestaurantName:
        cartItems[0]?.restaurantName || existingCartRestaurantName || 'another restaurant',
    };
  }

  return { hasConflict: false, existingRestaurantId: firstRestId || null };
}

export interface CartPricingSummary {
  itemCount: number;
  subTotal: number;
  deliveryFee: number;
  platformFee: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  discountAmount: number;
  grandTotal: number;
  freeDeliveryAbove: number;
  amountToFreeDelivery: number;
  minDeliveryOrderAmount: number;
  shortfallForMinOrder: number;
}

export function calculateCartPricingSummary(
  cartItems: any[],
  catalog: any,
  orderTypeId: number,
  isTableOrder: boolean,
  discountAmount = 0,
  overrideDeliveryFee?: number | null
): CartPricingSummary {
  const items = Array.isArray(cartItems) ? cartItems : [];
  const itemCount = items.reduce((s, it) => s + Number(it?.quantity || 0), 0);
  const subTotal = items.reduce(
    (s, it) => s + getItemEffectiveUnitPrice(it) * Number(it?.quantity || 0),
    0
  );

  const isDelivery = !isTableOrder && orderTypeId === 3;
  const freeDeliveryAbove = Number(catalog?.freeDeliveryAbove ?? 0);
  const baseDeliveryFee =
    overrideDeliveryFee !== undefined && overrideDeliveryFee !== null
      ? Number(overrideDeliveryFee)
      : Number(catalog?.deliveryFee ?? 0);

  const qualifiedForFreeDelivery =
    isDelivery && freeDeliveryAbove > 0 && subTotal >= freeDeliveryAbove;

  const deliveryFee = !isDelivery || items.length === 0 || qualifiedForFreeDelivery ? 0 : baseDeliveryFee;
  const amountToFreeDelivery =
    isDelivery && freeDeliveryAbove > 0 && subTotal < freeDeliveryAbove
      ? Number((freeDeliveryAbove - subTotal).toFixed(2))
      : 0;

  const minDeliveryOrderAmount = Number(catalog?.minDeliveryOrderAmount ?? 0);
  const shortfallForMinOrder =
    isDelivery && minDeliveryOrderAmount > 0 && subTotal < minDeliveryOrderAmount
      ? Number((minDeliveryOrderAmount - subTotal).toFixed(2))
      : 0;

  const hasGst = Boolean((catalog?.gstNumber || '').trim());
  const cgstPct = hasGst ? Number(catalog?.cgstPercentage ?? 0) : 0;
  const sgstPct = hasGst ? Number(catalog?.sgstPercentage ?? 0) : 0;
  const taxableBase = Math.max(0, subTotal - discountAmount);
  const cgstAmount = Number(((taxableBase * cgstPct) / 100).toFixed(2));
  const sgstAmount = Number(((taxableBase * sgstPct) / 100).toFixed(2));
  const taxAmount = Number((cgstAmount + sgstAmount).toFixed(2));

  const platformFee = isDelivery && items.length > 0 ? Number(catalog?.platformFee ?? 0) : 0;
  const safeDiscount = Math.min(subTotal, Math.max(0, Number(discountAmount || 0)));
  const grandTotal = Number(
    Math.max(0, taxableBase + taxAmount + deliveryFee + platformFee).toFixed(2)
  );

  return {
    itemCount,
    subTotal: Number(subTotal.toFixed(2)),
    deliveryFee: Number(deliveryFee.toFixed(2)),
    platformFee: Number(platformFee.toFixed(2)),
    taxAmount,
    cgstAmount,
    sgstAmount,
    discountAmount: safeDiscount,
    grandTotal,
    freeDeliveryAbove,
    amountToFreeDelivery,
    minDeliveryOrderAmount,
    shortfallForMinOrder,
  };
}
