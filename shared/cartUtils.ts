/**
 * Shared Cart Helpers implementing Single-Store Active Cart rules,
 * variant/modifier-aware cart keys, and consistent fee/minimum-order calculations.
 */

export interface CartConflictResult {
  hasConflict: boolean;
  existingRestaurantId: number | null;
  existingRestaurantName?: string;
}

export interface CartRestaurantSwitchResult {
  shouldReset: boolean;
  existingRestaurantId: number | null;
  existingRestaurantName?: string;
  targetRestaurantId: number | null;
}

/**
 * Resolves the authoritative restaurant ID currently bound to a cart.
 * Checks cart.restaurantId first, then falls back to the first item with a positive restaurantId.
 */
export function getCartRestaurantId(cart: any): number | null {
  if (!cart) return null;
  const directId = Number(cart.restaurantId ?? 0);
  if (Number.isFinite(directId) && directId > 0) return directId;

  const items = Array.isArray(cart.items) ? cart.items : [];
  const itemRestId = Number(items.find((i: any) => Number(i?.restaurantId ?? 0) > 0)?.restaurantId ?? 0);
  return Number.isFinite(itemRestId) && itemRestId > 0 ? itemRestId : null;
}

/**
 * Central single-restaurant-per-cart policy evaluator.
 * Returns shouldReset=true whenever the cart belongs to a different restaurant —
 * even if items are already empty but stale restaurant metadata (GST, discounts, fees) remains.
 */
export function resolveCartRestaurantSwitch(
  cart: any,
  targetRestaurantId: number | null | undefined
): CartRestaurantSwitchResult {
  const targetId = Number(targetRestaurantId ?? 0);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    return {
      shouldReset: false,
      existingRestaurantId: getCartRestaurantId(cart),
      existingRestaurantName: cart?.restaurantName || undefined,
      targetRestaurantId: null,
    };
  }

  const items = Array.isArray(cart?.items) ? cart.items : [];
  const itemConflict = checkCartStoreConflict(items, targetId, cart?.restaurantName);
  if (itemConflict.hasConflict) {
    return {
      shouldReset: true,
      existingRestaurantId: itemConflict.existingRestaurantId,
      existingRestaurantName: itemConflict.existingRestaurantName || cart?.restaurantName || undefined,
      targetRestaurantId: targetId,
    };
  }

  const existingCartRestId = getCartRestaurantId(cart);
  const hasStaleMetadata =
    Boolean(cart?.restaurantName) ||
    Boolean(cart?.gstNumber) ||
    Number(cart?.discountAmount ?? 0) > 0 ||
    Number(cart?.deliveryFee ?? 0) > 0 ||
    Number(cart?.platformFee ?? 0) > 0 ||
    Number(cart?.totalAmount ?? 0) > 0 ||
    items.length > 0;

  if (existingCartRestId !== null && existingCartRestId !== targetId) {
    return {
      shouldReset: true,
      existingRestaurantId: existingCartRestId,
      existingRestaurantName:
        items.find((i: any) => i?.restaurantName)?.restaurantName ||
        cart?.restaurantName ||
        undefined,
      targetRestaurantId: targetId,
    };
  }

  // Legacy edge case: cart had stale fees/GST/discounts with no restaurantId
  if (existingCartRestId === null && items.length === 0 && hasStaleMetadata) {
    return {
      shouldReset: true,
      existingRestaurantId: null,
      existingRestaurantName: cart?.restaurantName || undefined,
      targetRestaurantId: targetId,
    };
  }

  return {
    shouldReset: false,
    existingRestaurantId: existingCartRestId,
    existingRestaurantName: cart?.restaurantName || undefined,
    targetRestaurantId: targetId,
  };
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
  const candidates = [
    item?.variantPrice,
    item?.price,
    item?.unitPrice,
    item?.amount,
  ];
  const base =
    candidates
      .map((v) => Number(v ?? 0))
      .find((v) => Number.isFinite(v) && v > 0) ?? 0;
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

