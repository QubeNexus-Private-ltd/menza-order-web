import React from 'react';
import { ArrowRight, Bike, Sparkles, Tag } from 'lucide-react';
import { NearbyRestaurantCard } from '../../types';

export interface OffersShowcaseSectionProps {
  restaurants: NearbyRestaurantCard[];
  loading: boolean;
  onOpenRestaurant: (encId: string) => void;
}

/**
 * Live offers & store-configured delivery perks derived strictly from live discovery API records.
 * Never fabricates coupons, delivery fees, ratings, or restaurant names.
 */
export default function OffersShowcaseSection({
  restaurants,
  loading,
  onOpenRestaurant,
}: OffersShowcaseSectionProps) {
  const deliveryPerkStores = restaurants.filter(
    (r) =>
      r.isDeliveryEnabled &&
      r.isWithinDeliveryRadius !== false &&
      (Number(r.deliveryFee || 0) === 0 || Number(r.freeDeliveryAbove || 0) > 0)
  );

  if (loading && restaurants.length === 0) {
    return (
      <section aria-label="Live offers and store perks" className="space-y-3">
        <div className="h-5 w-48 rounded-lg menza-shimmer" />
        <div className="flex gap-3.5 overflow-hidden">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 min-w-[240px] flex-1 rounded-2xl bg-white border border-[#E7E1DA] menza-shimmer" />
          ))}
        </div>
      </section>
    );
  }

  if (deliveryPerkStores.length === 0) {
    return null;
  }

  return (
    <section aria-label="Live kitchen offers and perks" className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div>
          <span className="hidden sm:inline-flex text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#E85D04] items-center gap-1">
            <Tag className="w-3 h-3" />
            <span>Direct From Kitchens</span>
          </span>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#18181B] tracking-[-0.02em] sm:mt-0.5">
            Delivery Perks &amp; Deals
          </h2>
        </div>
        <span className="hidden sm:inline text-xs font-semibold text-stone-500">
          Updated automatically from active nearby outlets
        </span>
      </div>

      {/* Live Store Free-Delivery / Threshold Perks Strip */}
      <div className="flex items-stretch gap-3 sm:gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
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
              className="group min-w-[235px] sm:min-w-[260px] max-w-[285px] shrink-0 text-left rounded-2xl bg-white border border-[#E0DDD8] hover:border-[#E85D04] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 shadow-[0_2px_10px_-4px_rgba(25,23,21,0.06)] hover:shadow-[0_14px_28px_-10px_rgba(232,93,4,0.16)] transition-all cursor-pointer"
            >
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E85D04] text-white text-[10.5px] font-extrabold tracking-wide">
                  <Sparkles className="w-3 h-3" />
                  <span>{perkBadge}</span>
                </span>
                <h3 className="font-display text-[15px] sm:text-base font-bold text-[#191715] group-hover:text-[#E85D04] transition-colors line-clamp-1 pt-0.5">
                  {rest.restaurantName}
                </h3>
                <p className="text-xs text-[#747878] line-clamp-1">{subtitle}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#F3EAE2] text-[11.5px] font-bold text-stone-700">
                <span className="inline-flex items-center gap-1">
                  <Bike className="w-3.5 h-3.5 text-emerald-700" />
                  {isZeroFee ? 'Free home delivery' : `Store fee ₹${rest.deliveryFee}`}
                </span>
                <span className="inline-flex items-center gap-1 text-[#E85D04] font-extrabold">
                  <span>Order</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
