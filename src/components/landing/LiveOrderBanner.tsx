import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface LiveOrderBannerProps {
  orderId: string | number;
  orderStatus?: string | null;
  restaurantName?: string | null;
  onTrackOrder: (orderId: string | number) => void;
}

/**
 * Live order tracking banner displayed at the top of the marketplace homepage when an active order exists.
 */
export default function LiveOrderBanner({
  orderId,
  orderStatus,
  restaurantName,
  onTrackOrder,
}: LiveOrderBannerProps) {
  return (
    <button
      type="button"
      onClick={() => onTrackOrder(orderId)}
      className="group w-full text-left flex items-center justify-between gap-3 sm:gap-4 bg-[#18181B] hover:bg-[#27272A] text-white rounded-2xl border border-white/10 px-4 py-3 sm:px-5 sm:py-3.5 transition-all cursor-pointer shadow-[0_10px_28px_-10px_rgba(24,24,27,0.38)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D33401]"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/18 border border-emerald-400/30 flex items-center justify-center shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-extrabold text-white truncate">
            Live Order #{orderId}
            {restaurantName ? ` · ${restaurantName}` : ''}
            {orderStatus ? ` · ${orderStatus}` : ' · In Progress'}
          </p>
          <p className="text-[11px] sm:text-xs text-stone-300 truncate mt-0.5">
            Track live SignalR kitchen status &amp; open your GST digital bill
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 bg-emerald-500 group-hover:bg-emerald-400 text-stone-950 px-3 sm:px-4 py-2 rounded-xl text-xs font-black shrink-0 transition-colors">
        <span>Track Live</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}
