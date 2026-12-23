import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  Briefcase,
  Check,
  Edit3,
  Home,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatDeliveryAddressLine, getAddressLabelType } from '../hooks/useDeliveryState';

interface AddressRouteState {
  returnTo?: string;
  selectionMode?: boolean;
}

const LABEL_ICON_MAP = {
  home: Home,
  work: Briefcase,
  pin: MapPin,
} as const;

const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

export default function AddressesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = location.state as AddressRouteState | null;

  const isSelectionRoute =
    location.pathname.toLowerCase().startsWith('/delivery/addresses') ||
    Boolean(routeState?.selectionMode) ||
    routeState?.returnTo === '/delivery' ||
    routeState?.returnTo === '/checkout';

  const returnTo = routeState?.returnTo || (isSelectionRoute ? '/delivery' : '/profile');
  const currentRoutePath = isSelectionRoute ? '/delivery/addresses' : '/addresses';

  const {
    savedCustomer,
    selectedDeliveryAddress,
    setSelectedDeliveryAddress,
    setCustomerLocation,
    setPreferredOrderMode,
    showToast,
  } = useMarketplace();

  const [addresses, setAddresses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const phone = api.sanitizeIndianMobile(savedCustomer?.mobileNumber || '');
    setLoading(true);
    api
      .getCustomerDeliveryAddresses(phone)
      .then((res) => {
        if (active) setAddresses(Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (active) setAddresses([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [savedCustomer?.mobileNumber]);

  const mergedAddresses = useMemo(() => {
    if (!selectedDeliveryAddress) return addresses;
    const exists = addresses.some(
      (a) => Number(a.id) === Number(selectedDeliveryAddress.id)
    );
    return exists
      ? addresses.map((a) =>
          Number(a.id) === Number(selectedDeliveryAddress.id)
            ? { ...a, ...selectedDeliveryAddress }
            : a
        )
      : [selectedDeliveryAddress, ...addresses];
  }, [addresses, selectedDeliveryAddress]);

  const handleConfirmDelete = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    try {
      await api.deleteCustomerDeliveryAddress(
        id,
        api.sanitizeIndianMobile(savedCustomer?.mobileNumber || '')
      );
      setAddresses((prev) => prev.filter((a) => Number(a.id) !== Number(id)));
      if (Number(selectedDeliveryAddress?.id) === Number(id)) {
        setSelectedDeliveryAddress(null);
      }
      showToast('Saved address removed.', 'info');
    } catch {
      showToast('Unable to remove address right now.', 'error');
    }
  };

  const handleSelectAddress = (addr: any) => {
    setSelectedDeliveryAddress(addr);
    setPreferredOrderMode('delivery');
    const latNum = Number(addr.latitude);
    const lngNum = Number(addr.longitude);
    if (Number.isFinite(latNum) && Number.isFinite(lngNum) && latNum !== 0 && lngNum !== 0) {
      setCustomerLocation(
        {
          lat: latNum,
          lng: lngNum,
          label: addr.formattedAddress || addr.fullAddress || addr.city || addr.label || 'Delivery Pin',
          city: addr.city || undefined,
        },
        true
      );
    }
    showToast(`${addr.label || 'Delivery'} address selected.`, 'success');
    navigate(isSelectionRoute ? returnTo : '/delivery');
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: SMOOTH_EASE }}
        className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-28 md:pb-14 space-y-5"
      >
        {/* Editorial Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              to={returnTo}
              className="w-10 h-10 rounded-full bg-white border border-[#E6DFD5] flex items-center justify-center text-[#18181B] hover:border-[#E85D04] hover:text-[#E85D04] hover:-translate-x-0.5 transition-all shadow-2xs shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </Link>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#E85D04]">
                {isSelectionRoute ? 'Delivery Destination' : 'Address Book'}
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight truncate">
                {isSelectionRoute ? 'Select Delivery Address' : 'Saved Addresses'}
              </h1>
            </div>
          </div>

          <Link
            to="/addresses/new"
            state={{
              returnTo: currentRoutePath,
              finalReturnTo: isSelectionRoute ? returnTo : undefined,
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-extrabold shadow-[0_8px_18px_-6px_rgba(232,93,4,0.45)] transition-all active:scale-[0.98] no-underline shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New</span>
          </Link>
        </header>

        {!savedCustomer && (
          <div className="rounded-2xl bg-white border border-[#EAE4DC] px-4 py-3 flex items-center justify-between gap-3 shadow-2xs">
            <span className="text-xs text-[#52525B] flex items-center gap-2">
              <User className="w-4 h-4 text-[#E85D04] shrink-0" />
              Sign in with OTP to sync saved addresses
            </span>
            <Link
              to="/signin"
              state={{
                returnTo: currentRoutePath,
                reason: 'Sign in with mobile OTP to sync and manage your saved delivery addresses.',
              }}
              className="text-xs font-extrabold text-[#E85D04] hover:underline no-underline shrink-0"
            >
              Sign In →
            </Link>
          </div>
        )}

        {/* Single-Column Clean Picker List */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-[#747878]">
            <Loader2 className="w-6 h-6 animate-spin text-[#E85D04]" />
            <span>Loading saved addresses...</span>
          </div>
        ) : mergedAddresses.length === 0 ? (
          <section className="rounded-3xl bg-white border border-[#EAE4DC] p-9 text-center space-y-3.5 shadow-[0_14px_34px_-22px_rgba(24,24,27,0.12)]">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4EC] text-[#E85D04] flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#18181B]">
              No Delivery Addresses Yet
            </h2>
            <p className="text-xs text-[#747878] max-w-sm mx-auto leading-relaxed">
              Pin your Home or Work location on the map once so doorstep delivery takes seconds.
            </p>
            <Link
              to="/addresses/new"
              state={{
                returnTo: currentRoutePath,
                finalReturnTo: isSelectionRoute ? returnTo : undefined,
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-extrabold no-underline shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Address</span>
            </Link>
          </section>
        ) : (
          <div className="rounded-[24px] bg-white border border-[#EAE4DC] divide-y divide-[#F2ECE3] overflow-hidden shadow-[0_16px_42px_-24px_rgba(24,24,27,0.14)]">
            {mergedAddresses.map((addr, idx) => {
              const Icon = LABEL_ICON_MAP[getAddressLabelType(addr.label)];
              const isSelected = Number(selectedDeliveryAddress?.id) === Number(addr.id);
              const isSavedInServerList = addresses.some(
                (s) => Number(s.id) === Number(addr.id)
              );

              return (
                <motion.div
                  key={addr.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2), ease: SMOOTH_EASE }}
                  className={`p-4 sm:p-5 flex items-start justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-[#FFF9F6]' : 'bg-white hover:bg-[#FCFBF9]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectAddress(addr)}
                    className="flex items-start gap-3.5 text-left flex-1 min-w-0 cursor-pointer active:scale-[0.995] transition-transform"
                  >
                    {/* Crisp Radio Circle Indicator */}
                    <span
                      className={`mt-1 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'border-[#E85D04] bg-[#E85D04] text-white'
                          : 'border-[#D4CFC7] bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>

                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#E85D04] text-white shadow-2xs'
                          : 'bg-[#FAF7F2] border border-[#EAE4DC] text-[#52525B]'
                      }`}
                    >
                      <Icon className="w-4.5 h-4.5" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-[#18181B]">
                          {addr.label || 'Saved Address'}
                        </span>
                        {addr.isDefault && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#EEF5F0] text-[#2F4B37] text-[10px] font-bold">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            Default
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#52525B] leading-relaxed">
                        {formatDeliveryAddressLine(addr)}
                      </p>

                      {(addr.recipientName || addr.mobileNumber) && (
                        <p className="text-[11px] text-[#747878] font-semibold">
                          {[
                            addr.recipientName,
                            addr.mobileNumber
                              ? `+91 ${api.sanitizeIndianMobile(addr.mobileNumber)}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      <span className="inline-block pt-0.5 text-xs font-extrabold text-[#E85D04]">
                        {isSelectionRoute ? 'Deliver to this address →' : 'Use for delivery →'}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <Link
                      to={`/addresses/edit/${addr.id}`}
                      state={{
                        returnTo: currentRoutePath,
                        finalReturnTo: isSelectionRoute ? returnTo : undefined,
                        address: addr,
                      }}
                      aria-label="Edit address"
                      className="p-2 rounded-lg text-[#747878] hover:text-[#18181B] hover:bg-[#F5F2EC] transition-colors"
                    >
                      <Edit3 className="w-4 h-4" />
                    </Link>
                    {isSavedInServerList && (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(addr.id)}
                        aria-label="Delete saved address"
                        className="p-2 rounded-lg text-[#747878] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        <AnimatePresence>
          {deleteConfirmId !== null && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                className="w-full max-w-sm rounded-2xl bg-white border border-[#EAE4DC] p-5 space-y-4 shadow-xl"
              >
                <h3 className="text-sm font-black text-[#18181B]">Remove saved address?</h3>
                <p className="text-xs text-[#52525B]">
                  This delivery address will be removed from your saved account book.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(null)}
                    className="px-4 py-2 rounded-xl border border-[#E0DDD8] text-xs font-bold text-[#52525B] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmDelete()}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </MotionConfig>
  );
}
