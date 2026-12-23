import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Sparkles, Utensils } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import DishDetailModal from './DishDetailModal';
import { MenuItem } from '../types';
import * as api from '../services/api';

export type SuggestionTone = 'green' | 'warm' | 'amber';

export interface CartSuggestionItem {
  item: MenuItem;
  itemId: number;
  reasonTag: string;
  reasonTone: SuggestionTone;
}

interface BuildSuggestionsParams {
  cartItems: any[];
  catalog: any;
  shortfallForMinOrder?: number;
  amountToFreeDelivery?: number;
  maxItems?: number;
}

const COMPLEMENT_KEYWORDS =
  /drink|bev|juice|shake|coffee|tea|lassi|mocktail|soda|water|bread|roti|naan|kulcha|paratha|raita|salad|papad|dip|chutney|side|starter|appetizer|snack|dessert|sweet|ice|brownie|cake|combo/i;
const MAIN_KEYWORDS =
  /main|curry|gravy|biryani|pulao|rice|thali|pizza|burger|pasta|noodle|bowl|platter|meal/i;

function getItemPrice(item: any): number {
  return Number(item?.price ?? item?.amount ?? item?.unitPrice ?? 0);
}

/**
 * Builds a prioritized, deduplicated suggestion list combining:
 * 1. Delivery / Free-delivery shortfall fillers
 * 2. Same-category dishes not yet in the bag
 * 3. Complementary "complete your meal" items
 */
