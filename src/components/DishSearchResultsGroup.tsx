import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bike,
  Clock,
  Flame,
  MapPin,
  Minus,
  Plus,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import * as api from '../services/api';
import { NearbyDishMatch, NearbyRestaurantCard } from '../types';
import { cleanImageUrl } from './RestaurantCard';

export function buildMatchedDishCartArgs(dish: NearbyDishMatch) {
  return {
    item: {
      itemId: dish.itemId,
      id: dish.itemId,
      itemName: dish.itemName,
      name: dish.itemName,
      price: dish.price,
      amount: dish.price,
      unit: dish.unitId ?? undefined,
      unitId: dish.unitId ?? undefined,
      unitName: dish.unitName ?? undefined,
      description: dish.itemDescription || undefined,
      imageUrl: dish.imageUrl || undefined,
      isVeg: dish.isVeg,
      isSpicy: dish.isSpicy,
      preparationTimeMinutes: dish.preparationTimeMinutes,
      restaurantId: dish.restaurantId,
      encryptedRestaurantId: dish.encryptedRestaurantId,
      restaurantName: dish.restaurantName,
    },
    opts: {
      quantity: 1,
      overrideCatalog: {
        restaurantId: dish.restaurantId,
        encryptedRestaurantId: dish.encryptedRestaurantId,
        restaurantName: dish.restaurantName,
        isDeliveryEnabled: dish.isDeliveryEnabled,
        deliveryFee: dish.deliveryFee,
        freeDeliveryAbove: dish.freeDeliveryAbove,
      },
    },
  };
}

export interface DishSearchResultsGroupProps {
  dishes: NearbyDishMatch[];
  restaurants?: NearbyRestaurantCard[];
  query: string;
  hasLocation: boolean;
  onRequestLocation?: () => void;
  onOpenRestaurant: (encId: string) => void;
  onAddDish: (dish: NearbyDishMatch) => Promise<boolean> | boolean;
  onUpdateDishQuantity?: (dish: NearbyDishMatch, nextQty: number) => Promise<void> | void;
  cartItems?: any[];
}

interface GroupedRestaurantDishes {
  restaurantId: number;
  encryptedRestaurantId: string;
  restaurantName: string;
  restaurantLogoUrl: string;
  restaurantBannerImageUrl: string;
  isOpen: boolean;
  distanceKm: number | null;
  isWithinDeliveryRadius: boolean;
  isDeliveryEnabled: boolean;
  deliveryFee: number;
  freeDeliveryAbove: number | null;
  ratingAvg: number;
  avgPrepTimeMinutes: number;
  dishes: NearbyDishMatch[];
}

function HighlightedDishName({ text, query }: { text: string; query: string }) {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) {
    return <>{text}</>;
  }
  const idx = text.toLowerCase().indexOf(cleanQuery.toLowerCase());
  if (idx === -1) {
    return <>{text}</>;
  }
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanQuery.length);
  const after = text.slice(idx + cleanQuery.length);
  return (
    <>
      {before}
      <mark className="bg-[#FFF4EC] text-[#E85D04] rounded px-0.5 font-black">{match}</mark>
      {after}
    </>
  );
}

/**
 * Displays matching dishes grouped under their restaurant name, logo/banner, and deliverable radius metadata,
 * with interactive - / + quantity steppers and one-tap menu access.
 */
