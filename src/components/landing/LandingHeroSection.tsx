import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bike,
  Camera,
  ClipboardPaste,
  Link2,
  QrCode,
  Radio,
  Receipt,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';

export type OrderModeKey = 'dinein' | 'delivery' | 'takeaway';

export interface ModeConfigItem {
  label: string;
  leadText: string;
  serifAccent: string;
  subtitle: string;
  ctaLabel: string;
  heroImage: string;
  fallbackImage: string;
}

export const HERO_MODE_CONFIG: Record<OrderModeKey, ModeConfigItem> = {
  dinein: {
    label: 'Dine-In',
    leadText: 'Order from your table,',
    serifAccent: 'at menu prices.',
    subtitle:
      'Scan any Menza table QR to browse the live kitchen menu, customize dishes, summon staff, and settle direct from your seat.',
    ctaLabel: 'Scan Table QR Code',
    heroImage: '/images/restaurants/restaurant-fine-dining.jpg',
    fallbackImage: '/images/restaurants/restaurant-dining-ambience.jpg',
  },
  delivery: {
    label: 'Delivery',
    leadText: 'Fresh from local kitchens,',
    serifAccent: 'zero markups.',
    subtitle:
      'Order direct from neighborhood restaurants with transparent store-set delivery fees and real-time kitchen tracking.',
    ctaLabel: 'Explore Nearby Kitchens',
    heroImage: '/images/restaurants/restaurant-tandoor-grill.jpg',
    fallbackImage: '/images/restaurants/restaurant-modern-kitchen.jpg',
  },
  takeaway: {
    label: 'Takeaway',
    leadText: 'Order ahead online,',
    serifAccent: 'pick up hot.',
    subtitle:
      'Skip the counter queue — place your pickup order directly with the kitchen and collect fresh as soon as it is ready.',
    ctaLabel: 'Browse Pickup Outlets',
    heroImage: '/images/restaurants/restaurant-cafe-bistro.jpg',
    fallbackImage: '/images/restaurants/restaurant-indian-veg.jpg',
  },
};

export interface LandingHeroSectionProps {
  selectedMode: OrderModeKey;
  onSelectMode: (mode: OrderModeKey) => void;
  onOpenScanner: () => void;
  onExploreKitchens: () => void;
  linkInput: string;
  onChangeLinkInput: (val: string) => void;
  linkError: string;
  submittingLink: boolean;
  onSubmitLink: (e?: React.FormEvent) => void;
  onPasteFromClipboard: () => void;
}

/**
 * Full-width editorial luxury hero with food photography, mode selection,
 * prominent Table QR CTA, store link entry, and direct pricing/live tracking trust bar.
 */