export function buildCartSuggestions({
  cartItems,
  catalog,
  shortfallForMinOrder = 0,
  amountToFreeDelivery = 0,
  maxItems = 10,
}: BuildSuggestionsParams): CartSuggestionItem[] {
  const catalogItems: MenuItem[] = Array.isArray(catalog?.items) ? catalog.items : [];
  if (cartItems.length === 0 || catalogItems.length === 0) {
    return [];
  }

  const cartItemIds = new Set<number>(
    cartItems.map((it) => Number(it?.itemId ?? it?.id ?? 0)).filter((id) => id > 0)
  );

  // Build category lookups so persisted cart lines lacking categoryId still resolve cleanly
  const catNameById = new Map<string, string>();
  const catalogCategories = Array.isArray(catalog?.categories) ? catalog.categories : [];
  for (const cat of catalogCategories) {
    const cid = String(cat?.categoryId ?? cat?.id ?? '').trim();
    const cname = String(cat?.categoryName ?? cat?.name ?? '').trim();
    if (cid && cname) catNameById.set(cid, cname);
  }
  const catalogItemById = new Map<number, MenuItem>();
  for (const ci of catalogItems) {
    const id = Number(ci?.itemId ?? ci?.id ?? 0);
    if (id > 0) catalogItemById.set(id, ci);
    const cid = String(ci?.categoryId ?? '').trim();
    const cname = String(ci?.categoryName ?? '').trim();
    if (cid && cname && !catNameById.has(cid)) {
      catNameById.set(cid, cname);
    }
  }

  const cartCatIds = new Set<string>();
  const cartCatNamesLower = new Set<string>();
  let hasComplementCategoryInCart = false;

  for (const ci of cartItems) {
    const id = Number(ci?.itemId ?? ci?.id ?? 0);
    const ref = id > 0 ? catalogItemById.get(id) : undefined;
    const cid = String(ci?.categoryId ?? ref?.categoryId ?? '').trim();
    const rawName = String(ci?.categoryName ?? ref?.categoryName ?? (cid ? catNameById.get(cid) : '') ?? '').trim();
    if (cid) cartCatIds.add(cid);
    if (rawName) {
      cartCatNamesLower.add(rawName.toLowerCase());
      if (COMPLEMENT_KEYWORDS.test(rawName)) {
        hasComplementCategoryInCart = true;
      }
    }
  }

  const allAvailable = catalogItems.filter((it) => {
    const id = Number(it?.itemId ?? it?.id ?? 0);
    return id > 0 && !cartItemIds.has(id) && it?.isAvailable !== false;
  });
  if (allAvailable.length === 0) {
    return [];
  }

  // Respect pure-Veg carts cleanly
  const isPureVegCart = cartItems.every((c) => api.normalizeItemVegFlag(c));
  const vegCandidates = isPureVegCart
    ? allAvailable.filter((it) => api.normalizeItemVegFlag(it))
    : allAvailable;
  const pool = vegCandidates.length > 0 ? vegCandidates : allAvailable;

  const pickedIds = new Set<number>();
  const results: CartSuggestionItem[] = [];

  const pushUnique = (item: MenuItem, reasonTag: string, reasonTone: SuggestionTone) => {
    const id = Number(item?.itemId ?? item?.id ?? 0);
    if (id <= 0 || pickedIds.has(id) || results.length >= maxItems) return false;
    pickedIds.add(id);
    results.push({ item, itemId: id, reasonTag, reasonTone });
    return true;
  };

  // 1. Shortfall Fillers (Minimum Delivery Order or Free Delivery threshold)
  const targetShortfall = shortfallForMinOrder > 0 ? shortfallForMinOrder : amountToFreeDelivery;
  if (targetShortfall > 0) {
    const fillerLabel = shortfallForMinOrder > 0 ? 'Unlocks Delivery' : 'Free Delivery';
    const priced = pool
      .map((it) => ({ it, price: getItemPrice(it) }))
      .filter((x) => x.price > 0);

    const closingItems = priced
      .filter((x) => x.price >= targetShortfall)
      .sort((a, b) => a.price - b.price);
    const partialItems = priced
      .filter((x) => x.price < targetShortfall)
      .sort((a, b) => b.price - a.price);

    const fillers = [...closingItems, ...partialItems].slice(0, 3);
    for (const f of fillers) {
      pushUnique(f.it, fillerLabel, 'green');
    }
  }

  // 2. Same-Category Items
  const sameCategoryPool = pool.filter((it) => {
    const cid = String(it?.categoryId ?? '').trim();
    const cname = String(it?.categoryName ?? (cid ? catNameById.get(cid) : '') ?? '').trim().toLowerCase();
    return (cid && cartCatIds.has(cid)) || (cname && cartCatNamesLower.has(cname));
  });
  let sameCount = 0;
  for (const it of sameCategoryPool) {
    if (sameCount >= 4) break;
    const cid = String(it?.categoryId ?? '').trim();
    const cname = String(it?.categoryName ?? (cid ? catNameById.get(cid) : '') ?? '').trim();
    const tag = cname ? `More ${cname}` : 'Similar Dish';
    if (pushUnique(it, tag, 'warm')) {
      sameCount += 1;
    }
  }

  // 3. Complete Your Meal (Complementary Categories first, then other dishes)
  const otherCategoryPool = pool.filter((it) => {
    const id = Number(it?.itemId ?? it?.id ?? 0);
    if (pickedIds.has(id)) return false;
    const cid = String(it?.categoryId ?? '').trim();
    const cname = String(it?.categoryName ?? (cid ? catNameById.get(cid) : '') ?? '').trim().toLowerCase();
    return !(cid && cartCatIds.has(cid)) && !(cname && cartCatNamesLower.has(cname));
  });

  const scoredComplements = otherCategoryPool
    .map((it) => {
      const cid = String(it?.categoryId ?? '').trim();
      const cname = String(it?.categoryName ?? (cid ? catNameById.get(cid) : '') ?? '').trim();
      const text = `${cname} ${it?.itemName || ''}`;
      let score = 0;
      if (!hasComplementCategoryInCart && COMPLEMENT_KEYWORDS.test(text)) score += 3;
      else if (hasComplementCategoryInCart && MAIN_KEYWORDS.test(text)) score += 3;
      else if (COMPLEMENT_KEYWORDS.test(text)) score += 2;
      if (it?.imageUrl && it.imageUrl !== api.IMAGE_NOT_AVAILABLE) score += 1;
      return { it, cname, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const entry of scoredComplements) {
    if (results.length >= maxItems) break;
    const tag = entry.score >= 2
      ? entry.cname
        ? `Pair · ${entry.cname}`
        : 'Pairs Well'
      : entry.cname || 'Popular Add-on';
    pushUnique(entry.it, tag, 'amber');
  }

  return results;
}

const TONE_CLASSES: Record<SuggestionTone, string> = {
  green: 'bg-[#EFF7F2] text-[#2F4B37] border-[#C8E4D1]',
  warm: 'bg-[#FFF4EC] text-[#E85D04] border-[#F5E4D9]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
};

interface CartSuggestionsRailProps {
  variant: 'page' | 'drawer';
  shortfallForMinOrder?: number;
  amountToFreeDelivery?: number;
}

export default function CartSuggestionsRail({
  variant,
  shortfallForMinOrder = 0,
  amountToFreeDelivery = 0,
}: CartSuggestionsRailProps) {
  const {
    cartItems,
    catalog,
    activeTableId,
    loadRestaurantCatalog,
    requestAddToCart,
    showToast,
  } = useMarketplace();

  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const fetchedKeyRef = useRef<string>('');

  const storeEncId = String(
    catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || ''
  ).trim();
  const cartRestId = Number(cartItems[0]?.restaurantId || 0);
  const catalogRestId = Number(catalog?.restaurantId || 0);
  const needsCatalogHydration =
    cartItems.length > 0 &&
    Boolean(storeEncId) &&
    (!Array.isArray(catalog?.items) ||
      catalog.items.length === 0 ||
      (cartRestId > 0 && catalogRestId > 0 && cartRestId !== catalogRestId));

  useEffect(() => {
    if (!needsCatalogHydration || !storeEncId) return;
    if (fetchedKeyRef.current === storeEncId) return;
    fetchedKeyRef.current = storeEncId;
    void loadRestaurantCatalog(storeEncId, activeTableId, { silent: true });
  }, [needsCatalogHydration, storeEncId, activeTableId, loadRestaurantCatalog]);

  const suggestions = useMemo(
    () =>
      buildCartSuggestions({
        cartItems,
        catalog,
        shortfallForMinOrder,
        amountToFreeDelivery,
        maxItems: 10,
      }),
    [cartItems, catalog, shortfallForMinOrder, amountToFreeDelivery]
  );

  if (cartItems.length === 0 || suggestions.length === 0) {
    return null;
  }

  const handleQuickAdd = async (item: MenuItem, id: number) => {
    const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
    const hasModifiers = Array.isArray(item.modifiers) && item.modifiers.length > 0;
    if (hasVariants || hasModifiers) {
      setSelectedDish(item);
      return;
    }

    setAddingId(id);
    try {
      const ok = await requestAddToCart(item, { quantity: 1 });
      if (ok) {
        showToast(`${item.itemName || item.name} added to bag`, 'success');
      }
    } finally {
      setAddingId((prev) => (prev === id ? null : prev));
    }
  };

  const subtitle =
    shortfallForMinOrder > 0
      ? `Add ₹${shortfallForMinOrder.toFixed(0)} more to unlock delivery, or pair with similar dishes`
      : amountToFreeDelivery > 0
      ? `Add ₹${amountToFreeDelivery.toFixed(0)} more for free delivery, or complete your meal`
      : 'More from this category & pairings that go well with your bag';

  const isDrawer = variant === 'drawer';

  return (
    <>
      <section
        className={`rounded-2xl border border-[#F5E4D9] bg-gradient-to-b from-[#FFF5EE] to-[#FFFDFB] shadow-[0_6px_18px_-14px_rgba(232,93,4,0.2)] space-y-2.5 ${
          isDrawer ? 'p-3' : 'p-4 sm:p-5 space-y-3'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              className={`font-black text-[#18181B] flex items-center gap-1.5 ${
                isDrawer ? 'text-xs sm:text-[13.5px]' : 'text-sm sm:text-[15px]'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#E85D04] shrink-0" />
              <span>Complete Your Meal</span>
            </h3>
            <p className="text-[11px] sm:text-xs font-medium text-[#71717A] mt-0.5 line-clamp-1">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
          {suggestions.map(({ item, itemId, reasonTag, reasonTone }) => {
            const rawImg =
              item.imageUrl && item.imageUrl !== api.IMAGE_NOT_AVAILABLE ? item.imageUrl : '';
            const hasImg = Boolean(rawImg) && !failedImages[itemId];
            const isVeg = api.normalizeItemVegFlag(item);
            const price = getItemPrice(item);
            const isBusy = addingId === itemId;

            return (
              <div
                key={itemId}
                className={`snap-start shrink-0 rounded-2xl bg-white border border-[#EFE6DF] hover:border-[#E85D04]/45 overflow-hidden flex flex-col justify-between p-2 shadow-[0_6px_16px_-12px_rgba(24,24,27,0.14)] transition-colors ${
                  isDrawer ? 'w-[136px]' : 'w-[152px] sm:w-[168px]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDish(item)}
                  className="text-left block w-full cursor-pointer group"
                >
                  <div
                    className={`relative w-full overflow-hidden rounded-xl bg-[#FAF7F2] ${
                      isDrawer ? 'h-20' : 'h-24'
                    }`}
                  >
                    {hasImg ? (
                      <img
                        src={rawImg}
                        alt={item.itemName || item.name || 'Dish'}
                        onError={() => setFailedImages((p) => ({ ...p, [itemId]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#FFF4EC] via-[#FDF7F2] to-[#F6E8DD] flex items-center justify-center">
                        <Utensils className="w-5 h-5 text-[#E85D04]/45" />
                      </div>
                    )}

                    <span
                      className={`absolute top-1.5 left-1.5 w-3.5 h-3.5 rounded-[3px] border bg-white/95 flex items-center justify-center ${
                        isVeg ? 'border-emerald-600' : 'border-red-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isVeg ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      />
                    </span>

                    <span
                      className={`absolute bottom-1.5 left-1.5 right-1.5 truncate px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold backdrop-blur-xs ${TONE_CLASSES[reasonTone]}`}
                    >
                      {reasonTag}
                    </span>
                  </div>

                  <div className="pt-2 px-0.5">
                    <div className="text-xs font-extrabold text-[#18181B] line-clamp-1 group-hover:text-[#E85D04] transition-colors">
                      {item.itemName || item.name}
                    </div>
                  </div>
                </button>

                <div className="pt-1.5 px-0.5 flex items-center justify-between gap-1.5">
                  <span className="text-xs sm:text-[13px] font-black text-[#18181B] tabular-nums">
                    ₹{price.toFixed(0)}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleQuickAdd(item, itemId)}
                    aria-label={`Add ${item.itemName || item.name} to bag`}
                    className="w-7 h-7 rounded-lg border border-[#F2A679] bg-white hover:bg-[#E85D04] text-[#E85D04] hover:text-white hover:border-[#E85D04] inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {isBusy ? (
                      <span className="text-[10px] font-black">...</span>
                    ) : (
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <DishDetailModal
        item={selectedDish}
        onClose={() => setSelectedDish(null)}
        onAdd={async (payload) => {
          const ok = await requestAddToCart(payload.item, {
            quantity: payload.quantity,
            variant: payload.variant,
            modifiers: payload.modifiers,
            cookingInstruction: payload.cookingInstruction,
          });
          if (ok) {
            showToast(`${payload.item.itemName || payload.item.name} added to bag`, 'success');
          }
        }}
      />
    </>
  );
}
