import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Edit3,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  FileText,
  Trash2,
  User,
  X,
} from 'lucide-react';
import * as api from '../services/api';
import { ENV } from '../config/env';
import { useMarketplace } from '../context/MarketplaceContext';
import { getEffectiveOrderStatus, isTerminalOrderStatus } from '@shared/orderStatus';

export default function ProfilePage() {
  const {
    savedCustomer,
    setSavedCustomerState,
    localOrders,
    activeOrder,
    logoutCustomer,
    showToast,
  } = useMarketplace();

  const [addressesCount, setAddressesCount] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  const hasCustomName =
    Boolean(savedCustomer?.name?.trim()) &&
    !api.isPlaceholderCustomerName(savedCustomer?.name || '');

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftName.trim();
    if (!clean) return;
    const updated = api.updateSavedCustomerName(clean);
    if (updated) setSavedCustomerState(updated);
    setEditingName(false);
    showToast('Display name updated!', 'success');
  };

  useEffect(() => {
    const phone = api.sanitizeIndianMobile(
      savedCustomer?.mobileNumber || savedCustomer?.mobile || ''
    );
    if (!phone) {
      setAddressesCount(0);
      return;
    }
    let active = true;
    api
      .getCustomerDeliveryAddresses(phone)
      .then((res) => {
        if (active) setAddressesCount(Array.isArray(res) ? res.length : 0);
      })
      .catch(() => {
        if (active) setAddressesCount(0);
      });
    return () => {
      active = false;
    };
  }, [savedCustomer?.mobileNumber, savedCustomer?.mobile]);

  const activeOrders = useMemo(() => {
    const seen = new Set<number>();
    const list: any[] = [];
    [...(activeOrder ? [activeOrder] : []), ...localOrders].forEach((o: any) => {
      const id = Number(o?.id || o?.orderId || 0);
      if (id && !seen.has(id) && !isTerminalOrderStatus(getEffectiveOrderStatus(o))) {
        seen.add(id);
        list.push(o);
      }
    });
    return list;
  }, [activeOrder, localOrders]);

  const latestActiveOrder = activeOrders[0] || null;
  const cleanPhone = api.sanitizeIndianMobile(
    savedCustomer?.mobileNumber || savedCustomer?.mobile || ''
  );

  const displayName = savedCustomer
    ? hasCustomName
      ? savedCustomer.name
      : 'Customer'
    : 'Guest Diner';

  const initials = (hasCustomName ? savedCustomer?.name : 'Menza')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0].toUpperCase())
    .join('');

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-28 md:pb-12 space-y-4">
      {/* Clean Identity Card */}
      <section className="rounded-3xl bg-white border border-[#EAE5DC] p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF4EC] border border-[#F7DEC9] text-[#E85D04] font-black text-lg flex items-center justify-center shrink-0">
              {savedCustomer ? initials || <User className="w-6 h-6" /> : <User className="w-6 h-6" />}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-[#18181B] truncate">
                  {displayName}
                </h1>
                {savedCustomer && (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7F0EA] border border-[#CBE0D2] text-[10px] font-extrabold text-[#2F4B37] shrink-0">
                      <ShieldCheck className="w-3 h-3 text-[#3E5845]" />
                      Verified
                    </span>
                    {!editingName && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(hasCustomName ? savedCustomer.name : '');
                          setEditingName(true);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E85D04] hover:underline cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{hasCustomName ? 'Edit name' : 'Add your name'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              <p className="text-xs text-[#747878] truncate mt-0.5 tabular-nums">
                {cleanPhone
                  ? `+91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}`
                  : 'Sign in with your mobile number to sync orders & addresses'}
              </p>
            </div>
          </div>

          {!savedCustomer && (
            <Link
              to="/signin"
              state={{
                returnTo: '/profile',
                reason: 'Enter your mobile number to sync orders, GST invoices & saved addresses.',
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs font-extrabold shrink-0 transition-all no-underline inline-flex items-center gap-1.5 shadow-2xs"
            >
              <span>Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {savedCustomer && editingName && (
          <form onSubmit={handleSaveName} className="pt-3 border-t border-[#F2EEE8] flex items-center gap-2">
            <input
              type="text"
              autoFocus
              maxLength={50}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Enter your name"
              className="flex-1 h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-xs font-semibold text-[#18181B] focus:border-[#E85D04] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draftName.trim()}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingName(false)}
              aria-label="Cancel name edit"
              className="h-10 w-10 rounded-xl border border-[#E0DDD8] text-[#747878] hover:bg-[#FAF7F2] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        )}
      </section>

      {/* Live Active Order Callout (only shown when an order is in progress) */}
      {latestActiveOrder && (
        <Link
          to={`/track/${latestActiveOrder.id || latestActiveOrder.orderId}`}
          className="rounded-2xl bg-[#18181B] hover:bg-[#27272A] text-white px-5 py-4 flex items-center justify-between gap-3 shadow-sm transition-colors no-underline"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">
                Live Order #{latestActiveOrder.id || latestActiveOrder.orderId} ·{' '}
                {getEffectiveOrderStatus(latestActiveOrder)}
              </div>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                {latestActiveOrder.restaurantName || 'Tap to track kitchen status & bill'}
              </div>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[#FF6B3D] inline-flex items-center gap-1 shrink-0">
            <span>Track</span>
            <ChevronRight className="w-4 h-4" />
          </span>
        </Link>
      )}

      {/* Primary Profile Shortcuts (No Duplicate QR / Location / Filler Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <Link
          to="/orders"
          className="rounded-2xl bg-white border border-[#EAE5DC] hover:border-[#E85D04]/50 p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs transition-all no-underline group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF4EC] text-[#E85D04] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black text-[#18181B] group-hover:text-[#E85D04] transition-colors">
                My Orders &amp; Bills
              </div>
              <div className="text-xs text-[#747878] mt-0.5 truncate">
                {activeOrders.length > 0
                  ? `${activeOrders.length} active · ${localOrders.length} total`
                  : localOrders.length > 0
                  ? `${localOrders.length} saved order${localOrders.length === 1 ? '' : 's'}`
                  : 'Invoices & 1-tap reorder'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#747878] group-hover:text-[#E85D04] shrink-0 transition-colors" />
        </Link>

        <Link
          to="/addresses"
          className="rounded-2xl bg-white border border-[#EAE5DC] hover:border-[#E85D04]/50 p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs transition-all no-underline group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#E7F0EA] text-[#2F4B37] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black text-[#18181B] group-hover:text-[#E85D04] transition-colors">
                Saved Addresses
              </div>
              <div className="text-xs text-[#747878] mt-0.5 truncate">
                {savedCustomer
                  ? addressesCount > 0
                    ? `${addressesCount} saved pin${addressesCount === 1 ? '' : 's'} (Home, Work)`
                    : 'Add your delivery address'
                  : 'Manage delivery addresses'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#747878] group-hover:text-[#E85D04] shrink-0 transition-colors" />
        </Link>
      </section>

      {/* Legal, Policies & Account Deletion (Play Store / App Store / DPDP Compliance) */}
      <section className="rounded-3xl bg-white border border-[#EAE5DC] shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2EEE8] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#E85D04]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-[#18181B]">
              Legal, Policies &amp; Account
            </h2>
          </div>
          <span className="text-[10.5px] font-bold text-[#747878]">Menza Platform</span>
        </div>
        <div className="divide-y divide-[#F2EEE8]">
          {[
            { to: '/terms', label: 'Terms of Service', desc: 'Ordering & platform usage terms' },
            { to: '/privacy', label: 'Privacy Policy', desc: 'DPDP Act 2023 data & consent notice' },
            { to: '/refund-policy', label: 'Cancellation & Refund Policy', desc: 'Order refund & payout timelines' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF7F2] transition-colors no-underline group"
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-[13px] font-extrabold text-[#18181B] group-hover:text-[#E85D04] transition-colors">
                  {item.label}
                </div>
                <div className="text-[11px] text-[#747878] mt-0.5">{item.desc}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#747878] group-hover:text-[#E85D04] shrink-0" />
            </Link>
          ))}
          <Link
            to="/delete-account"
            className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-red-50/60 transition-colors no-underline group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Trash2 className="w-4 h-4 text-red-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-[13px] font-extrabold text-red-600">
                  Delete Account &amp; Data
                </div>
                <div className="text-[11px] text-[#747878] mt-0.5">
                  Request permanent removal of your customer profile
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-red-400 shrink-0" />
          </Link>
        </div>
        <div className="px-5 py-2.5 bg-[#FAF7F2] border-t border-[#F2EEE8] text-[10.5px] text-[#747878]">
          Ordering &amp; POS software powered by <strong className="text-[#52525B]">Menza</strong> ({ENV.PLATFORM_LEGAL_NAME})
        </div>
      </section>

      {/* Sign Out (when signed in) */}
      {savedCustomer && (
        <button
          type="button"
          onClick={logoutCustomer}
          className="w-full h-11 rounded-2xl border border-red-200 bg-white hover:bg-red-50 text-xs font-extrabold text-red-600 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      )}
    </div>
  );
}