export default function LandingHeroSection({
  selectedMode,
  onSelectMode,
  onOpenScanner,
  onExploreKitchens,
  linkInput,
  onChangeLinkInput,
  linkError,
  submittingLink,
  onSubmitLink,
  onPasteFromClipboard,
}: LandingHeroSectionProps) {
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const currentMode = HERO_MODE_CONFIG[selectedMode];

  const heroSrc = heroImgFailed ? currentMode.fallbackImage : currentMode.heroImage;

  return (
    <section
      aria-label="MenzaOrder editorial discovery hero"
      className="relative w-full overflow-hidden bg-[#191715] text-white"
    >
      {/* Full-Width Editorial Photography Backdrop with Minimal Scrim Veil */}
      <div className="absolute inset-0">
        <img
          src={heroSrc}
          alt={`${currentMode.label} dining atmosphere`}
          loading="eager"
          decoding="async"
          onError={() => {
            if (!heroImgFailed) setHeroImgFailed(true);
          }}
          className="w-full h-full object-cover object-center transition-opacity duration-500"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#191715]/72 sm:bg-gradient-to-r sm:from-[#191715]/92 sm:via-[#191715]/76 sm:to-[#191715]/40"
        />
      </div>

      {/* Foreground Content Container (max-w 1320px desktop, compact padding on 360px+ mobile) */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="relative max-w-[1320px] mx-auto px-4 sm:px-6 py-6 sm:py-11 lg:py-14"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end">
          {/* Left Editorial Column */}
          <div className="lg:col-span-8 flex flex-col items-start gap-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-amber-200 whitespace-nowrap max-w-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D33401] shrink-0" />
              <span className="truncate">Direct Ordering · Zero Menu Markups</span>
            </div>

            {/* Dine-In / Delivery / Takeaway Segmented Selector */}
            <div
              className="inline-grid grid-cols-3 bg-black/40 backdrop-blur-md p-1 rounded-2xl border border-white/15 w-full sm:w-fit"
              role="tablist"
              aria-label="Select ordering mode"
            >
              {(['dinein', 'delivery', 'takeaway'] as OrderModeKey[]).map((key) => {
                const cfg = HERO_MODE_CONFIG[key];
                const active = selectedMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setHeroImgFailed(false);
                      onSelectMode(key);
                    }}
                    className={`px-3 sm:px-5 py-2 rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] transition-all cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      active
                        ? 'bg-white text-[#18181B] font-extrabold shadow-md'
                        : 'text-white/85 hover:text-white hover:bg-white/10 font-semibold'
                    }`}
                  >
                    {key === 'dinein' && (
                      <QrCode
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: active ? '#D33401' : 'currentColor' }}
                      />
                    )}
                    {key === 'delivery' && (
                      <Bike
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: active ? '#D33401' : 'currentColor' }}
                      />
                    )}
                    {key === 'takeaway' && (
                      <ShoppingBag
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: active ? '#D33401' : 'currentColor' }}
                      />
                    )}
                    <span>{cfg.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Display Serif Headline */}
            <div className="space-y-2.5 max-w-2xl">
              <h1 className="font-display text-[28px] sm:text-5xl lg:text-[52px] font-bold tracking-[-0.025em] leading-[1.08] text-white">
                {currentMode.leadText}{' '}
                <span className="italic font-semibold text-amber-200">{currentMode.serifAccent}</span>
              </h1>
              <p className="text-[13px] sm:text-base text-stone-200/90 max-w-xl leading-relaxed">
                {currentMode.subtitle}
              </p>
            </div>

            {/* Primary CTAs: Prominent Scan Table QR + Mode Action + Store Link */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenScanner}
                className="h-11 sm:h-12 px-5 sm:px-6 rounded-2xl bg-[#D33401] hover:bg-[#b82d01] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-8px_rgba(211,52,1,0.65)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Scan Table QR</span>
              </button>

              {selectedMode !== 'dinein' ? (
                <button
                  type="button"
                  onClick={onExploreKitchens}
                  className="h-11 sm:h-12 px-5 rounded-2xl bg-white hover:bg-[#FAF7F2] text-[#18181B] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <span>{currentMode.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 text-[#D33401]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onExploreKitchens}
                  className="h-11 sm:h-12 px-5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/25 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Explore Nearby Kitchens</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowLinkBox((p) => !p)}
                className={`h-11 sm:h-12 px-4 rounded-2xl border font-bold text-xs inline-flex items-center gap-1.5 backdrop-blur-md transition-colors cursor-pointer ${
                  showLinkBox
                    ? 'bg-white text-[#18181B] border-white'
                    : 'bg-black/30 hover:bg-black/45 border-white/25 text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{showLinkBox ? 'Close Link' : 'Store Link / ID'}</span>
              </button>
            </div>

            {/* Collapsible Direct Store Link / Code Form */}
            {showLinkBox && (
              <form
                onSubmit={(e) => onSubmitLink(e)}
                className="p-2.5 rounded-2xl bg-black/45 backdrop-blur-md border border-white/20 flex flex-col gap-2 max-w-xl"
              >
                <div className="flex items-center gap-2">
                  <input
                    id="menza-link-input"
                    type="text"
                    value={linkInput}
                    onChange={(e) => onChangeLinkInput(e.target.value)}
                    placeholder="Paste restaurant link or store ID (e.g. mzs_...)"
                    aria-label="Restaurant link or store ID"
                    className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-white text-base sm:text-sm font-medium text-[#18181B] placeholder:text-stone-400 outline-none"
                  />
                  <button
                    type="button"
                    onClick={onPasteFromClipboard}
                    className="h-10 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Paste</span>
                  </button>
                  <button
                    type="submit"
                    disabled={submittingLink}
                    className="h-10 px-4 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span>{submittingLink ? 'Opening...' : 'Open'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {linkError && <p className="text-xs font-semibold text-amber-200 px-1">{linkError}</p>}
              </form>
            )}
          </div>

          {/* Right Editorial Trust Card */}
          <div className="lg:col-span-4">
            <div className="rounded-3xl bg-white/10 backdrop-blur-xl border border-white/18 p-4 sm:p-5 space-y-3.5 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)]">
              <div className="flex items-center justify-between border-b border-white/12 pb-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-200">
                  The Menza Direct Standard
                </span>
                <QrCode className="w-4 h-4 text-white/75" />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#D33401]/25 border border-[#D33401]/40 flex items-center justify-center shrink-0 mt-0.5">
                    <Receipt className="w-3.5 h-3.5 text-amber-200" />
                  </div>
                  <div>
                    <div className="font-extrabold text-white">Direct Restaurant Pricing</div>
                    <p className="text-stone-300/90 text-[11.5px] leading-snug mt-0.5">
                      Same kitchen prices as dining in, with transparent store-set delivery fees.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Radio className="w-3.5 h-3.5 text-emerald-300" />
                  </div>
                  <div>
                    <div className="font-extrabold text-white">Live SignalR Kitchen Tracking</div>
                    <p className="text-stone-300/90 text-[11.5px] leading-snug mt-0.5">
                      Instant KOT confirmation, prep milestones, and live rider updates.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-white/12 border border-white/20 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-200" />
                  </div>
                  <div>
                    <div className="font-extrabold text-white">Verified GST &amp; Direct UPI</div>
                    <p className="text-stone-300/90 text-[11.5px] leading-snug mt-0.5">
                      Downloadable GST digital invoices with direct Cashfree &amp; merchant UPI.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