const INDIAN_STATE_NAME_TO_CODE: Record<string, string> = {
  'JAMMU AND KASHMIR': '01',
  'HIMACHAL PRADESH': '02',
  PUNJAB: '03',
  CHANDIGARH: '04',
  UTTARAKHAND: '05',
  HARYANA: '06',
  DELHI: '07',
  'NCT OF DELHI': '07',
  'NEW DELHI': '07',
  RAJASTHAN: '08',
  'UTTAR PRADESH': '09',
  UP: '09',
  BIHAR: '10',
  SIKKIM: '11',
  'ARUNACHAL PRADESH': '12',
  NAGALAND: '13',
  MANIPUR: '14',
  MIZORAM: '15',
  TRIPURA: '16',
  MEGHALAYA: '17',
  ASSAM: '18',
  'WEST BENGAL': '19',
  WB: '19',
  JHARKHAND: '20',
  ODISHA: '21',
  ORISSA: '21',
  CHHATTISGARH: '22',
  'MADHYA PRADESH': '23',
  MP: '23',
  GUJARAT: '24',
  MAHARASHTRA: '27',
  MH: '27',
  'ANDHRA PRADESH': '37',
  KARNATAKA: '29',
  KA: '29',
  GOA: '30',
  KERALA: '32',
  KL: '32',
  'TAMIL NADU': '33',
  TN: '33',
  PUDUCHERRY: '34',
  TELANGANA: '36',
  TS: '36',
  LADAKH: '38',
};

export function resolveIndianStateCode(
  stateOrCode?: string | null,
  fallbackGstNumber?: string | null
): string | null {
  if (stateOrCode && typeof stateOrCode === 'string') {
    const trimmed = stateOrCode.trim();
    if (/^\d{2}$/.test(trimmed)) return trimmed;
    const numeric = Number(trimmed);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 38) {
      return String(numeric).padStart(2, '0');
    }
    const upper = trimmed.toUpperCase();
    if (INDIAN_STATE_NAME_TO_CODE[upper]) return INDIAN_STATE_NAME_TO_CODE[upper];
    for (const [k, v] of Object.entries(INDIAN_STATE_NAME_TO_CODE)) {
      if (upper.includes(k)) return v;
    }
  }
  if (fallbackGstNumber && typeof fallbackGstNumber === 'string') {
    const gst = fallbackGstNumber.trim();
    if (/^\d{2}/.test(gst)) return gst.slice(0, 2);
  }
  return null;
}

export interface ExclusiveGstSplit {
  baseAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstPercentage: number;
}

export function calculateExclusiveGstSplit(
  baseAmount: number,
  gstPercentage: number,
  isInterState = false
): ExclusiveGstSplit {
  const cleanBase = Math.max(0, Math.round(Number(baseAmount || 0) * 100) / 100);
  const pct = Math.max(0, Number(gstPercentage || 0));
  if (cleanBase <= 0 || pct <= 0) {
    return { baseAmount: cleanBase, taxAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, gstPercentage: pct };
  }
  const taxAmount = Math.round(((cleanBase * pct) / 100) * 100) / 100;
  if (isInterState) {
    return { baseAmount: cleanBase, taxAmount, cgstAmount: 0, sgstAmount: 0, igstAmount: taxAmount, gstPercentage: pct };
  }
  const cgstAmount = Math.round((taxAmount / 2) * 100) / 100;
  const sgstAmount = Math.round((taxAmount - cgstAmount) * 100) / 100;
  return { baseAmount: cleanBase, taxAmount, cgstAmount, sgstAmount, igstAmount: 0, gstPercentage: pct };
}

export interface CartPricingOptions {
  serviceability?: any;
  useApiDeliveryFeeOnly?: boolean;
  customerState?: string | null;
  customerStateCode?: string | null;
  envConfig?: {
    DIRECT_SAAS_MODE?: boolean;
    CHARGE_ECO_FOOD_GST_UNREGISTERED?: boolean;
    ECO_FOOD_CGST_PCT?: number;
    ECO_FOOD_SGST_PCT?: number;
    DELIVERY_FEE_GST_PCT?: number;
    PLATFORM_FEE_AMOUNT?: number;
    PLATFORM_FEE_GST_PCT?: number;
    PLATFORM_STATE_CODE?: string;
    PLATFORM_LEGAL_NAME?: string;
    PLATFORM_GSTIN?: string;
    PLATFORM_STATE_NAME?: string;
    PLATFORM_ADDRESS?: string;
  };
}

export interface CartPricingSummary {
  itemCount: number;
  subTotal: number;
  deliveryFee: number;
  deliveryGstAmount: number;
  deliveryCgstAmount: number;
  deliverySgstAmount: number;
  deliveryIgstAmount: number;
  deliveryGstPercentage: number;
  platformFee: number;
  platformFeeGstAmount: number;
  platformFeeCgstAmount: number;
  platformFeeSgstAmount: number;
  platformFeeIgstAmount: number;
  platformFeeGstPercentage: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cgstPercentage: number;
  sgstPercentage: number;
  hasRegisteredRestaurantGst: boolean;
  isEcoSection95: boolean;
  chargeEcoFoodGstOnUnregisteredDelivery: boolean;
  isInterState: boolean;
  placeOfSupplyStateCode: string | null;
  collectorType: 'PLATFORM_ECO' | 'RESTAURANT_DIRECT';
  totalTaxAmount: number;
  discountAmount: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
  freeDeliveryAbove: number;
  amountToFreeDelivery: number;
  minDeliveryOrderAmount: number;
  shortfallForMinOrder: number;
}

