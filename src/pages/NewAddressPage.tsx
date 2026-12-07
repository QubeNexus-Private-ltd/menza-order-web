import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  Home,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  User,
} from 'lucide-react';
import DeliveryLocationMap from '../components/DeliveryLocationMap';
import { useMarketplace } from '../context/MarketplaceContext';
import * as api from '../services/api';
import { parseNominatimReverseResponse } from '@shared/locationUtils';
import { resolveIndianStateCode } from '@shared/cartUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';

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

  const routeState = location.state as { returnTo?: string; address?: any } | null;
  const returnTo: string = routeState?.returnTo || '/delivery';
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
    if (!addressId || stateAddr) return;
    const cleanPhone = api.sanitizeIndianMobile(savedCustomer?.mobileNumber || recipientPhone);
    let active = true;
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
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [savedCustomer?.mobileNumber, addressId]);

  const reverseLookupPin = async (nextLat: number, nextLng: number) => {
    setLat(nextLat);
    setLng(nextLng);
    setResolvingPin(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          nextLat
        )}&lon=${encodeURIComponent(nextLng)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        const parsed = parseNominatimReverseResponse(await res.json());
        if (parsed) {
          const resolved = parsed.displayName || parsed.address;
          setFormattedPinAddress(resolved);
          if (parsed.city) setCity(parsed.city);
          if (parsed.state) setStateName(parsed.state);
          if (parsed.pincode) setPincode(parsed.pincode);
        }
      }
    } catch {
      // Non-fatal fallback to coordinates
    } finally {
      setResolvingPin(false);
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
      navigate(returnTo, { replace: true });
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

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-28 md:pb-12 space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={returnTo}
            className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#D33401] hover:text-[#D33401] transition-colors shadow-2xs shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#18181B] tracking-tight">
              {isEditingExisting ? 'Edit Delivery Address' : 'Add Delivery Address'}
            </h1>
            <p className="text-xs text-[#747878]">
              Pin your location on the map and add flat or landmark details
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
            className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EAE5DC] px-3.5 py-1.5 text-xs font-extrabold text-[#D33401] hover:border-[#D33401] transition-colors no-underline"
          >
            <User className="w-3.5 h-3.5" />
            <span>Sign in to auto-fill →</span>
          </Link>
        )}
      </div>

      {/* Clean Split Workspace: Interactive Map (Left) + Address Details Form (Right) */}
      <form
        onSubmit={handleSaveAddress}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
            {/* Left Column: Map & Live Serviceability Card */}
            <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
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
                height={340}
                onChangeLocation={(nextLat, nextLng) => void reverseLookupPin(nextLat, nextLng)}
              />

              {/* Single Unified Resolved Area + Delivery Fee Card */}
              <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 space-y-3 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF1EC] text-[#D33401] flex items-center justify-center shrink-0 mt-0.5">
                    {resolvingPin ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Navigation className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#747878]">
                      Pinned Drop Area
                    </div>
                    <p className="text-xs sm:text-sm font-extrabold text-[#18181B] mt-0.5 leading-snug">
                      {resolvingPin
                        ? 'Finding street & area name...'
                        : formattedPinAddress ||
                          ([city, stateName, pincode].filter(Boolean).join(', ') ||
                            'Drag the blue pin or search above to pick your spot')}
                    </p>
                  </div>
                </div>

                {(effectiveRestId || effectiveEncId) && (
                  <div className="pt-2.5 border-t border-[#F2EEE8]">
                    {checkingServiceability ? (
                      <div className="text-xs text-[#52525B] flex items-center gap-2 font-semibold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D33401]" />
                        <span>Calculating distance &amp; delivery fee...</span>
                      </div>
                    ) : serviceability ? (
                      <div
                        className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
                          serviceability.isServiceable === false
                            ? 'bg-red-50 border border-red-200 text-red-700'
                            : 'bg-[#E7F0EA]/70 border border-[#CBE0D2] text-[#2F4B37]'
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
                              : `₹${Number(serviceability.deliveryFee).toFixed(2)} fee`}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Structured Address & Contact Form */}
            <section className="lg:col-span-6 rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-5 shadow-2xs">
              {/* Group 1: Doorstep Details */}
              <div className="space-y-3.5">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#18181B]">
                    Doorstep Details
                  </h2>
                  <p className="text-[11px] text-[#747878]">
                    Help our rider reach your exact door effortlessly
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                    House / Flat / Floor No. *
                  </label>
                  <input
                    type="text"
                    value={houseFlat}
                    onChange={(e) => setHouseFlat(e.target.value)}
                    placeholder="e.g. Flat 304, Palm Grove Apts"
                    className="w-full h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                    Apartment / Street / Landmark
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Near Metro Gate 2, Main Road"
                    className="w-full h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                  <div>
                    <span className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                      Save Address As
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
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
                            className={`h-10 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              active
                                ? 'bg-[#18181B] text-white border-[#18181B] shadow-2xs'
                                : 'bg-[#FAF7F2] text-[#52525B] border-[#E0DDD8] hover:bg-white'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{key}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {hasAutoAreaSummary && !showAreaDetails ? (
                    <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#747878]">
                          City / Pincode (Auto-filled)
                        </div>
                        <div className="font-bold text-[#18181B] truncate">
                          {[city.trim(), stateName.trim(), pincode.trim()].filter(Boolean).join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAreaDetails(true)}
                        className="text-xs font-extrabold text-[#D33401] hover:underline shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">Pincode</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="560001"
                        className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                  )}
                </div>

                {(!hasAutoAreaSummary || showAreaDetails) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">City</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City"
                        className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">State</label>
                      <input
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="State"
                        className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Group 2: Receiver Contact (Compact summary when already synced) */}
              <div className="pt-4 border-t border-[#F2EEE8] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#52525B]">
                      Receiver Contact
                    </h3>
                    {hasSignedContact && !showContactEdit && (
                      <p className="text-xs font-bold text-[#18181B] mt-0.5">
                        {recipientName} · +91 {api.sanitizeIndianMobile(recipientPhone)}
                      </p>
                    )}
                  </div>
                  {hasSignedContact ? (
                    <button
                      type="button"
                      onClick={() => setShowContactEdit((v) => !v)}
                      className="text-xs font-extrabold text-[#D33401] hover:underline cursor-pointer"
                    >
                      {showContactEdit ? 'Done' : 'Order for someone else'}
                    </button>
                  ) : savedCustomer ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7F0EA] text-[10.5px] font-bold text-[#3E5845]">
                      <ShieldCheck className="w-3 h-3" />
                      Synced
                    </span>
                  ) : null}
                </div>

                {(!hasSignedContact || showContactEdit) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                        Recipient Name *
                      </label>
                      <input
                        type="text"
                        maxLength={50}
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Full Name"
                        className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                        Mobile Number *
                      </label>
                      <div className="flex items-center h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] focus-within:border-[#D33401] focus-within:bg-white overflow-hidden transition-colors">
                        <span className="px-2.5 h-full flex items-center border-r border-[#E0DDD8] text-xs font-extrabold text-[#52525B] bg-[#F3EEE6]/70 select-none">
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
                          className="flex-1 h-full bg-transparent px-3 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-2.5 text-xs font-bold text-[#3F3F46] cursor-pointer hover:bg-white transition-colors">
                <span>Make this my default delivery address</span>
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D4CFC7] accent-[#D33401] cursor-pointer"
                />
              </label>

              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <Link
                  to={returnTo}
                  className="px-5 h-12 rounded-xl border border-[#E0DDD8] text-xs font-extrabold text-[#52525B] hover:bg-[#FAF7F2] hover:text-[#18181B] inline-flex items-center justify-center transition-colors no-underline"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Saving Address...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>Save &amp; Deliver Here</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </form>
    </div>
  );
}