export default function DishSearchResultsGroup({
  dishes,
  restaurants = [],
  query,
  hasLocation,
  onRequestLocation,
  onOpenRestaurant,
  onAddDish,
  onUpdateDishQuantity,
  cartItems = [],
}: DishSearchResultsGroupProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Reset per-image failure map when search results refresh
  const dishImageSignature = useMemo(
    () => dishes.map((d) => `${d.restaurantId}:${d.itemId}:${d.imageUrl || ''}`).join('|'),
    [dishes]
  );

  useEffect(() => {
    setFailedImages({});
  }, [dishImageSignature]);

  const restaurantLookup = useMemo(() => {
    const map = new Map<number, NearbyRestaurantCard>();
    for (const r of restaurants) {
      if (r?.restaurantId) {
        map.set(Number(r.restaurantId), r);
      }
    }
    return map;
  }, [restaurants]);

  const grouped = useMemo<GroupedRestaurantDishes[]>(() => {
    const byRest = new Map<number, GroupedRestaurantDishes>();
    for (const d of dishes) {
      const existing = byRest.get(d.restaurantId);
      if (existing) {
        existing.dishes.push(d);
      } else {
        const restMeta = restaurantLookup.get(Number(d.restaurantId));
        const logoCandidate = cleanImageUrl(
          d.restaurantLogoUrl ||
            (d as any).RestaurantLogoUrl ||
            restMeta?.logoUrl ||
            (restMeta as any)?.LogoUrl ||
            ''
        );
        const bannerCandidate = cleanImageUrl(
          d.restaurantBannerImageUrl ||
            (d as any).RestaurantBannerImageUrl ||
            restMeta?.bannerImageUrl ||
            (restMeta as any)?.BannerImageUrl ||
            ''
        );
        byRest.set(d.restaurantId, {
          restaurantId: d.restaurantId,
          encryptedRestaurantId: d.encryptedRestaurantId,
          restaurantName: d.restaurantName,
          restaurantLogoUrl: logoCandidate,
          restaurantBannerImageUrl: bannerCandidate,
          isOpen: d.isOpen !== false,
          distanceKm: typeof d.distanceKm === 'number' ? d.distanceKm : null,
          isWithinDeliveryRadius: d.isWithinDeliveryRadius !== false,
          isDeliveryEnabled: Boolean(d.isDeliveryEnabled),
          deliveryFee: Number(d.deliveryFee || 0),
          freeDeliveryAbove:
            d.freeDeliveryAbove !== null && d.freeDeliveryAbove !== undefined
              ? Number(d.freeDeliveryAbove)
              : null,
          ratingAvg: Number(d.ratingAvg || 4.5),
          avgPrepTimeMinutes: Number(d.avgPrepTimeMinutes || 25),
          dishes: [d],
        });
      }
    }
    return Array.from(byRest.values());
  }, [dishes, restaurantLookup]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const ci of cartItems) {
      const restId = Number(ci?.restaurantId || 0);
      const itemId = Number(ci?.itemId || ci?.id || 0);
      if (!itemId) continue;
      const key = `${restId}:${itemId}`;
      map.set(key, (map.get(key) || 0) + Number(ci?.quantity || 0));
    }
    return map;
  }, [cartItems]);

  const handleAddClick = async (dish: NearbyDishMatch) => {
    const key = `${dish.restaurantId}:${dish.itemId}`;
    setBusyKey(key);
    try {
      await onAddDish(dish);
    } finally {
      setBusyKey((prev) => (prev === key ? null : prev));
    }
  };

  const handleStepQuantity = async (dish: NearbyDishMatch, nextQty: number) => {
    const key = `${dish.restaurantId}:${dish.itemId}`;
    setBusyKey(key);
    try {
      if (onUpdateDishQuantity) {
        await onUpdateDishQuantity(dish, nextQty);
      } else if (nextQty > 0) {
        await onAddDish(dish);
      }
    } finally {
      setBusyKey((prev) => (prev === key ? null : prev));
    }
  };

  if (grouped.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {!hasLocation && onRequestLocation && (
        <div className="rounded-2xl bg-[#FFF6F2] border border-[#FFD8CB] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-[#E85D04] shrink-0" />
            <p className="text-xs font-semibold text-[#18181B] leading-snug">
              Set your delivery area to show only dishes deliverable to you.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestLocation}
            className="px-3 py-1.5 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
          >
            Set Area
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {grouped.map((group) => {
          const deliveryLabel = !group.isDeliveryEnabled
            ? 'Dine-In / Pickup'
            : group.deliveryFee <= 0
            ? 'Free Delivery'
            : group.freeDeliveryAbove
            ? `₹${group.deliveryFee} · Free >₹${group.freeDeliveryAbove}`
            : `₹${group.deliveryFee} delivery`;

          const logoKey = `rest-logo:${group.restaurantId}`;
          const bannerKey = `rest-banner:${group.restaurantId}`;
          const restThumbSrc =
            group.restaurantLogoUrl && !failedImages[logoKey]
              ? group.restaurantLogoUrl
              : group.restaurantBannerImageUrl && !failedImages[bannerKey]
              ? group.restaurantBannerImageUrl
              : '';
          const usingLogo = restThumbSrc && restThumbSrc === group.restaurantLogoUrl;
          const hasBanner = Boolean(group.restaurantBannerImageUrl && !failedImages[bannerKey]);

          return (
            <div
              key={group.restaurantId}
              className="rounded-[22px] bg-white border border-[#E5DFD6] shadow-[0_4px_20px_-8px_rgba(25,23,21,0.08)] overflow-hidden flex flex-col"
            >
              {/* Restaurant Context Header with Banner Backdrop & Logo */}
              <button
                type="button"
                onClick={() => onOpenRestaurant(group.encryptedRestaurantId)}
                className="group/hdr relative w-full text-left px-4 py-3.5 bg-gradient-to-r from-[#FAF7F2] to-[#FFF9F6] hover:from-[#F4ECE1] hover:to-[#FFF4EC] border-b border-[#EDE7DD] flex items-center justify-between gap-3 transition-colors cursor-pointer overflow-hidden"
              >
                {hasBanner && (
                  <>
                    <img
                      src={group.restaurantBannerImageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [bannerKey]: true }))
                      }
                      className="absolute inset-0 w-full h-full object-cover opacity-15 group-hover/hdr:opacity-20 transition-opacity pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-[#FAF7F2]/95 via-[#FAF7F2]/88 to-[#FFF9F6]/80 pointer-events-none"
                    />
                  </>
                )}

                <div className="relative flex items-center gap-3 min-w-0 flex-1">
                  {/* Restaurant Logo / Fallback Thumb */}
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#E5DFD6] shadow-2xs overflow-hidden flex items-center justify-center shrink-0">
                    {restThumbSrc ? (
                      <img
                        src={restThumbSrc}
                        alt={group.restaurantName}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [usingLogo ? logoKey : bannerKey]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UtensilsCrossed className="w-5 h-5 text-[#E85D04]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-[16px] sm:text-[17px] font-bold text-[#18181B] group-hover/hdr:text-[#E85D04] transition-colors truncate">
                        {group.restaurantName}
                      </h3>
                      {group.ratingAvg > 0 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-700 text-white text-[10.5px] font-black shrink-0">
                          <span>{group.ratingAvg.toFixed(1)}</span>
                          <Star className="w-2.5 h-2.5 fill-white text-white" />
                        </span>
                      )}
                      {!group.isOpen && (
                        <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-extrabold shrink-0">
                          Closed
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-semibold text-[#6E6A64]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#E85D04]" />
                        <span>
                          ~{group.avgPrepTimeMinutes}m
                          {group.distanceKm !== null ? ` · ${group.distanceKm.toFixed(1)} km` : ''}
                        </span>
                      </span>
                      <span className="text-[#D4CFC7]">•</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          group.isDeliveryEnabled && group.deliveryFee <= 0
                            ? 'text-emerald-700'
                            : 'text-stone-700'
                        }`}
                      >
                        <Bike className="w-3 h-3" />
                        <span>{deliveryLabel}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <span className="relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#E5DFD6] text-[11.5px] font-extrabold text-[#E85D04] group-hover/hdr:border-[#E85D04]/40 shrink-0 shadow-2xs transition-colors">
                  <span>Menu</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover/hdr:translate-x-0.5 transition-transform" />
                </span>
              </button>

              {/* Matching Dish Rows */}
              <div className="divide-y divide-[#F2EDE4]">
                {group.dishes.map((dish) => {
                  const key = `${dish.restaurantId}:${dish.itemId}`;
                  const imgFailKey = `dish-img:${key}`;
                  const qtyInCart = cartQtyMap.get(key) || 0;
                  const isBusy = busyKey === key;
                  const rawDishImg = cleanImageUrl(dish.imageUrl || (dish as any).ImageUrl || '');
                  const showDishPhoto = Boolean(rawDishImg) && !failedImages[imgFailKey];
                  const portionLabel = api.formatServingUnitLabel(dish);

                  return (
                    <div
                      key={key}
                      className="px-4 py-3.5 flex items-start justify-between gap-3.5 hover:bg-[#FAF7F2]/55 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            title={dish.isVeg ? 'Veg' : 'Non-Veg'}
                            className={`w-3.5 h-3.5 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 ${
                              dish.isVeg ? 'border-emerald-600' : 'border-red-600'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                dish.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                              }`}
                            />
                          </span>
                          {dish.isSpicy && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[10px] font-extrabold text-orange-700 shrink-0">
                              <Flame className="w-2.5 h-2.5" />
                              <span>Spicy</span>
                            </span>
                          )}
                        </div>

                        <h4 className="text-[14px] sm:text-[15px] font-extrabold text-[#18181B] leading-snug line-clamp-2">
                          <HighlightedDishName text={dish.itemName} query={query} />
                        </h4>

                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="text-[13.5px] font-black text-[#18181B]">
                            ₹{Number(dish.price || 0).toFixed(0)}
                          </span>
                          {portionLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FAF7F2] border border-[#E5DFD6] text-[10.5px] font-bold text-[#6E6A64]">
                              {portionLabel}
                            </span>
                          )}
                        </div>

                        {dish.itemDescription && (
                          <p className="text-[11.5px] text-[#747878] leading-relaxed line-clamp-2">
                            {dish.itemDescription}
                          </p>
                        )}
                      </div>

                      {/* Image + Overlaid "+ ADD" or "- qty +" Stepper */}
                      <div className="relative shrink-0 pb-3.5">
                        <div className="w-[88px] h-[88px] rounded-2xl overflow-hidden border border-[#E7E1DA] bg-gradient-to-br from-[#FFF5EF] to-[#F3E9DC] shadow-2xs flex items-center justify-center">
                          {showDishPhoto ? (
                            <img
                              src={rawDishImg}
                              alt={dish.itemName}
                              loading="lazy"
                              decoding="async"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [imgFailKey]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UtensilsCrossed className="w-6 h-6 text-[#E85D04]/45" />
                          )}
                        </div>

                        {qtyInCart > 0 ? (
                          <div
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 min-w-[84px] h-8.5 rounded-xl bg-[#E85D04] text-white shadow-[0_6px_14px_-4px_rgba(232,93,4,0.45)] flex items-center justify-between overflow-hidden border border-[#D94E04]"
                            role="group"
                            aria-label={`Quantity controls for ${dish.itemName}`}
                          >
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStepQuantity(dish, qtyInCart - 1)}
                              aria-label={`Decrease quantity of ${dish.itemName}`}
                              className="w-7 h-full flex items-center justify-center hover:bg-black/15 active:scale-95 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-1 text-xs font-black tabular-nums select-none">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy || !group.isOpen}
                              onClick={() => void handleStepQuantity(dish, qtyInCart + 1)}
                              aria-label={`Increase quantity of ${dish.itemName}`}
                              className="w-7 h-full flex items-center justify-center hover:bg-black/15 active:scale-95 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || !group.isOpen}
                            onClick={() => void handleAddClick(dish)}
                            aria-label={`Add ${dish.itemName} from ${group.restaurantName}`}
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 min-w-[78px] h-8.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 bg-white hover:bg-[#E85D04] text-[#E85D04] hover:text-white border border-[#F5BBAE] hover:border-[#E85D04] shadow-[0_6px_14px_-4px_rgba(24,24,27,0.28)] transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isBusy ? '...' : 'ADD'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {query.trim().length >= 2 && (
        <p className="text-[11px] font-semibold text-[#747878] text-center">
          Showing dishes from kitchens within their deliverable radius for &ldquo;{query.trim()}&rdquo;.
        </p>
      )}
    </div>
  );
}