/**
 * Formats a signed round-off amount consistently (e.g. "+₹0.40", "-₹0.25", "₹0.00").
 */
export function formatRoundOff(roundOff: number): string {
  const val = Number((Number(roundOff) || 0).toFixed(2));
  if (val > 0) return `+₹${val.toFixed(2)}`;
  if (val < 0) return `-₹${Math.abs(val).toFixed(2)}`;
  return '₹0.00';
}

export function calculateCartPricingSummary(
  cartItems: any[],
  catalog: any,
  orderTypeId: number,
  isTableOrder: boolean,
  discountAmount = 0,
  overrideDeliveryFee?: number | null,
  options?: CartPricingOptions
): CartPricingSummary {
  const items = Array.isArray(cartItems) ? cartItems : [];
  const itemCount = items.reduce((s, it) => s + Number(it?.quantity || 0), 0);
  const subTotal = items.reduce(
    (s, it) => s + getItemEffectiveUnitPrice(it) * Number(it?.quantity || 0),
    0
  );

  const isDelivery = !isTableOrder && orderTypeId === 3;
  const isSelfPickup = !isTableOrder && orderTypeId === 2;
  const isPlatformBilledOrder = isDelivery || isSelfPickup;
  const svc = options?.serviceability;
  const envCfg = options?.envConfig;

  const freeDeliveryAbove = Number(catalog?.freeDeliveryAbove ?? 0);
  const useApiOnly = Boolean(options?.useApiDeliveryFeeOnly);
  const baseDeliveryFee = useApiOnly
    ? svc
      ? Number(overrideDeliveryFee ?? svc.deliveryFee ?? 0)
      : 0
    : overrideDeliveryFee !== undefined && overrideDeliveryFee !== null
    ? Number(overrideDeliveryFee)
    : svc?.deliveryFee !== undefined && svc?.deliveryFee !== null
    ? Number(svc.deliveryFee)
    : Number(catalog?.deliveryFee ?? 0);

  const safeDiscount = Math.min(subTotal, Math.max(0, Number(discountAmount || 0)));
  const taxableBase = Math.max(0, subTotal - safeDiscount);

  const qualifiedForFreeDelivery =
    isDelivery && freeDeliveryAbove > 0 && subTotal >= freeDeliveryAbove;

  const deliveryFee =
    !isDelivery || items.length === 0 || qualifiedForFreeDelivery ? 0 : Math.max(0, baseDeliveryFee);
  const amountToFreeDelivery =
    isDelivery && freeDeliveryAbove > 0 && subTotal < freeDeliveryAbove
      ? Number((freeDeliveryAbove - subTotal).toFixed(2))
      : 0;

  const minDeliveryOrderAmount = Number(
    svc?.minDeliveryOrderAmount ?? catalog?.minDeliveryOrderAmount ?? 0
  );
  const shortfallForMinOrder =
    isDelivery && minDeliveryOrderAmount > 0 && subTotal < minDeliveryOrderAmount
      ? Number((minDeliveryOrderAmount - subTotal).toFixed(2))
      : 0;

  const cleanRestaurantGst = typeof catalog?.gstNumber === 'string' ? catalog.gstNumber.trim() : '';
  const hasRegisteredRestaurantGst = Boolean(cleanRestaurantGst);

  const isDirectSaasMode = envCfg?.DIRECT_SAAS_MODE !== false;

  // Food GST is strictly applied only if the restaurant has a GSTNumber.
  const chargeEcoFoodGstOnUnregisteredDelivery = false;

  // Every invoice/bill is issued directly by the respective restaurant.
  const isEcoSection95 = false;
  let cgstPercentage = 0;
  let sgstPercentage = 0;

  if (hasRegisteredRestaurantGst) {
    cgstPercentage = Number(catalog?.cgstPercentage ?? 2.5);
    sgstPercentage = Number(catalog?.sgstPercentage ?? 2.5);
  }

  const cgstAmount = Number(((taxableBase * cgstPercentage) / 100).toFixed(2));
  const sgstAmount = Number(((taxableBase * sgstPercentage) / 100).toFixed(2));
  const taxAmount = Number((cgstAmount + sgstAmount).toFixed(2));

  const restaurantStateCode = resolveIndianStateCode(
    catalog?.state || catalog?.stateName,
    cleanRestaurantGst || null
  );
  const supplierStateCode =
    restaurantStateCode ||
    String(svc?.platformStateCode ?? catalog?.platformStateCode ?? envCfg?.PLATFORM_STATE_CODE ?? '23').trim();

  const placeOfSupplyStateCode = isDelivery
    ? svc?.placeOfSupplyStateCode ||
      resolveIndianStateCode(
        options?.customerStateCode || options?.customerState || catalog?.state || catalog?.stateName,
        cleanRestaurantGst || null
      )
    : restaurantStateCode ||
      resolveIndianStateCode(
        options?.customerStateCode || options?.customerState,
        cleanRestaurantGst || null
      );

  const isInterState =
    isDelivery && typeof svc?.isInterState === 'boolean'
      ? svc.isInterState
      : Boolean(
          placeOfSupplyStateCode &&
            supplierStateCode &&
            placeOfSupplyStateCode !== supplierStateCode
        );

  const deliveryGstPercentage =
    isDelivery && hasRegisteredRestaurantGst
      ? Number(
          svc?.deliveryGstPercentage ??
            catalog?.deliveryFeeGstPercentage ??
            envCfg?.DELIVERY_FEE_GST_PCT ??
            18
        )
      : 0;

  const deliverySplit =
    isDelivery && deliveryFee > 0 && deliveryGstPercentage > 0
      ? svc?.deliveryGstAmount !== undefined &&
        svc?.deliveryGstAmount !== null &&
        Number(svc?.deliveryFee ?? 0) === deliveryFee &&
        Number(svc?.deliveryGstPercentage ?? deliveryGstPercentage) === deliveryGstPercentage
        ? {
            baseAmount: deliveryFee,
            taxAmount: Number(svc.deliveryGstAmount),
            cgstAmount: Number(svc.deliveryCgstAmount ?? 0),
            sgstAmount: Number(svc.deliverySgstAmount ?? 0),
            igstAmount: Number(svc.deliveryIgstAmount ?? 0),
            gstPercentage: deliveryGstPercentage,
          }
        : calculateExclusiveGstSplit(deliveryFee, deliveryGstPercentage, isInterState)
      : { baseAmount: 0, taxAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, gstPercentage: 0 };

  // Platform convenience fee removed.
  const platformFee = 0;
  const platformSplit = {
    baseAmount: 0,
    taxAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    gstPercentage: 0,
  };

  const totalTaxAmount = Number(
    (taxAmount + deliverySplit.taxAmount + platformSplit.taxAmount).toFixed(2)
  );

  const rawTotal = Number(
    Math.max(
      0,
      taxableBase +
        taxAmount +
        deliveryFee +
        deliverySplit.taxAmount +
        platformFee +
        platformSplit.taxAmount
    ).toFixed(2)
  );
  // Nearest ₹1 half-up rounding matching C# MidpointRounding.AwayFromZero
  const grandTotal = Math.floor(rawTotal + 0.5 + 1e-9);
  const roundOff = Number((grandTotal - rawTotal).toFixed(2));

  return {
    itemCount,
    subTotal: Number(subTotal.toFixed(2)),
    deliveryFee: Number(deliveryFee.toFixed(2)),
    deliveryGstAmount: Number(deliverySplit.taxAmount.toFixed(2)),
    deliveryCgstAmount: Number(deliverySplit.cgstAmount.toFixed(2)),
    deliverySgstAmount: Number(deliverySplit.sgstAmount.toFixed(2)),
    deliveryIgstAmount: Number(deliverySplit.igstAmount.toFixed(2)),
    deliveryGstPercentage: deliveryFee > 0 ? deliverySplit.gstPercentage : 0,
    platformFee: Number(platformFee.toFixed(2)),
    platformFeeGstAmount: Number(platformSplit.taxAmount.toFixed(2)),
    platformFeeCgstAmount: Number(platformSplit.cgstAmount.toFixed(2)),
    platformFeeSgstAmount: Number(platformSplit.sgstAmount.toFixed(2)),
    platformFeeIgstAmount: Number(platformSplit.igstAmount.toFixed(2)),
    platformFeeGstPercentage: platformFee > 0 ? platformSplit.gstPercentage : 0,
    taxAmount,
    cgstAmount,
    sgstAmount,
    cgstPercentage,
    sgstPercentage,
    hasRegisteredRestaurantGst,
    isEcoSection95,
    chargeEcoFoodGstOnUnregisteredDelivery,
    isInterState,
    placeOfSupplyStateCode: placeOfSupplyStateCode || null,
    collectorType: 'RESTAURANT_DIRECT',
    totalTaxAmount,
    discountAmount: Number(safeDiscount.toFixed(2)),
    rawTotal,
    roundOff,
    grandTotal,
    freeDeliveryAbove,
    amountToFreeDelivery,
    minDeliveryOrderAmount,
    shortfallForMinOrder,
  };
}
