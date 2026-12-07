import React from 'react';
import { ArrowRight, Award, Bike, Sparkles, Tag, Zap } from 'lucide-react';
import { NearbyRestaurantCard } from '../../types';

export interface OffersShowcaseSectionProps {
  restaurants: NearbyRestaurantCard[];
  loading: boolean;
  onOpenRestaurant: (encId: string) => void;
  onApplyQuickPerk: (perk: 'free_delivery' | 'top_rated' | 'fast_prep') => void;
}

/**
 * Live offers & store-configured delivery perks derived strictly from live discovery API records.
 * Never fabricates coupons, delivery fees, ratings, or restaurant names.
 */
export default function OffersShowcaseSection({
  restaurants,
  loading,
  onOpenRestaurant,
  onApplyQuickPerk,
}: OffersShowcaseSectionProps) {
  const deliveryPerkStores = restaurants.filter(
    (r) =>
      r.isDeliveryEnabled &&
      r.isWithinDeliveryRadius !== false &&
      (Number(r.deliveryFee || 0) === 0 || Number(r.freeDeliveryAbove || 0) > 0)
  );

  const topRatedCount = restaurants.filter((r) => Number(r.ratingAvg || 0) >= 4).length;
  const fastPrepCount = restaurants.filter((r) => Number(r.avgPrepTimeMinutes || 99) <= 20).length;
  const freeDeliveryCount = deliveryPerkStores.length;

  const hasLivePerks = freeDeliveryCount > 0 || topRatedCount > 0 || fastPrepCount > 0;

  if (loading && restaurants.length === 0) {
    return (
      <section aria-label="Live offers and store perks" className="space-y-3">
        <div className="h-5 w-48 rounded-lg menza-shimmer" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 rounded-2xl bg-white border border-[#E7E1DA] menza-shimmer" />
          ))}
        </div>
      </section>
    );
  }

  if (!hasLivePerks) {
    return null;
  }

  return (
    <section aria-label="Live kitchen offers and perks" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div>
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#D33401] inline-flex items-center gap-1">
            <Tag className="w-3 h-3" />
            <span>Direct From Store Settings</span>
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#18181B] tracking-[-0.02em] mt-0.5">
            Live Delivery Perks &amp; Highlights
          </h2>
        </div>
        <span className="text-xs font-semibold text-stone-500">
          Updated automatically from active nearby outlets
        </span>
      </div>

      {/* Live Store Free-Delivery / Threshold Perks Strip */}
      {deliveryPerkStores.length > 0 && (
        <div className="flex items-stretch gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
          {deliveryPerkStores.slice(0, 8).map((rest, idx) => {
            const encId = rest.encryptedRestaurantId || String(rest.restaurantId || '');
            const isZeroFee = Number(rest.deliveryFee || 0) === 0;
            const perkBadge = isZeroFee
              ? 'Zero Delivery Fee'
              : `Free Delivery Above ₹${Number(rest.freeDeliveryAbove).toFixed(0)}`;
            const subtitle =
              Array.isArray(rest.cuisines) && rest.cuisines.length > 0
                ? rest.cuisines.slice(0, 2).join(' · ')
                : rest.city || 'Direct Kitchen Menu';

            return (
              <button
                key={`perk-${encId || idx}`}
                type="button"
                onClick={() => onOpenRestaurant(encId)}
                className="group min-w-[260px] max-w-[300px] shrink-0 text-left rounded-2xl bg-white border border-[#E0DDD8] hover:border-[#D33401] p-4 flex flex-col justify-between gap-3 shadow-[0_2px_10px_-4px_rgba(25,23,21,0.06)] hover:shadow-[0_14px_28px_-10px_rgba(211,52,1,0.16)] transition-all cursor-pointer"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D33401] text-white text-[10.5px] font-extrabold tracking-wide">
                    <Sparkles className="w-3 h-3" />
                    <span>{perkBadge}</span>
                  </span>
                  <h3 className="font-display text-base font-bold text-[#191715] group-hover:text-[#D33401] transition-colors line-clamp-1 pt-0.5">
                    {rest.restaurantName}
                  </h3>
                  <p className="text-xs text-[#747878] line-clamp-1">{subtitle}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F3EAE2] text-[11.5px] font-bold text-stone-700">
                  <span className="inline-flex items-center gap-1">
                    <Bike className="w-3.5 h-3.5 text-emerald-700" />
                    {isZeroFee ? 'Free home delivery' : `Store fee ₹${rest.deliveryFee}`}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#D33401] font-extrabold">
                    <span>Order</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Live Marketplace Quick-Collections (using real live restaurant counts) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {freeDeliveryCount > 0 && (
          <button
            type="button"
            onClick={() => onApplyQuickPerk('free_delivery')}
            className="group text-left rounded-2xl bg-white hover:bg-emerald-50/40 border border-[#E7E1DA] hover:border-emerald-300 p-4 flex items-center justify-between gap-3 transition-all cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#18181B] truncate">Free Delivery Perks</div>
                <div className="text-xs text-stone-500 truncate">
                  {freeDeliveryCount} {freeDeliveryCount === 1 ? 'kitchen' : 'kitchens'} qualifying
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        )}

        {topRatedCount > 0 && (
          <button
            type="button"
            onClick={() => onApplyQuickPerk('top_rated')}
            className="group text-left rounded-2xl bg-white hover:bg-amber-50/40 border border-[#E7E1DA] hover:border-amber-300 p-4 flex items-center justify-between gap-3 transition-all cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#18181B] truncate">Guest Favorites (4.0+)</div>
                <div className="text-xs text-stone-500 truncate">
                  {topRatedCount} top-rated {topRatedCount === 1 ? 'outlet' : 'outlets'}
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        )}

        {fastPrepCount > 0 && (
          <button
            type="button"
            onClick={() => onApplyQuickPerk('fast_prep')}
            className="group text-left rounded-2xl bg-white hover:bg-[#FFF1EC]/45 border border-[#E7E1DA] hover:border-[#FFD8CB] p-4 flex items-center justify-between gap-3 transition-all cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FFF1EC] border border-[#FFD8CB] flex items-center justify-center text-[#D33401] shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#18181B] truncate">Express Prep (≤ 20m)</div>
                <div className="text-xs text-stone-500 truncate">
                  {fastPrepCount} fast {fastPrepCount === 1 ? 'kitchen' : 'kitchens'} nearby
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#D33401] group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        )}
      </div>
    </section>
  );
}
