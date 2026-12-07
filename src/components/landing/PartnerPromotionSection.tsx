import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, LayoutDashboard, QrCode } from 'lucide-react';

export interface PartnerPromotionSectionProps {
  onExploreKitchens: () => void;
}

/**
 * Restaurant partner promotion spotlighting MenzaPOS direct ordering, KDS, and table QR capabilities.
 */
export default function PartnerPromotionSection({
  onExploreKitchens,
}: PartnerPromotionSectionProps) {
  return (
    <section
      aria-label="Restaurant partner promotion"
      className="relative overflow-hidden rounded-3xl bg-[#191715] text-white border border-black/15 shadow-[0_18px_46px_-18px_rgba(25,23,21,0.4)]"
    >
      {/* Ambient Culinary Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/images/restaurants/restaurant-modern-kitchen.jpg"
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover opacity-15"
        />
        <div className="absolute inset-0 bg-[#191715]/88" />
      </div>

      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center p-6 sm:p-8 lg:p-10">
        <div className="lg:col-span-8 space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D33401]/20 border border-[#D33401]/45 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-200">
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>For Restaurant Owners · MenzaPOS</span>
          </span>

          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] leading-[1.12] text-white">
            Own every guest relationship.{' '}
            <span className="italic font-semibold text-amber-200">Keep every rupee of margin.</span>
          </h2>

          <p className="text-xs sm:text-sm text-stone-300 max-w-2xl leading-relaxed">
            Run contactless Table QR dining, zero-commission direct delivery, takeaway pickup, Azure SignalR Kitchen Display (KDS), and GST-compliant billing from one unified MenzaPOS workspace.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs font-semibold text-stone-200">
            <div className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Instant Table QR &amp; Waiter Alerts</span>
            </div>
            <div className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Real-Time Kitchen KDS &amp; KOT</span>
            </div>
            <div className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Direct Store Settlement &amp; UPI</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
          <Link
            to="/staff"
            className="w-full lg:w-fit px-6 h-12 rounded-2xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg transition-colors no-underline"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Open Staff POS Portal</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>

          <button
            type="button"
            onClick={onExploreKitchens}
            className="w-full lg:w-fit px-5 h-11 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>See Live Partner Stores</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
}
