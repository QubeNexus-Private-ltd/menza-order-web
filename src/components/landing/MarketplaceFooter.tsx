import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, QrCode, Search, UtensilsCrossed } from 'lucide-react';

export interface MarketplaceFooterProps {
  onOpenScanner: () => void;
  onOpenLocationPicker?: () => void;
  locationLabel?: string | null;
}

/**
 * Editorial marketplace footer with real navigation links and mobile bottom-dock clearance.
 */
export default function MarketplaceFooter({
  onOpenScanner,
  onOpenLocationPicker,
  locationLabel,
}: MarketplaceFooterProps) {
  return (
    <footer
      aria-label="MenzaOrder site footer"
      className="mt-10 border-t border-[#E0DDD8] bg-white text-[#191715]"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 sm:py-12 pb-28 md:pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D33401] rounded-xl"
            >
              <div className="w-9 h-9 rounded-xl bg-[#D33401] flex items-center justify-center text-white shadow-sm">
                <UtensilsCrossed className="w-4.5 h-4.5" />
              </div>
              <div>
                <div className="font-display text-xl font-bold tracking-tight text-[#18181B] leading-none">
                  Menza<span className="text-[#D33401]">Order</span>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500 mt-0.5">
                  Direct Restaurant Marketplace &amp; POS
                </div>
              </div>
            </Link>

            <p className="text-xs sm:text-[13px] text-stone-600 max-w-sm leading-relaxed">
              Order directly from local restaurants for contactless Table QR Dine-In, neighborhood Delivery, and hot Counter Pickup — synced in real time with the kitchen.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenScanner}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF1EC] hover:bg-[#ffe4da] border border-[#FFD8CB] text-[#D33401] text-xs font-extrabold cursor-pointer transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Scan Table QR</span>
              </button>

              {onOpenLocationPicker && (
                <button
                  type="button"
                  onClick={onOpenLocationPicker}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E7E1DA] text-[#18181B] text-xs font-bold cursor-pointer transition-colors max-w-[220px]"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
                  <span className="truncate">{locationLabel || 'Set Delivery Area'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Explore Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-stone-500">
              Explore
            </h3>
            <ul className="space-y-2 text-xs font-bold text-[#18181B]">
              <li>
                <Link to="/" className="hover:text-[#D33401] transition-colors">
                  Nearby Kitchens
                </Link>
              </li>
              <li>
                <Link
                  to="/search"
                  className="inline-flex items-center gap-1.5 hover:text-[#D33401] transition-colors"
                >
                  <Search className="w-3.5 h-3.5 text-stone-400" />
                  <span>Search Dishes &amp; Stores</span>
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-[#D33401] transition-colors">
                  Track Active Orders
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Account Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-stone-500">
              Account
            </h3>
            <ul className="space-y-2 text-xs font-bold text-[#18181B]">
              <li>
                <Link to="/profile" className="hover:text-[#D33401] transition-colors">
                  Your Profile
                </Link>
              </li>
              <li>
                <Link to="/addresses" className="hover:text-[#D33401] transition-colors">
                  Saved Addresses
                </Link>
              </li>
              <li>
                <Link to="/signin" className="hover:text-[#D33401] transition-colors">
                  Mobile OTP Sign In
                </Link>
              </li>
            </ul>
          </div>

          {/* Partner Links */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-stone-500">
              For Restaurants
            </h3>
            <ul className="space-y-2 text-xs font-bold text-[#18181B]">
              <li>
                <Link to="/staff" className="hover:text-[#D33401] transition-colors">
                  Staff POS &amp; KDS Login
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="hover:text-[#D33401] transition-colors cursor-pointer text-left font-bold"
                >
                  Verify Table QR Code
                </button>
              </li>
            </ul>
            <p className="text-[11px] text-stone-500 leading-relaxed pt-1">
              Powered by MenzaPOS real-time dining, delivery discovery &amp; GST digital invoicing.
            </p>
          </div>
        </div>

        <div className="mt-8 pt-5 border-t border-[#EFEAE1] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-semibold text-stone-500">
          <span>&copy; {new Date().getFullYear()} MenzaOrder. Direct Restaurant Commerce.</span>
          <span>Built with Source Serif 4 &amp; Hanken Grotesk · Real-Time Kitchen Sync</span>
        </div>
      </div>
    </footer>
  );
}
