import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, Home, LocateFixed, MapPin, Navigation, X, Loader2, Check } from 'lucide-react';
import DeliveryLocationMap from './DeliveryLocationMap';
import { useMarketplace } from '../context/MarketplaceContext';
import * as api from '../services/api';
import { reverseGeocodeLocation } from '../services/googleMaps';

interface LocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_PIN = { lat: 12.9716, lng: 77.5946 };

export default function LocationPickerModal({ isOpen, onClose }: LocationPickerModalProps) {
  const {
    savedCustomer,
    selectedDeliveryAddress,
    setSelectedDeliveryAddress,
    customerLocation,
    setCustomerLocation,
    showToast,
  } = useMarketplace();
  const [lat, setLat] = useState<number>(customerLocation?.lat ?? DEFAULT_PIN.lat);
  const [lng, setLng] = useState<number>(customerLocation?.lng ?? DEFAULT_PIN.lng);
  const [resolvedLabel, setResolvedLabel] = useState<string>(customerLocation?.label || '');
  const [resolvedCity, setResolvedCity] = useState<string>(customerLocation?.city || '');
  const [resolving, setResolving] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setLat(customerLocation?.lat ?? DEFAULT_PIN.lat);
    setLng(customerLocation?.lng ?? DEFAULT_PIN.lng);
    setResolvedLabel(customerLocation?.label || '');
    setResolvedCity(customerLocation?.city || '');

    const cleanPhone = api.sanitizeIndianMobile(
      savedCustomer?.mobileNumber || savedCustomer?.mobile || ''
    );
    if (cleanPhone) {
      api
        .getCustomerDeliveryAddresses(cleanPhone)
        .then((res) => setSavedAddresses(Array.isArray(res) ? res : []))
        .catch(() => setSavedAddresses([]));
    } else {
      setSavedAddresses([]);
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, customerLocation, savedCustomer?.mobileNumber, savedCustomer?.mobile, onClose]);

  const lookupAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
    };
  }, []);

  const reverseLookup = async (nextLat: number, nextLng: number) => {
    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setResolving(true);
    try {
      const parsed = await reverseGeocodeLocation(nextLat, nextLng, controller.signal);
      if (controller.signal.aborted) return;
      if (parsed) {
        setResolvedLabel(parsed.address || parsed.displayName);
        setResolvedCity(parsed.city || '');
      }
    } catch {
      // Non-fatal fallback
    } finally {
      if (!controller.signal.aborted) {
        setResolving(false);
      }
    }
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS is unavailable in this browser. Search or pin your area on the map.', 'warning');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setDetectingGps(false);
        void reverseLookup(nextLat, nextLng);
      },
      () => {
        setDetectingGps(false);
        showToast('Location permission denied. Search your street/pincode below.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Choose your delivery location"
    >
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#E7E1DA] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F2EEE8]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFF4EC] flex items-center justify-center text-[#E85D04]">
              <MapPin className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#18181B]">Choose Your Delivery Location</h3>
              <p className="text-[11px] text-[#747878]">
                See nearby restaurants, exact delivery times & serviceability
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location picker"
            className="p-2 rounded-full text-[#747878] hover:bg-zinc-100 hover:text-[#18181B]"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 max-h-[82vh] overflow-y-auto">
          {savedAddresses.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#747878]">
                Your Saved Addresses
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {savedAddresses.map((addr: any) => {
                  const isActive = Number(selectedDeliveryAddress?.id) === Number(addr.id);
                  const lower = String(addr.label || '').toLowerCase();
                  const AddrIcon = lower.includes('home')
                    ? Home
                    : lower.includes('work') || lower.includes('office')
                    ? Briefcase
                    : MapPin;
                  const shortLine =
                    addr.formattedAddress ||
                    addr.fullAddress ||
                    [addr.houseFlatFloor, addr.city].filter(Boolean).join(', ');
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setSelectedDeliveryAddress(addr);
                        const nextLat = Number(addr.latitude);
                        const nextLng = Number(addr.longitude);
                        if (Number.isFinite(nextLat) && Number.isFinite(nextLng) && nextLat !== 0) {
                          setCustomerLocation({
                            lat: nextLat,
                            lng: nextLng,
                            label: shortLine || addr.label || 'Saved Address',
                            city: addr.city || undefined,
                          });
                        }
                        showToast(`Delivering to ${addr.label || 'Saved Address'}`, 'success');
                        onClose();
                      }}
                      className={`shrink-0 max-w-[230px] rounded-xl border px-3 py-2 text-left flex items-center gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#E85D04] bg-[#FFF7F4]'
                          : 'border-[#EAE5DC] bg-[#FAF7F2] hover:bg-white'
                      }`}
                    >
                      <AddrIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-[#E85D04]' : 'text-[#52525B]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-[#18181B] truncate">
                          {addr.label || 'Saved'}
                        </div>
                        <div className="text-[10px] text-[#747878] truncate">{shortLine}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleUseCurrentGps}
              disabled={detectingGps}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer disabled:opacity-60"
            >
              {detectingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>{detectingGps ? 'Detecting GPS...' : 'Use Current GPS Location'}</span>
            </button>

            <span className="text-[11px] font-mono text-[#747878]">
              {lat.toFixed(4)}, {lng.toFixed(4)}
            </span>
          </div>

          <DeliveryLocationMap
            latitude={lat}
            longitude={lng}
            height={250}
            showSearchBar
            onChangeLocation={(nextLat, nextLng) => {
              setLat(nextLat);
              setLng(nextLng);
              void reverseLookup(nextLat, nextLng);
            }}
          />

          <div className="rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#334155]">
            {resolving ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#E85D04] shrink-0" />
            ) : (
              <Navigation className="w-4 h-4 text-[#E85D04] shrink-0" />
            )}
            <span className="font-semibold truncate">
              {resolving
                ? 'Resolving selected address...'
                : resolvedLabel || `Selected Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E0DDD8] text-xs font-bold text-[#747878] hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerLocation({
                  lat,
                  lng,
                  label: resolvedLabel || resolvedCity || `Area (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
                  city: resolvedCity || undefined,
                });
                showToast('Delivery location updated!', 'success');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-xs font-extrabold text-white shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Confirm Location</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
