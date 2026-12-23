import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  QrCode,
  ShieldCheck,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import * as api from '../services/api';

export interface DirectQrEntryScreenProps {
  onOpenScanner: () => void;
  isInvalidRestaurant?: boolean;
}

/**
 * Pure B2B SaaS root view shown when central marketplace discovery is disabled.
 * Allows guests to scan a restaurant QR code, enter a restaurant storefront slug,
 * or reopen stores they have previously ordered from, without exposing central marketplace discovery.
 */
export default function DirectQrEntryScreen({
  onOpenScanner,
  isInvalidRestaurant = false,
}: DirectQrEntryScreenProps) {
  const navigate = useNavigate();
  const [slugInput, setSlugInput] = useState('');
  const recentStores = React.useMemo(() => api.getRecentRestaurants() || [], []);

  const handleOpenSlug = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = slugInput
      .trim()
      .replace(/^https?:\/\/[^/]+\//i, '')
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    if (!cleaned) return;
    navigate(`/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16 pb-28 md:pb-14 space-y-8">
      <section className="rounded-3xl bg-white border border-[#EAE5DC] p-6 sm:p-10 shadow-2xs text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#FFF4EC] border border-[#F7DEC9] text-[#E85D04] flex items-center justify-center mx-auto">
          <UtensilsCrossed className="w-8 h-8" />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] border border-[#EAE5DC] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#E85D04]" />
          <span>Direct Restaurant Ordering Software</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#18181B]">
          Scan Restaurant QR or Open Direct Store Link
        </h1>
        <p className="text-sm text-[#6B7280] max-w-lg mx-auto leading-relaxed">
          Place Dine-In, Self Pickup, or Delivery orders directly with your partner restaurant—no middleman markups.
        </p>

        {isInvalidRestaurant && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700 max-w-md mx-auto">
            That restaurant QR or link could not be loaded. Please scan a fresh table/counter QR or enter the exact store slug below.
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenScanner}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E85D04] hover:bg-[#D94E04] text-white px-6 py-3.5 text-sm font-extrabold shadow-sm cursor-pointer transition-colors"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan Restaurant / Table QR</span>
          </button>
          <Link
            to="/orders"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E0DDD8] bg-[#FAF7F2] hover:bg-stone-100 text-[#18181B] px-5 py-3.5 text-sm font-bold no-underline transition-colors"
          >
            <span>Track My Orders</span>
            <ArrowRight className="w-4 h-4 text-[#E85D04]" />
          </Link>
        </div>

        <form onSubmit={handleOpenSlug} className="max-w-md mx-auto pt-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#747878] mb-1.5 text-left">
            Have a restaurant web link?
          </label>
          <div className="flex items-center rounded-2xl border border-[#E0DDD8] bg-[#FAF7F2] overflow-hidden focus-within:border-[#E85D04] focus-within:bg-white">
            <span className="pl-3.5 pr-1 text-xs font-bold text-[#747878] select-none shrink-0">
              /
            </span>
            <input
              type="text"
              value={slugInput}
              onChange={(e) => setSlugInput(e.target.value)}
              placeholder="spice-villa"
              className="w-full bg-transparent py-2.5 px-1 text-sm font-semibold text-[#18181B] outline-none"
            />
            <button
              type="submit"
              className="m-1 rounded-xl bg-[#18181B] hover:bg-black text-white px-4 py-2 text-xs font-extrabold cursor-pointer shrink-0"
            >
              Open Menu
            </button>
          </div>
        </form>
      </section>

      {recentStores.length > 0 && (
        <section className="rounded-3xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#E85D04]" />
            <h2 className="text-sm font-black text-[#18181B]">Your Recent Stores</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recentStores.slice(0, 4).map((store: any) => {
              const targetUrl = store.storeSlug
                ? `/${encodeURIComponent(store.storeSlug)}`
                : `/store/${encodeURIComponent(store.encryptedRestaurantId || String(store.restaurantId))}`;
              return (
                <Link
                  key={`${store.restaurantId}_${store.storeSlug || store.encryptedRestaurantId}`}
                  to={targetUrl}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2] hover:border-[#E85D04] p-3.5 no-underline transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[#18181B] truncate">
                      {store.restaurantName}
                    </div>
                    {(store.city || store.address) && (
                      <div className="text-[11px] text-[#747878] truncate">
                        {store.city || store.address}
                      </div>
                    )}
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#E85D04] shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <footer className="text-center space-y-2 text-[11px] text-[#6B7280] pt-3">
        <div className="font-semibold text-[#52525B]">
          Ordering &amp; POS software powered by Menza (Qubenexus Technologies Private Limited)
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-bold text-[#18181B]">
          <Link to="/terms" className="hover:text-[#E85D04] no-underline text-[#18181B]">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-[#E85D04] no-underline text-[#18181B]">Privacy Policy</Link>
          <Link to="/refund-policy" className="hover:text-[#E85D04] no-underline text-[#18181B]">Cancellation &amp; Refunds</Link>
          <Link to="/delete-account" className="hover:text-[#E85D04] no-underline text-[#18181B]">Delete Account</Link>
        </div>
      </footer>
    </div>
  );
}
