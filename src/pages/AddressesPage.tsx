import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Edit3,
  Home,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatDeliveryAddressLine } from '../hooks/useDeliveryState';

export default function AddressesPage() {
  const navigate = useNavigate();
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

  const handleUseForDelivery = (addr: any) => {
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
    navigate('/delivery');
  };

  const getAddrLabelIcon = (label?: string) => {
    const lower = String(label || '').toLowerCase();
    if (lower.includes('home')) return Home;
    if (lower.includes('work') || lower.includes('office')) return Briefcase;
    return MapPin;
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-28 md:pb-12 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/profile"
            className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#D33401] hover:text-[#D33401] transition-colors shadow-2xs shrink-0"
            aria-label="Back to profile"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#18181B] tracking-tight">
              Saved Addresses
            </h1>
            <p className="text-xs text-[#747878]">
              {savedCustomer
                ? `Manage delivery locations for +91 ${api.sanitizeIndianMobile(
                    savedCustomer.mobileNumber || ''
                  )}`
                : 'Sign in to sync addresses across devices'}
            </p>
          </div>
        </div>

        <Link
          to="/addresses/new"
          state={{ returnTo: '/addresses' }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold shadow-2xs transition-colors no-underline"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Address</span>
        </Link>
      </div>

      {/* Addresses List */}
      {loading ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-[#747878]">
          <Loader2 className="w-6 h-6 animate-spin text-[#D33401]" />
          <span>Loading your saved addresses...</span>
        </div>
      ) : addresses.length === 0 ? (
        <section className="rounded-3xl bg-white border border-[#EAE5DC] p-8 sm:p-10 text-center space-y-3 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1EC] text-[#D33401] flex items-center justify-center mx-auto">
            <MapPin className="w-6 h-6" />
          </div>
          <h2 className="text-base font-black text-[#18181B]">No Saved Addresses Yet</h2>
          <p className="text-xs text-[#747878] max-w-sm mx-auto leading-relaxed">
            Pin your Home or Work address once so checkout takes seconds next time.
          </p>
          <Link
            to="/addresses/new"
            state={{ returnTo: '/addresses' }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold no-underline"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Address</span>
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {addresses.map((addr) => {
            const Icon = getAddrLabelIcon(addr.label);
            const isSelected = Number(selectedDeliveryAddress?.id) === Number(addr.id);
            return (
              <article
                key={addr.id}
                className={`rounded-2xl bg-white border p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs transition-all ${
                  isSelected ? 'border-[#D33401] ring-1 ring-[#D33401]/20' : 'border-[#EAE5DC]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#D33401] text-white'
                        : 'bg-[#FAF7F2] border border-[#EAE5DC] text-[#52525B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-[#18181B]">
                        {addr.label || 'Saved Address'}
                      </span>
                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7F0EA] text-[#2F4B37] text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3 text-[#3E5845]" />
                          Default
                        </span>
                      )}
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF1EC] text-[#D33401] text-[10px] font-extrabold">
                          <CheckCircle2 className="w-3 h-3" />
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      {formatDeliveryAddressLine(addr)}
                    </p>
                    {(addr.recipientName || addr.mobileNumber) && (
                      <p className="text-[11px] text-[#747878] font-semibold">
                        {[addr.recipientName, addr.mobileNumber ? `+91 ${api.sanitizeIndianMobile(addr.mobileNumber)}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F2EEE8] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleUseForDelivery(addr)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#FAF7F2] hover:bg-[#FFF7F4] border border-[#E0DDD8] hover:border-[#D33401] text-xs font-extrabold text-[#18181B] hover:text-[#D33401] transition-colors cursor-pointer"
                  >
                    Use for Delivery
                  </button>

                  <div className="flex items-center gap-1">
                    <Link
                      to={`/addresses/edit/${addr.id}`}
                      state={{ returnTo: '/addresses', address: addr }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-[#52525B] hover:bg-[#FAF7F2] hover:text-[#18181B] no-underline"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(addr.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {deleteConfirmId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xl">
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
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
