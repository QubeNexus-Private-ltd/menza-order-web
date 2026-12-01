import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  HelpCircle,
  LogOut,
  MapPin,
  Package,
  QrCode,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import { getEffectiveOrderStatus, isTerminalOrderStatus } from '@shared/orderStatus';

export default function ProfilePage() {
  const {
    savedCustomer,
    customerLocation,
    localOrders,
    setAuthModalOpen,
    setLocationModalOpen,
    setScannerOpen,
    logoutCustomer,
    showToast,
  } = useMarketplace();

  const [addresses, setAddresses] = useState<any[]>([]);
  const [showAddresses, setShowAddresses] = useState(false);

  useEffect(() => {
    const phone = savedCustomer?.mobileNumber || '';
    api
      .getCustomerDeliveryAddresses(phone)
      .then((res) => setAddresses(Array.isArray(res) ? res : []))
      .catch(() => {});
  }, [savedCustomer?.mobileNumber]);

  const activeCount = localOrders.filter(
    (o) => !isTerminalOrderStatus(getEffectiveOrderStatus(o))
  ).length;

  const initials = (savedCustomer?.name || 'Guest Diner')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0].toUpperCase())
    .join('');

  const handleDeleteAddress = async (addrId: number) => {
    if (!window.confirm('Delete this saved delivery address?')) return;
    try {
      await api.deleteCustomerDeliveryAddress(addrId, savedCustomer?.mobileNumber || '');
      setAddresses((prev) => prev.filter((a) => Number(a.id) !== Number(addrId)));
      showToast('Saved address removed.', 'info');
    } catch {
      showToast('Unable to remove address right now.', 'error');
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-6 py-6 pb-28 space-y-5">
      {/* User Identity Card */}
      <section className="rounded-3xl bg-white border border-[#EAE5DC] p-5 shadow-2xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF1EC] border border-[#FFDCD0] text-[#D33401] font-black text-lg flex items-center justify-center shrink-0">
            {initials || <User className="w-6 h-6" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-black text-[#18181B] truncate">
                {savedCustomer?.name || 'Guest Diner'}
              </h1>
              {savedCustomer && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Verified
                </span>
              )}
            </div>
            <p className="text-xs text-[#747878] truncate mt-0.5">
              {savedCustomer?.mobileNumber
                ? `+91 ${savedCustomer.mobileNumber}`
                : 'Sign in with mobile OTP to sync orders & saved addresses'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold shrink-0 cursor-pointer"
        >
          {savedCustomer ? 'Account' : 'Sign In'}
        </button>
      </section>

      {/* Account & Ordering Rows */}
      <section className="rounded-3xl bg-white border border-[#EAE5DC] divide-y divide-[#F2EEE8] overflow-hidden shadow-2xs">
        <Link
          to="/orders"
          className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FAF7F2] transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FFF1EC] text-[#D33401] flex items-center justify-center shrink-0">
              <Package className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#18181B]">My Orders &amp; Bills</div>
              <div className="text-xs text-[#747878]">
                {activeCount > 0
                  ? `${activeCount} active order${activeCount === 1 ? '' : 's'} • View invoice & reorder`
                  : `${localOrders.length} saved orders • Reorder in 1 tap`}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#747878]" />
        </Link>

        <button
          type="button"
          onClick={() => setLocationModalOpen(true)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <MapPin className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#18181B]">Default Area / Location</div>
              <div className="text-xs text-[#747878] truncate">
                {customerLocation?.label || 'Tap to set your delivery pin or search street'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#747878] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setShowAddresses((p) => !p)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <MapPin className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#18181B]">
                Saved Delivery Addresses ({addresses.length})
              </div>
              <div className="text-xs text-[#747878]">Manage pinned doorstep locations</div>
            </div>
          </div>
          <ChevronRight
            className={`w-4 h-4 text-[#747878] transition-transform ${
              showAddresses ? 'rotate-90' : ''
            }`}
          />
        </button>

        {showAddresses && (
          <div className="px-5 py-3 bg-[#FAF7F2] space-y-2">
            {addresses.length === 0 ? (
              <p className="text-xs text-[#747878] py-2">
                No saved delivery addresses yet. Save one cleanly during your next delivery checkout.
              </p>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-xl bg-white border border-[#EAE5DC] p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#18181B]">
                      {addr.label || 'Saved'}
                    </div>
                    <div className="text-[11px] text-[#52525B] mt-0.5">
                      {[addr.houseFlatFloor, addr.landmark, addr.city, addr.pincode]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(addr.id)}
                    aria-label="Delete address"
                    className="p-2 rounded-lg text-[#747878] hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <QrCode className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#18181B]">Scan Table or Store QR</div>
              <div className="text-xs text-[#747878]">Order directly at a table without counter wait</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#747878]" />
        </button>

        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#18181B]">Direct Menu Ordering</div>
              <div className="text-xs text-[#747878]">
                Zero commission markups • Delivery options reflect each restaurant&apos;s live settings
              </div>
            </div>
          </div>
        </div>
      </section>

      {savedCustomer && (
        <button
          type="button"
          onClick={logoutCustomer}
          className="w-full py-3 rounded-2xl border border-red-200 bg-white text-red-600 text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      )}
    </div>
  );
}
