import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Home,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Signpost,
  User,
} from 'lucide-react';
import DeliveryLocationMap from '../components/DeliveryLocationMap';
import { useMarketplace } from '../context/MarketplaceContext';
import * as api from '../services/api';
import { reverseGeocodeLocation } from '../services/googleMaps';
import { resolveIndianStateCode } from '@shared/cartUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';
const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

export default function NewAddressPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { addressId } = useParams<{ addressId?: string }>();
  const isEditingExisting = Boolean(addressId);

  const {
    catalog,
    cartItems,
    savedCustomer,
    customerLocation,
    setCustomerLocation,
    setSelectedDeliveryAddress,
    setPreferredOrderMode,
    showToast,
  } = useMarketplace();

  const routeState = location.state as { returnTo?: string; finalReturnTo?: string; address?: any } | null;
  const returnTo: string = routeState?.returnTo || '/delivery';
  const finalReturnTo: string = routeState?.finalReturnTo || returnTo;
  const stateAddr = routeState?.address;

  // Address Form & Map Pin State
  const [recipientName, setRecipientName] = useState<string>(() => {
    if (stateAddr?.recipientName) return stateAddr.recipientName;
    if (savedCustomer?.name) return savedCustomer.name;
    try {
      return JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}').name || '';
    } catch {
      return '';
    }
  });
  const [recipientPhone, setRecipientPhone] = useState<string>(() => {
    if (stateAddr?.mobileNumber) return api.sanitizeIndianMobile(stateAddr.mobileNumber);
    if (savedCustomer?.mobileNumber) return api.sanitizeIndianMobile(savedCustomer.mobileNumber);
    try {
      return JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}').mobileNumber || '';
    } catch {
      return '';
    }
  });
  const [lat, setLat] = useState<number>(
    Number(stateAddr?.latitude) || customerLocation?.lat || Number(catalog?.latitude || 12.9716)
  );
  const [lng, setLng] = useState<number>(
    Number(stateAddr?.longitude) || customerLocation?.lng || Number(catalog?.longitude || 77.5946)
  );
  const [formattedPinAddress, setFormattedPinAddress] = useState<string>(
    stateAddr?.formattedAddress || stateAddr?.fullAddress || customerLocation?.label || ''
  );
  const [houseFlat, setHouseFlat] = useState(stateAddr?.houseFlatFloor || '');
  const [landmark, setLandmark] = useState(stateAddr?.landmark || '');
  const [city, setCity] = useState(stateAddr?.city || customerLocation?.city || catalog?.city || '');
  const [stateName, setStateName] = useState(
    stateAddr?.state || (customerLocation as { state?: string } | null)?.state || catalog?.stateName || catalog?.state || ''
  );
  const [pincode, setPincode] = useState(stateAddr?.pincode || '');
  const [label, setLabel] = useState<'Home' | 'Work' | 'Other'>(() => {
    const lbl = String(stateAddr?.label || 'Home');
    return lbl === 'Work' || lbl === 'Other' ? lbl : 'Home';
  });
  const [isDefault, setIsDefault] = useState(
    stateAddr ? Boolean(stateAddr.isDefault) : true
  );

  const [locatingGps, setLocatingGps] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [serviceability, setServiceability] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAreaDetails, setShowAreaDetails] = useState(false);
  const [showContactEdit, setShowContactEdit] = useState(() => !savedCustomer);
  const [hydratingAddress, setHydratingAddress] = useState(Boolean(addressId && !stateAddr));
  const [missingEditNotice, setMissingEditNotice] = useState(false);

  const hasAutoAreaSummary = Boolean(city.trim() || stateName.trim() || pincode.trim());
  const hasSignedContact =
    Boolean(savedCustomer) &&
    Boolean(recipientName.trim()) &&
    !api.isPlaceholderCustomerName(recipientName) &&
    api.isValidIndianMobile(api.sanitizeIndianMobile(recipientPhone));

  // Hydrate account details whenever user signs in
  useEffect(() => {
    if (!savedCustomer) return;
    if (savedCustomer.name) {
      setRecipientName((prev) => prev.trim() || savedCustomer.name);
    }
    if (savedCustomer.mobileNumber) {
      const cleanMob = api.sanitizeIndianMobile(savedCustomer.mobileNumber);
      setRecipientPhone((prev) => prev.trim() || cleanMob);
    }
  }, [savedCustomer]);

  // Hydrate target address from server if editing directly without route state
  useEffect(() => {
    if (!addressId || stateAddr) {
      setHydratingAddress(false);
      return;
    }
    const cleanPhone = api.sanitizeIndianMobile(savedCustomer?.mobileNumber || recipientPhone);
    let active = true;
    setHydratingAddress(true);
    setMissingEditNotice(false);
    api
      .getCustomerDeliveryAddresses(cleanPhone)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const target = list.find((a: any) => String(a.id) === String(addressId));
        if (target) {
          if (target.recipientName) setRecipientName(target.recipientName);
          if (target.mobileNumber) setRecipientPhone(api.sanitizeIndianMobile(target.mobileNumber));
          if (target.houseFlatFloor) setHouseFlat(target.houseFlatFloor);
          if (target.landmark) setLandmark(target.landmark);
          if (target.city) setCity(target.city);
          if (target.state) setStateName(target.state);
          if (target.pincode) setPincode(target.pincode);
          if (target.formattedAddress || target.fullAddress) {
            setFormattedPinAddress(target.formattedAddress || target.fullAddress);
          }
          const lbl = String(target.label || 'Home');
          if (lbl === 'Work' || lbl === 'Other' || lbl === 'Home') setLabel(lbl);
          setIsDefault(Boolean(target.isDefault));
          if (Number(target.latitude) && Number(target.longitude)) {
            setLat(Number(target.latitude));
            setLng(Number(target.longitude));
          }
        } else {
          setMissingEditNotice(true);
        }
      })
      .catch(() => {
        if (active) setMissingEditNotice(true);
      })
      .finally(() => {
        if (active) setHydratingAddress(false);
      });

    return () => {
      active = false;
    };
  }, [savedCustomer?.mobileNumber, addressId]);

  const lookupAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
    };
  }, []);

  const reverseLookupPin = async (nextLat: number, nextLng: number) => {
    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setLat(nextLat);
    setLng(nextLng);
    setResolvingPin(true);
    try {
      const parsed = await reverseGeocodeLocation(nextLat, nextLng, controller.signal);
      if (controller.signal.aborted) return;
      if (parsed) {
        const resolved = parsed.displayName || parsed.address;
        setFormattedPinAddress(resolved);
        if (parsed.city) setCity(parsed.city);
        if (parsed.state) setStateName(parsed.state);
        if (parsed.pincode) setPincode(parsed.pincode);
      }
    } catch {
      // Non-fatal fallback to coordinates
    } finally {
      if (!controller.signal.aborted) {
        setResolvingPin(false);
      }
    }
  };

  // Auto-resolve initial street name on mount if empty
  useEffect(() => {
    if (!formattedPinAddress && Number.isFinite(lat) && Number.isFinite(lng) && !isEditingExisting) {
      void reverseLookupPin(lat, lng);
    }
  }, []);

  // Live serviceability & km-based delivery fee preview when coming from checkout/storefront
  const effectiveRestId = catalog?.restaurantId || cartItems[0]?.restaurantId || null;
  const effectiveEncId = catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';
  useEffect(() => {
    if ((!effectiveRestId && !effectiveEncId) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setServiceability(null);
      return;
    }
    let active = true;
    setCheckingServiceability(true);
    const subTotal = cartItems.reduce(
      (sum, it) =>
        sum +
        Number(it?.variantPrice || it?.price || it?.unitPrice || it?.amount || 0) *
          Number(it?.quantity || 1),
      0
    );
    api
      .checkDeliveryServiceability({
        encryptedRestaurantId: effectiveEncId,
        restaurantId: effectiveRestId,
        customerLat: lat,
        customerLng: lng,
        orderSubTotal: subTotal,
        customerState: stateName || null,
        customerStateCode: resolveIndianStateCode(stateName) || null,
      })
      .then((res) => {
        if (active) setServiceability(res);
      })
      .catch(() => {
        if (active) setServiceability(null);
      })
      .finally(() => {
        if (active) setCheckingServiceability(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveRestId, effectiveEncId, lat, lng, stateName, cartItems]);

  const handleDetectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFormError('GPS is unavailable in this browser. Search your street or drag the map pin.');
      return;
    }
    setLocatingGps(true);
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        void reverseLookupPin(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
      },
      () => {
        setLocatingGps(false);
        setFormError('Location access denied. Search your area inside the map below.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanName = recipientName.trim();
    const cleanPhone = api.sanitizeIndianMobile(recipientPhone);

    if (!cleanName) {
      setFormError('Please enter recipient full name.');
      return;
    }
    if (!api.isValidIndianMobile(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!houseFlat.trim()) {
      setFormError('Please enter House / Flat / Floor number.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      setFormError('Please pin your exact delivery location on the map.');
      return;
    }

    setSaving(true);
    try {
      localStorage.setItem(
        GUEST_PROFILE_KEY,
        JSON.stringify({ name: cleanName, mobileNumber: cleanPhone })
      );
    } catch {}

    const areaLine =
      formattedPinAddress ||
      [city.trim(), stateName.trim(), pincode.trim()].filter(Boolean).join(', ');
    const fullAddress = [houseFlat.trim(), landmark.trim(), areaLine].filter(Boolean).join(', ');

    try {
      const saved = await api.saveCustomerDeliveryAddress({
        ...(addressId ? { id: Number(addressId) } : {}),
        label,
        recipientName: cleanName,
        mobileNumber: cleanPhone,
        houseFlatFloor: houseFlat.trim(),
        landmark: landmark.trim() || undefined,
        formattedAddress: areaLine,
        fullAddress,
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        pincode: pincode.trim() || undefined,
        latitude: lat,
        longitude: lng,
        isDefault,
      });

      const resolvedAddr = saved || {
        id: addressId ? Number(addressId) : Date.now(),
        label,
        recipientName: cleanName,
        mobileNumber: cleanPhone,
        houseFlatFloor: houseFlat.trim(),
        landmark: landmark.trim(),
        formattedAddress: areaLine,
        fullAddress,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        latitude: lat,
        longitude: lng,
        isDefault,
      };

      setSelectedDeliveryAddress(resolvedAddr);
      setPreferredOrderMode('delivery');
      setCustomerLocation(
        {
          lat,
          lng,
          label: areaLine || fullAddress,
          city: city.trim() || undefined,
        },
        true
      );
      showToast('Delivery address saved!', 'success');
      navigate(finalReturnTo, { replace: true });
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message || err?.message || 'Unable to save address. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const apiDistanceKm = Number(
    serviceability?.estimatedRoadDistanceKm ??
      serviceability?.distanceKm ??
      serviceability?.straightDistanceKm ??
      0
  );

  const areaSummary = [city.trim(), stateName.trim(), pincode.trim()].filter(Boolean).join(', ');
  const resolvedPreviewArea =
    formattedPinAddress ||
    areaSummary ||
    'Move map or search above to pin your exact drop spot';
  const liveFullPreview = [houseFlat.trim(), landmark.trim(), areaSummary || formattedPinAddress]
    .filter(Boolean)
    .join(', ');

  return (
    <MotionConfig reducedMotion="user">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-8 pb-32 md:pb-12 space-y-5">
        {/* Top Navigation & Account Context */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={returnTo}
              className="w-10 h-10 rounded-full bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#E85D04] hover:text-[#E85D04] shadow-2xs transition-colors shrink-0 no-underline"
              aria-label="Back"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-black text-[#18181B] tracking-tight truncate">
                  {isEditingExisting ? 'Edit Delivery Address' : 'Add Delivery Address'}
                </h1>
                {isEditingExisting && (
                  <span className="hidden sm:inline-flex items-center rounded-full bg-[#FFF4EC] border border-[#F8D0C2] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#E85D04]">
                    Editing
                  </span>
                )}
              </div>
              <p className="text-xs text-[#747878] truncate">
                Fine-tune your map pin and confirm flat or landmark directions
              </p>
            </div>
          </div>

          {savedCustomer ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F0EA] border border-[#CBE0D2] px-3 py-1.5 text-xs font-bold text-[#2F4B37]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845]" />
              <span>
                {savedCustomer.name || 'Signed In'} · +91{' '}
                {api.sanitizeIndianMobile(savedCustomer.mobileNumber || '')}
              </span>
            </div>
          ) : (
            <Link
              to="/signin"
              state={{
                returnTo: location.pathname,
                reason: 'Sign in with OTP to auto-fill your name, phone, and sync saved addresses.',
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EAE5DC] px-3.5 py-1.5 text-xs font-extrabold text-[#E85D04] hover:border-[#E85D04] shadow-2xs transition-colors no-underline"
            >
              <User className="w-3.5 h-3.5" />
              <span>Sign in to auto-fill →</span>
            </Link>
          )}
        </header>

        {hydratingAddress && (
          <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 flex items-center gap-3 text-xs font-bold text-[#52525B] shadow-2xs">
            <Loader2 className="w-4 h-4 animate-spin text-[#E85D04] shrink-0" />
            <span>Loading your saved address details...</span>
          </div>
        )}

        {missingEditNotice && !hydratingAddress && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-bold text-amber-800 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Could not pre-load saved details from the server. Pin your drop location below to update and save.
            </span>
          </div>
        )}

        {/* Premium Split Layout: Elevated Pin Canvas (Left) + Structured Doorstep Card (Right) */}
        <form
          onSubmit={handleSaveAddress}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start"
        >
          {/* Left Column: Interactive Center-Pin Map + Pinned Area Card */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3.5">
            <div className="rounded-3xl bg-white border border-[#EAE5DC] p-2 shadow-sm space-y-2">
              <DeliveryLocationMap
                latitude={lat}
                longitude={lng}
                restaurantLat={catalog?.latitude ? Number(catalog.latitude) : null}
                restaurantLng={catalog?.longitude ? Number(catalog.longitude) : null}
                restaurantName={catalog?.restaurantName}
                showSearchBar
                hideFooter
                onDetectGps={handleDetectGps}
                locatingGps={locatingGps}
                height={330}
                onChangeLocation={(nextLat, nextLng) => void reverseLookupPin(nextLat, nextLng)}
              />

              {/* Compact Pinned Drop Card nested inside map frame */}
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EFE9DF] px-3.5 py-3 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF4EC] border border-[#FAD4C7] text-[#E85D04] flex items-center justify-center shrink-0 mt-0.5">
                    {resolvingPin ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Navigation className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-[#747878]">
                        Pinned Drop Area
                      </span>
                      <span className="text-[10px] font-bold text-[#747878] tabular-nums">
                        {lat.toFixed(4)}, {lng.toFixed(4)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-extrabold text-[#18181B] mt-0.5 leading-snug line-clamp-2">
                      {resolvingPin ? 'Finding exact street & colony...' : resolvedPreviewArea}
                    </p>
                  </div>
                </div>

                {(effectiveRestId || effectiveEncId) && (
                  <div className="pt-2 border-t border-[#EAE3D7]">
                    {checkingServiceability ? (
                      <div className="text-xs text-[#52525B] flex items-center gap-2 font-semibold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E85D04]" />
                        <span>Checking distance &amp; delivery fee...</span>
                      </div>
                    ) : serviceability ? (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 ${
                          serviceability.isServiceable === false
                            ? 'bg-red-50 border border-red-200 text-red-700'
                            : 'bg-[#E7F0EA] border border-[#CBE0D2] text-[#2F4B37]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {serviceability.isServiceable === false ? (
                            <AlertCircle className="w-4 h-4 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3E5845]" />
                          )}
                          <span className="truncate">
                            {serviceability.isServiceable === false
                              ? serviceability.reason || 'Outside restaurant delivery radius'
                              : `Deliverable${apiDistanceKm > 0 ? ` · ${apiDistanceKm.toFixed(1)} km away` : ''}`}
                          </span>
                        </div>
                        {serviceability.isServiceable !== false && (
                          <span className="shrink-0 font-black tabular-nums">
                            {Number(serviceability.deliveryFee || 0) === 0
                              ? 'FREE Delivery'
                              : `₹${Number(serviceability.deliveryFee).toFixed(2)}`}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Editorial Address Form Card */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            className="lg:col-span-6 rounded-3xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-5 shadow-sm"
          >
            {/* Section 1: Save As Tag */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#18181B]">
                  Complete Address Details
                </h2>
                <span className="text-[11px] font-semibold text-[#747878]">* Required</span>
              </div>

              <div>
                <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#747878] mb-2">
                  Save Address As
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { key: 'Home', Icon: Home },
                    { key: 'Work', Icon: Briefcase },
                    { key: 'Other', Icon: MapPin },
                  ] as const).map(({ key, Icon }) => {
                    const active = label === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setLabel(key)}
                        className={`h-11 rounded-2xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-[#18181B] text-white border-[#18181B] shadow-xs'
                            : 'bg-[#FAF7F2] text-[#52525B] border-[#E6E0D6] hover:bg-white hover:border-[#D4CFC7]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#FF8A65]' : 'text-[#747878]'}`} />
                        <span>{key}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 2: Doorstep Inputs */}
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                  House / Flat / Block No. *
                </label>
                <div className="relative flex items-center">
                  <Building2 className="w-4 h-4 text-[#747878] absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={houseFlat}
                    onChange={(e) => setHouseFlat(e.target.value)}
                    placeholder="e.g. House 42, Tower B, 3rd Floor"
                    className="w-full h-11 rounded-2xl border border-[#E6E0D6] bg-[#FAF7F2]/75 pl-10 pr-3.5 text-base sm:text-sm font-medium text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:bg-white focus:ring-2 focus:ring-[#E85D04]/10 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                  Society / Road / Nearby Landmark
                </label>
                <div className="relative flex items-center">
                  <Signpost className="w-4 h-4 text-[#747878] absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Pride City Gate 1, Near Katara Hills"
                    className="w-full h-11 rounded-2xl border border-[#E6E0D6] bg-[#FAF7F2]/75 pl-10 pr-3.5 text-base sm:text-sm font-medium text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:bg-white focus:ring-2 focus:ring-[#E85D04]/10 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* Progressive Area Accordion (City, State, Pincode) */}
              <div className="rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2]/80 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAreaDetails((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#747878]">
                      City · State · Pincode {hasAutoAreaSummary ? '(Auto-detected)' : ''}
                    </div>
                    <div className="text-xs font-bold text-[#18181B] truncate mt-0.5">
                      {areaSummary || 'Tap to enter city, state & pincode'}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#E85D04] shrink-0">
                    <span>{showAreaDetails || !hasAutoAreaSummary ? 'Done' : 'Edit'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        showAreaDetails || !hasAutoAreaSummary ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {(showAreaDetails || !hasAutoAreaSummary) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                      className="overflow-hidden"
                    >
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-[#EAE5DC] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                            City
                          </label>
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="City"
                            className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-white px-3 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                            State
                          </label>
                          <input
                            type="text"
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            placeholder="State"
                            className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-white px-3 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                            Pincode
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={pincode}
                            onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="462043"
                            className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-white px-3 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:outline-none tabular-nums"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Section 3: Receiver Contact Accordion */}
            <div className="rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2]/80 overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#747878]">
                    Receiver Contact
                  </div>
                  {hasSignedContact && !showContactEdit ? (
                    <p className="text-xs font-bold text-[#18181B] truncate mt-0.5">
                      {recipientName} · +91 {api.sanitizeIndianMobile(recipientPhone)}
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-[#52525B] mt-0.5">
                      Rider will call this number at arrival
                    </p>
                  )}
                </div>
                {hasSignedContact ? (
                  <button
                    type="button"
                    onClick={() => setShowContactEdit((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#E85D04] hover:underline shrink-0 cursor-pointer"
                  >
                    <span>{showContactEdit ? 'Done' : 'Order for someone else'}</span>
                  </button>
                ) : savedCustomer ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7F0EA] text-[10.5px] font-bold text-[#3E5845] shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    Synced
                  </span>
                ) : null}
              </div>

              <AnimatePresence initial={false}>
                {(!hasSignedContact || showContactEdit) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#EAE5DC] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Recipient Name *
                        </label>
                        <div className="relative flex items-center">
                          <User className="w-3.5 h-3.5 text-[#747878] absolute left-3 pointer-events-none" />
                          <input
                            type="text"
                            maxLength={50}
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            placeholder="Full Name"
                            className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-white pl-8.5 pr-3 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Mobile Number *
                        </label>
                        <div className="flex items-center h-10 rounded-xl border border-[#E0DDD8] bg-white focus-within:border-[#E85D04] overflow-hidden">
                          <span className="px-2.5 h-full flex items-center gap-1 border-r border-[#EAE5DC] text-[11px] font-extrabold text-[#52525B] bg-[#FAF7F2] select-none">
                            <Phone className="w-3 h-3 text-[#747878]" />
                            +91
                          </span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            value={recipientPhone}
                            onChange={(e) =>
                              setRecipientPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                            }
                            placeholder="10-digit mobile"
                            className="flex-1 h-full bg-transparent px-3 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Section 4: Tactile Default Switch & Compact Live Preview */}
            <div className="space-y-3">
              <button
                type="button"
                role="switch"
                aria-checked={isDefault}
                onClick={() => setIsDefault((v) => !v)}
                className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] px-4 py-3 text-left hover:bg-white transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-xs font-extrabold text-[#18181B]">
                    Set as default address
                  </div>
                  <div className="text-[11px] text-[#747878]">
                    Automatically selected for future delivery checkouts
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
                    isDefault ? 'bg-[#E85D04]' : 'bg-[#D4CFC7]'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      isDefault ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {liveFullPreview && (
                <div className="rounded-2xl border border-dashed border-[#DFD8CE] bg-[#FAF7F2]/50 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#747878]">
                    <MapPin className="w-3 h-3 text-[#E85D04]" />
                    <span>Delivery Card Preview ({label})</span>
                  </div>
                  <p className="text-xs font-semibold text-[#3F3F46] mt-0.5 leading-relaxed">
                    {liveFullPreview}
                  </p>
                </div>
              )}
            </div>

            {formError && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* Sticky Bottom Action Bar on Mobile / Clean Footer on Desktop */}
            <div className="sticky bottom-3 md:static z-20 pt-2">
              <div className="rounded-2xl md:rounded-none bg-white/95 md:bg-transparent backdrop-blur-md md:backdrop-blur-none border border-[#EAE5DC] md:border-0 p-2 md:p-0 shadow-lg md:shadow-none flex items-center gap-2.5">
                <Link
                  to={returnTo}
                  className="px-4 sm:px-5 h-12 rounded-xl border border-[#E0DDD8] bg-white text-xs font-extrabold text-[#52525B] hover:bg-[#FAF7F2] hover:text-[#18181B] inline-flex items-center justify-center transition-colors no-underline shrink-0"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] active:scale-[0.99] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-all"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>{isEditingExisting ? 'Updating Address...' : 'Saving Address...'}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>{isEditingExisting ? 'Update & Deliver Here' : 'Save & Deliver Here'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.section>
        </form>
      </div>
    </MotionConfig>
  );
}
