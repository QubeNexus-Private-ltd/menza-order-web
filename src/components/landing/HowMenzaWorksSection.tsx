import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, QrCode, Radio, UtensilsCrossed } from 'lucide-react';

export interface HowMenzaWorksSectionProps {
  onOpenScanner: () => void;
  onExploreKitchens: () => void;
}

/**
 * Architectural 3-step explanation of MenzaOrder direct dining, delivery & live tracking.
 */
export default function HowMenzaWorksSection({
  onOpenScanner,
  onExploreKitchens,
}: HowMenzaWorksSectionProps) {
  return (
    <section
      aria-label="How Menza works"
      className="rounded-3xl bg-white border border-[#E7E1DA] p-5 sm:p-8 lg:p-10 shadow-[0_4px_24px_-10px_rgba(24,24,27,0.06)] space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#F2EDE4] pb-5">
        <div>
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#D33401]">
            How Menza Works
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] tracking-[-0.02em] mt-1">
            Built for direct ordering, without middlemen.
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-stone-600 max-w-md leading-relaxed">
          Whether seated at a restaurant table or ordering straight to your door, your order travels directly into the kitchen&apos;s POS.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1 */}
        <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE4DA] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold text-[#D33401]">01</span>
              <div className="w-10 h-10 rounded-xl bg-[#FFF1EC] border border-[#FFD8CB] flex items-center justify-center text-[#D33401]">
                <QrCode className="w-5 h-5" />
              </div>
            </div>
            <h3 className="text-base font-extrabold text-[#18181B]">
              Scan a Table QR or Pick Nearby
            </h3>
            <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
              Scan the QR stand at your restaurant table for instant Dine-In ordering, or discover verified kitchens around your GPS area for Delivery &amp; Takeaway.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#D33401] hover:underline w-fit cursor-pointer"
          >
            <span>Open QR Scanner</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Step 2 */}
        <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE4DA] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold text-[#D33401]">02</span>
              <div className="w-10 h-10 rounded-xl bg-white border border-[#E7E1DA] flex items-center justify-center text-[#18181B]">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
            </div>
            <h3 className="text-base font-extrabold text-[#18181B]">
              Customize Live Menu at Store Prices
            </h3>
            <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
              Browse authentic categories, filter Pure Veg or Non-Veg, choose variants &amp; add-ons, and check transparent GST &amp; delivery fees before checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreKitchens}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#18181B] hover:text-[#D33401] w-fit cursor-pointer transition-colors"
          >
            <span>Browse Nearby Menus</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Step 3 */}
        <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE4DA] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold text-[#D33401]">03</span>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <Radio className="w-5 h-5" />
              </div>
            </div>
            <h3 className="text-base font-extrabold text-[#18181B]">
              Pay Direct &amp; Track Live From Kitchen
            </h3>
            <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
              Pay securely via Cashfree, store UPI, or Cash on Delivery where offered. Follow real-time SignalR KDS milestones and download your itemized digital bill.
            </p>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 hover:underline w-fit"
          >
            <span>View Order Tracker</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
