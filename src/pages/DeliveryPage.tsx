import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Briefcase,
  Check,
  CheckCircle2,
  Edit3,
  Home,
  Loader2,
  MapPin,
  MessageSquareText,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  User,
  Utensils,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import OrderStepBar from '../components/OrderStepBar';
import {
  formatDeliveryAddressLine,
  useDeliveryState,
} from '../hooks/useDeliveryState';

const GUEST_PROFILE_KEY = 'menza_guest_profile';
const ORDER_REMARKS_KEY = 'menza_order_remarks';

export default function DeliveryPage() {
  const navigate = useNavigate();
  const {
    catalog,
    activeTable,
    activeTableId,
    cartItems,
    savedCustomer,
    setSavedCustomerState,
    preferredOrderMode,
    setPreferredOrderMode,
    showToast,
  } = useMarketplace();

  const isTableOrder = Boolean(activeTableId);
  const allowDelivery = !isTableOrder;

  const [orderTypeId, setOrderTypeId] = useState<number>(() => {
    if (isTableOrder) return 1;
    if (preferredOrderMode === 'delivery') return 3;
    if (preferredOrderMode === 'dinein') return 4;
    return 2;
  });
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [contactName, setContactName] = useState<string>(() => {
    if (savedCustomer?.name) return savedCustomer.name;
    try {
      return JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}').name || '';
    } catch {
      return '';
    }
  });
  const [contactPhone, setContactPhone] = useState<string>(() => {
    if (savedCustomer?.mobileNumber) return api.sanitizeIndianMobile(savedCustomer.mobileNumber);
    try {
      return api.sanitizeIndianMobile(
        JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}').mobileNumber || ''
      );
    } catch {
      return '';
    }
  });
  const [orderNotes, setOrderNotes] = useState<string>(() => {
    try {
      return sessionStorage.getItem(ORDER_REMARKS_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingContact, setEditingContact] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);

  const hasSavedRealName =
    Boolean(savedCustomer) &&
    Boolean(contactName.trim()) &&
    !api.isPlaceholderCustomerName(contactName);
  const hasSavedValidPhone =
    Boolean(savedCustomer) && api.isValidIndianMobile(api.sanitizeIndianMobile(contactPhone));

  useEffect(() => {
    if (savedCustomer?.name) setContactName((prev) => prev.trim() || savedCustomer.name);
    if (savedCustomer?.mobileNumber) {
      const clean = api.sanitizeIndianMobile(savedCustomer.mobileNumber);
      if (clean) setContactPhone((prev) => prev.trim() || clean);
    }
  }, [savedCustomer?.name, savedCustomer?.mobileNumber]);

  const handleNotesChange = (val: string) => {
    setOrderNotes(val);
    try {
      if (val.trim()) sessionStorage.setItem(ORDER_REMARKS_KEY, val);
      else sessionStorage.removeItem(ORDER_REMARKS_KEY);
    } catch {}
  };

  useEffect(() => {
    if (isTableOrder) setOrderTypeId(1);
  }, [isTableOrder]);

  const {
    savedAddresses,
    loadingAddresses,
    activeAddress,
    addressList,
    selectSavedAddress,
    deleteSavedAddress,
    serviceability,
    checkingServiceability,
    pricing,
  } = useDeliveryState(orderTypeId, contactPhone, 0);

  const handleSelectOrderType = (nextOrderTypeId: number) => {
    setOrderTypeId(nextOrderTypeId);
    setValidationError(null);
    if (nextOrderTypeId === 3) {
      setPreferredOrderMode('delivery');
    } else if (nextOrderTypeId === 1) {
      setPreferredOrderMode('dinein');
    } else if (nextOrderTypeId === 4) {
      setPreferredOrderMode('dinein');
    } else {
      setPreferredOrderMode('takeaway');
    }
  };

  const handleContinueToCheckout = () => {
    setValidationError(null);
    const cleanContactName = contactName.trim();
    const cleanContactPhone = api.sanitizeIndianMobile(contactPhone);
    if (cleanContactName || cleanContactPhone) {
      try {
        localStorage.setItem(
          GUEST_PROFILE_KEY,
          JSON.stringify({ name: cleanContactName, mobileNumber: cleanContactPhone })
        );
      } catch {}
    }

    if (orderTypeId === 3) {
      if (!activeAddress) {
        setValidationError('Please add or select a delivery address to continue.');
        return;
      }
      if (pricing.shortfallForMinOrder > 0) {
        setValidationError(
          `Minimum order for delivery is ₹${pricing.minDeliveryOrderAmount}. Add ₹${pricing.shortfallForMinOrder.toFixed(
            0
          )} more from the menu.`
        );
        return;
      }
      if (serviceability && serviceability.isServiceable === false) {
        setValidationError(
          serviceability.reason ||
            'Selected address is outside the restaurant delivery radius. Choose a closer pin or switch to Self Pickup.'
        );
        return;
      }
    }

    if (savedCustomer) {
      if (!cleanContactName) {
        setValidationError('Please enter receiver contact name.');
        setEditingContact(true);
        return;
      }
      if (!api.isValidIndianMobile(cleanContactPhone)) {
        setValidationError('Please enter a valid 10-digit receiver mobile number.');
        setEditingContact(true);
        return;
      }
      if (api.isPlaceholderCustomerName(savedCustomer.name) && !api.isPlaceholderCustomerName(cleanContactName)) {
        const updated = api.updateSavedCustomerName(cleanContactName);
        if (updated) setSavedCustomerState(updated);
      }
    }

    navigate('/checkout', { state: { orderTypeId } });
  };

  const handleConfirmDeleteAddress = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    try {
      await deleteSavedAddress(id);
    } catch {
      showToast('Failed to delete saved address.', 'error');
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-[#D33401] mx-auto" />
        <h1 className="text-xl font-black text-[#18181B]">Nothing in Cart Yet</h1>
        <p className="text-sm text-[#747878]">Add dishes from any restaurant menu first.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#D33401] text-white text-xs font-extrabold"
        >
          <span>Browse Restaurants</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const distanceKm = Number(
    serviceability?.estimatedRoadDistanceKm ??
      serviceability?.distanceKm ??
      serviceability?.straightDistanceKm ??
      0
  );

  const getAddrLabelIcon = (label?: string) => {
    const lower = String(label || '').toLowerCase();
    if (lower.includes('home')) return Home;
    if (lower.includes('work') || lower.includes('office')) return Briefcase;
    return MapPin;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-44 md:pb-24 lg:pb-12 space-y-5">
      {/* Top Header + Unified Progress Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/cart"
            className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#D33401] hover:text-[#D33401] transition-colors shadow-2xs shrink-0"
            aria-label="Back to cart"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-[#18181B] tracking-tight truncate">
              Delivery &amp; Order Mode
            </h1>
            <p className="text-xs text-[#747878] truncate">
              {catalog?.restaurantName || 'Restaurant Outlet'} · {pricing.itemCount}{' '}
              {pricing.itemCount === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <div className="self-start sm:self-auto">
          <OrderStepBar currentStep="delivery" isTableOrder={isTableOrder} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT MAIN COLUMN: Order Mode + Location / Address */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Choose Order Mode */}
          <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-4 shadow-2xs">
            <div>
              <h2 className="text-sm sm:text-base font-black text-[#18181B]">
                How would you like your order?
              </h2>
              <p className="text-xs text-[#747878] mt-0.5">
                {isTableOrder
                  ? 'Locked to your scanned table QR session'
                  : 'Select pickup, home delivery, or counter dining'}
              </p>
            </div>

            {isTableOrder ? (
              <div className="rounded-xl bg-[#FFF7F4] border border-[#FFDCD0] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#D33401] font-bold">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#FFDCD0] flex items-center justify-center shrink-0">
                    <Utensils className="w-4 h-4 text-[#D33401]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-black truncate">
                      Dine-In · Table {activeTable?.tableNumber || activeTableId}
                    </div>
                    <div className="text-[11px] text-[#747878] font-semibold truncate">
                      {catalog?.restaurantName}
                      {catalog?.address ? ` · ${catalog.address}` : ''}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-[#FFDCD0] text-[10px] font-black uppercase tracking-wider shrink-0">
                  ₹0 Extra Fee
                </span>
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 ${
                  allowDelivery ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                } gap-3`}
              >
                {[
                  {
                    id: 2,
                    label: 'Self Pickup',
                    hint: 'No delivery fee · Pay online',
                    icon: ShoppingBag,
                    enabled: true,
                  },
                  {
                    id: 3,
                    label: 'Home Delivery',
                    hint: 'Doorstep · Pay online',
                    icon: Bike,
                    enabled: allowDelivery,
                  },
                  {
                    id: 4,
                    label: 'Dine-In / Counter',
                    hint: 'At outlet · Pay at counter',
                    icon: Utensils,
                    enabled: true,
                  },
                ]
                  .filter((m) => m.enabled)
                  .map((mode) => {
                    const Icon = mode.icon;
                    const active = orderTypeId === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleSelectOrderType(mode.id)}
                        className={`p-3.5 sm:p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                          active
                            ? 'border-[#D33401] bg-[#FFF7F4] ring-1 ring-[#D33401]/20'
                            : 'border-[#EAE5DC] bg-[#FAF7F2]/70 hover:bg-white hover:border-[#D4CFC7]'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? 'bg-[#D33401] text-white'
                              : 'bg-white text-[#52525B] border border-[#EAE5DC]'
                          }`}
                        >
                          <Icon className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs sm:text-sm font-extrabold ${
                              active ? 'text-[#D33401]' : 'text-[#18181B]'
                            }`}
                          >
                            {mode.label}
                          </div>
                          <p className="text-[11px] text-[#747878] mt-0.5 truncate">{mode.hint}</p>
                        </div>
                        <span
                          className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 ${
                            active
                              ? 'border-[#D33401] bg-[#D33401] text-white'
                              : 'border-[#D4CFC7] bg-white'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Card 2: Location Details (Outlet Info OR Delivery Addresses) */}
          {!isTableOrder && orderTypeId !== 3 && (
            <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#18181B]">
                  {orderTypeId === 2 ? 'Pickup Location' : 'Restaurant Outlet'}
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-[#E7F0EA] text-[#2F4B37] text-[11px] font-bold">
                  {orderTypeId === 2 ? 'No delivery fee' : 'No delivery or platform fees'}
                </span>
              </div>
              <div className="rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5 text-[#D33401]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#18181B]">
                    {catalog?.restaurantName || 'Restaurant Outlet'}
                  </div>
                  {(catalog?.address || catalog?.city) && (
                    <p className="text-xs text-[#52525B] mt-0.5 leading-relaxed">
                      {[catalog?.address, catalog?.city, catalog?.state].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {orderTypeId === 3 && (
            <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#18181B]">
                    Choose Delivery Address
                  </h2>
                  <p className="text-xs text-[#747878]">
                    {addressList.length > 0
                      ? 'Select an address below or add a new drop pin'
                      : 'Pin your location on our map and add doorstep details'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate('/addresses/new', { state: { returnTo: '/delivery' } })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181B] text-white text-xs font-extrabold hover:bg-[#27272A] transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Address</span>
                </button>
              </div>

              {loadingAddresses && addressList.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#747878] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D33401]" />
                  <span>Loading your saved addresses...</span>
                </div>
              ) : addressList.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {addressList.map((addr: any) => {
                    const active = Number(activeAddress?.id) === Number(addr.id);
                    const isSavedInServerList = savedAddresses.some(
                      (s: any) => Number(s.id) === Number(addr.id)
                    );
                    const LabelIcon = getAddrLabelIcon(addr.label);
                    return (
                      <div
                        key={addr.id}
                        className={`rounded-xl border p-3.5 flex items-start justify-between gap-2 transition-all ${
                          active
                            ? 'border-[#D33401] bg-[#FFF7F4] ring-1 ring-[#D33401]/20'
                            : 'border-[#EAE5DC] bg-[#FAF7F2]/70 hover:bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectSavedAddress(addr)}
                          className="text-left flex-1 min-w-0 cursor-pointer flex items-start gap-2.5"
                        >
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                              active
                                ? 'bg-[#D33401] text-white'
                                : 'bg-white text-[#52525B] border border-[#EAE5DC]'
                            }`}
                          >
                            <LabelIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-[#18181B]">
                                {addr.label || 'Saved'}
                              </span>
                              {active && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D33401] text-white text-[9.5px] font-black uppercase">
                                  Selected
                                </span>
                              )}
                              {addr.isDefault && !active && (
                                <span className="px-1.5 py-0.5 rounded bg-[#E7F0EA] text-[#3E5845] text-[9.5px] font-bold">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#52525B] line-clamp-2 mt-1 leading-snug">
                              {formatDeliveryAddressLine(addr)}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-col sm:flex-row items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/addresses/edit/${addr.id}`, {
                                state: { returnTo: '/delivery', address: addr },
                              })
                            }
                            aria-label="Edit address"
                            className="p-1.5 rounded-lg text-[#747878] hover:text-[#18181B] hover:bg-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {isSavedInServerList && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(addr.id)}
                              aria-label="Delete saved address"
                              className="p-1.5 rounded-lg text-[#747878] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D4CFC7] bg-[#FAF7F2] p-6 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF1EC] text-[#D33401] flex items-center justify-center mx-auto">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-black text-[#18181B]">
                      Where should we deliver your order?
                    </p>
                    <p className="text-xs text-[#747878] max-w-sm mx-auto">
                      Pin your location on our full-screen map and enter flat/landmark details.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {!savedCustomer && (
                      <Link
                        to="/signin"
                        state={{
                          returnTo: '/delivery',
                          reason: 'Sign in with your mobile number to load your saved delivery addresses.',
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E0DDD8] bg-white text-[#18181B] text-xs font-extrabold hover:border-[#D33401] hover:text-[#D33401] transition-colors no-underline"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Sign in for Saved Addresses</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/addresses/new', { state: { returnTo: '/delivery' } })
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D33401] text-white text-xs font-extrabold hover:bg-[#b82d01] transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Delivery Address</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Serviceability Status Strip */}
              {activeAddress && (
                checkingServiceability ? (
                  <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-2.5 text-xs text-[#52525B] flex items-center gap-2 font-semibold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D33401]" />
                    <span>Checking delivery radius &amp; km-based delivery fee...</span>
                  </div>
                ) : serviceability ? (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                      serviceability.isServiceable === false
                        ? 'bg-red-50 border border-red-200 text-red-700'
                        : 'bg-[#E7F0EA]/70 border border-[#CBE0D2] text-[#2F4B37]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {serviceability.isServiceable === false ? (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3E5845]" />
                      )}
                      <span>
                        {serviceability.isServiceable === false
                          ? serviceability.reason ||
                            'This address is outside the restaurant delivery radius.'
                          : `Deliverable${
                              distanceKm > 0 ? ` · ${distanceKm.toFixed(1)} km from outlet` : ''
                            }${
                              Number.isFinite(Number(serviceability.deliveryFee))
                                ? Number(serviceability.deliveryFee) === 0
                                  ? ' · FREE Delivery'
                                  : ` · Delivery ₹${Number(serviceability.deliveryFee).toFixed(2)}`
                                : ''
                            }`}
                      </span>
                    </div>
                    {serviceability.isServiceable === false && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate('/addresses/new', { state: { returnTo: '/delivery' } })
                        }
                        className="text-xs underline font-extrabold cursor-pointer"
                      >
                        Pick closer address →
                      </button>
                    )}
                  </div>
                ) : null
              )}
            </section>
          )}

          {/* Card 3: Streamlined Receiver Contact & Optional Note */}
          <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] text-[#18181B] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">Receiver Contact</h2>
                  <p className="text-xs text-[#747878]">
                    {savedCustomer
                      ? hasSavedRealName && hasSavedValidPhone && !editingContact
                        ? `${contactName} · +91 ${api.sanitizeIndianMobile(contactPhone)}`
                        : 'Confirm receiver name & mobile for order updates'
                      : 'Sign in with mobile OTP on Checkout to load or save your contact details'}
                  </p>
                </div>
              </div>

              {savedCustomer ? (
                hasSavedRealName && hasSavedValidPhone && (
                  <button
                    type="button"
                    onClick={() => setEditingContact((v) => !v)}
                    className="px-3 py-1.5 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] hover:border-[#D33401] text-xs font-extrabold text-[#18181B] hover:text-[#D33401] transition-colors cursor-pointer"
                  >
                    {editingContact ? 'Done' : 'Change'}
                  </button>
                )
              ) : (
                <Link
                  to="/signin"
                  state={{
                    returnTo: '/delivery',
                    reason: 'Sign in with mobile OTP to sync your contact profile & saved addresses.',
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#FFDCD0] bg-[#FFF7F4] text-xs font-extrabold text-[#D33401] hover:bg-[#FFEAE2] transition-colors no-underline"
                >
                  Sign In Now →
                </Link>
              )}
            </div>

            {savedCustomer && (!hasSavedRealName || !hasSavedValidPhone || editingContact) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#F2EEE8]">
                <div>
                  <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#747878] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={50}
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-10 pr-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3F3F46] mb-1.5">
                    Mobile Number *
                  </label>
                  <div className="flex items-center h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] focus-within:border-[#D33401] focus-within:bg-white overflow-hidden transition-colors">
                    <span className="px-3 h-full flex items-center border-r border-[#E0DDD8] text-xs font-extrabold text-[#52525B] bg-[#F3EEE6]/70 select-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={contactPhone}
                      onChange={(e) =>
                        setContactPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      className="flex-1 h-full bg-transparent px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Compact Collapsible Kitchen / Delivery Note */}
            <div className="pt-2 border-t border-[#F2EEE8]">
              {!showNoteInput ? (
                <button
                  type="button"
                  onClick={() => setShowNoteInput(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#52525B] hover:text-[#D33401] cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5 text-[#D33401]" />
                  <span>
                    {orderNotes.trim()
                      ? `Order note: “${orderNotes.trim()}” · Edit`
                      : '+ Add kitchen / delivery note (optional)'}
                  </span>
                </button>
              ) : (
                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-xs font-bold text-[#3F3F46]">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="w-3.5 h-3.5 text-[#D33401]" />
                      Kitchen / Delivery Instructions (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNoteInput(false)}
                      className="text-[11px] font-bold text-[#D33401] hover:underline cursor-pointer"
                    >
                      Done
                    </button>
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    autoFocus
                    value={orderNotes}
                    onChange={(e) => handleNotesChange(e.target.value)}
                    placeholder="e.g. Ring bell once, less spicy, pack extra spoons..."
                    className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT STICKY STEP-1 SUMMARY & CONTINUE PANEL */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <div className="rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[#18181B]">Order Overview</h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3E5845]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Step 2 of 3
              </span>
            </div>

            <div className="space-y-2.5 text-xs pt-2 border-t border-[#F2EEE8]">
              <div className="flex justify-between text-[#52525B]">
                <span>Order Type</span>
                <span className="font-extrabold text-[#18181B]">
                  {orderTypeId === 3
                    ? 'Home Delivery'
                    : orderTypeId === 4
                    ? 'Dine-In / Counter'
                    : orderTypeId === 1
                    ? 'Table Dine-In'
                    : 'Self Pickup'}
                </span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>Items Subtotal ({pricing.itemCount})</span>
                <span className="font-bold text-[#18181B] tabular-nums">
                  ₹{pricing.subTotal.toFixed(2)}
                </span>
              </div>
              {orderTypeId === 3 && (
                <div className="flex justify-between text-[#52525B]">
                  <span>
                    Estimated Delivery{distanceKm > 0 ? ` (${distanceKm.toFixed(1)} km)` : ''}
                  </span>
                  <span className="font-bold text-[#18181B] tabular-nums">
                    {checkingServiceability
                      ? 'Checking...'
                      : !activeAddress
                      ? 'Add address'
                      : serviceability?.isServiceable === false
                      ? 'Unavailable'
                      : pricing.deliveryFee === 0
                      ? 'FREE'
                      : `₹${pricing.deliveryFee.toFixed(2)}`}
                  </span>
                </div>
              )}
            </div>

            {validationError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{validationError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleContinueToCheckout}
              className="hidden lg:inline-flex w-full h-12 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <span>
                {orderTypeId === 3 ? 'Deliver Here & Continue' : 'Continue to Checkout'}
              </span>
              <ArrowRight className="w-4 h-4 text-white" />
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Continue Bar (sits cleanly above MobileBottomDock) */}
      <div className="lg:hidden fixed bottom-[76px] md:bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EAE5DC] px-4 py-2.5 shadow-lg space-y-2">
        {validationError && (
          <div className="max-w-xl mx-auto rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] font-bold text-red-700 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{validationError}</span>
          </div>
        )}
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#747878] truncate">
              {orderTypeId === 3
                ? activeAddress?.label || 'Delivery'
                : orderTypeId === 2
                ? 'Self Pickup'
                : 'Dine-In'}
            </div>
            <div className="text-sm font-black text-[#18181B] tabular-nums">
              ₹{pricing.subTotal.toFixed(0)} + taxes
            </div>
          </div>
          <button
            type="button"
            onClick={handleContinueToCheckout}
            className="flex-1 max-w-[240px] h-11 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <span>Continue</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>

      {/* Delete Saved Address Confirmation Dialog */}
      {deleteConfirmId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-black text-[#18181B]">Remove saved address?</h3>
            <p className="text-xs text-[#52525B]">
              This delivery address will be removed from your saved list.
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
                onClick={() => void handleConfirmDeleteAddress()}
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
