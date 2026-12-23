import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bike,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Home,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Target,
  User,
  Utensils,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import OrderStepBar from '../components/OrderStepBar';
import { BagHeaderWatermark } from '../components/CartBagCards';
import {
  formatDeliveryAddressLine,
  getAddressLabelType,
  useDeliveryState,
} from '../hooks/useDeliveryState';
import { formatRoundOff, getCartLineKey, getItemEffectiveUnitPrice } from '@shared/cartUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';
const ORDER_REMARKS_KEY = 'menza_order_remarks';

const ADDRESS_ICON_MAP = {
  home: Home,
  work: Briefcase,
  pin: MapPin,
} as const;

const INSTRUCTION_CHIPS = [
  { label: 'Less spicy', icon: Flame, iconColor: 'text-red-500' },
  { label: 'No onion/garlic', icon: Ban, iconColor: 'text-rose-500' },
  { label: 'Pack extra spoons', icon: Leaf, iconColor: 'text-emerald-600' },
  { label: 'Call on arrival', icon: Phone, iconColor: 'text-amber-600' },
] as const;
const EASE = [0.22, 1, 0.36, 1] as const;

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
  } = useMarketplace();

  const isTableOrder = Boolean(activeTableId);
  const allowDelivery = !isTableOrder && catalog?.isDeliveryEnabled !== false;
  const allowPickup = !isTableOrder && catalog?.isSelfPickupEnabled !== false;
  const allowDineIn = catalog?.isDineInEnabled !== false;

  const [orderTypeId, setOrderTypeId] = useState<number>(() => {
    if (isTableOrder) return 1;
    if (preferredOrderMode === 'delivery' && allowDelivery) return 3;
    if (preferredOrderMode === 'dinein' && allowDineIn) return 1;
    if (preferredOrderMode === 'takeaway' && allowPickup) return 2;
    if (allowDelivery) return 3;
    if (allowDineIn) return 1;
    return 2;
  });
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
  const [editingContact, setEditingContact] = useState<boolean>(
    () =>
      !savedCustomer ||
      !contactName.trim() ||
      api.isPlaceholderCustomerName(contactName) ||
      !api.isValidIndianMobile(api.sanitizeIndianMobile(contactPhone))
  );
  const [showBagItems, setShowBagItems] = useState(false);
  const [showMobileBill, setShowMobileBill] = useState(false);

  const {
    savedAddresses,
    loadingAddresses,
    activeAddress,
    serviceability,
    checkingServiceability,
    pricing,
  } = useDeliveryState(orderTypeId, contactPhone, 0);

  useEffect(() => {
    if (savedCustomer?.name) setContactName((prev) => prev.trim() || savedCustomer.name);
    if (savedCustomer?.mobileNumber) {
      const clean = api.sanitizeIndianMobile(savedCustomer.mobileNumber);
      if (clean) setContactPhone((prev) => prev.trim() || clean);
    }
  }, [savedCustomer?.name, savedCustomer?.mobileNumber]);

  useEffect(() => {
    if (isTableOrder) {
      setOrderTypeId(1);
      return;
    }
    const isCurrentAllowed =
      (orderTypeId === 3 && allowDelivery) ||
      ((orderTypeId === 1 || orderTypeId === 4) && allowDineIn) ||
      (orderTypeId === 2 && allowPickup);
    if (!isCurrentAllowed) {
      if (allowDineIn && preferredOrderMode === 'dinein') {
        setOrderTypeId(1);
      } else if (allowPickup) {
        setOrderTypeId(2);
        setPreferredOrderMode('takeaway');
      } else if (allowDineIn) {
        setOrderTypeId(1);
        setPreferredOrderMode('dinein');
      } else if (allowDelivery) {
        setOrderTypeId(3);
        setPreferredOrderMode('delivery');
      }
    }
  }, [isTableOrder, allowDelivery, allowPickup, allowDineIn, orderTypeId, preferredOrderMode, setPreferredOrderMode]);

  const handleNotesChange = (val: string) => {
    setOrderNotes(val);
    try {
      if (val.trim()) sessionStorage.setItem(ORDER_REMARKS_KEY, val);
      else sessionStorage.removeItem(ORDER_REMARKS_KEY);
    } catch {}
  };

  const toggleChip = (chip: string) => {
    const parts = orderNotes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = parts.findIndex((p) => p.toLowerCase() === chip.toLowerCase());
    if (idx >= 0) parts.splice(idx, 1);
    else parts.push(chip);
    handleNotesChange(parts.join(', ').slice(0, 150));
  };

  const openAddressPage = () => {
    navigate('/delivery/addresses', {
      state: { returnTo: '/delivery', selectionMode: true },
    });
  };

  const handleSelectOrderType = (nextOrderTypeId: number) => {
    setOrderTypeId(nextOrderTypeId);
    setValidationError(null);
    if (nextOrderTypeId === 3) setPreferredOrderMode('delivery');
    else if (nextOrderTypeId === 1 || nextOrderTypeId === 4) setPreferredOrderMode('dinein');
    else setPreferredOrderMode('takeaway');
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
        openAddressPage();
        return;
      }
      if (pricing.shortfallForMinOrder > 0) {
        setValidationError(
          `Minimum delivery order is ₹${pricing.minDeliveryOrderAmount}. Add ₹${pricing.shortfallForMinOrder.toFixed(
            0
          )} more from the menu.`
        );
        return;
      }
      if (serviceability && serviceability.isServiceable === false) {
        setValidationError(
          serviceability.reason ||
            'Selected address is outside delivery radius. Pick another address or switch to Pickup.'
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
      if (
        api.isPlaceholderCustomerName(savedCustomer.name) &&
        !api.isPlaceholderCustomerName(cleanContactName)
      ) {
        const updated = api.updateSavedCustomerName(cleanContactName);
        if (updated) setSavedCustomerState(updated);
      }
    }

    navigate('/checkout', { state: { orderTypeId } });
  };

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-[#E85D04] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#18181B]">Your Bag is Empty</h1>
        <p className="text-sm text-[#747878]">Add dishes from any restaurant menu first.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-extrabold no-underline"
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
  const storeEncId =
    catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';
  const restaurantName =
    catalog?.restaurantName || cartItems[0]?.restaurantName || '';
  const ActiveAddrIcon = activeAddress
    ? ADDRESS_ICON_MAP[getAddressLabelType(activeAddress.label)]
    : MapPin;

  const prepMinutes = Number(catalog?.avgPrepTimeMinutes || 0) > 0 ? Number(catalog?.avgPrepTimeMinutes) : 20;

  const orderModes = [
    {
      id: 3,
      label: 'Home Delivery',
      shortLabel: 'Delivery',
      sub: allowDelivery
        ? Number(catalog?.deliveryFee || 0) === 0
          ? 'Doorstep · Free'
          : `Doorstep · ₹${Number(catalog?.deliveryFee || 0).toFixed(0)} fee`
        : 'Unavailable',
      icon: Bike,
      enabled: allowDelivery,
    },
    {
      id: 2,
      label: 'Self Pickup',
      shortLabel: 'Pickup',
      sub: `Ready ~${prepMinutes}m · ₹0 fee`,
      icon: ShoppingBag,
      enabled: allowPickup,
    },
    {
      id: 1,
      label: 'Dine-In',
      shortLabel: 'Dine-In',
      sub: 'Enjoy at outlet',
      icon: Utensils,
      enabled: allowDineIn,
    },
  ].filter((m) => m.enabled);

  const selectedModeLabel =
    orderTypeId === 3
      ? 'Home Delivery'
      : orderTypeId === 1 || orderTypeId === 4
      ? isTableOrder
        ? `Table ${activeTable?.tableNumber || activeTableId}`
        : 'Dine-In'
      : 'Self Pickup';

  const cleanSanitizedPhone = api.sanitizeIndianMobile(contactPhone);
  const contactReady =
    Boolean(contactName.trim()) &&
    !api.isPlaceholderCustomerName(contactName) &&
    api.isValidIndianMobile(cleanSanitizedPhone);

  const renderBillRows = () => (
    <>
      <div className="flex justify-between text-[#52525B]">
        <span>Items Subtotal</span>
        <span className="font-bold text-[#18181B] tabular-nums">
          ₹{pricing.subTotal.toFixed(2)}
        </span>
      </div>
      {pricing.hasRegisteredRestaurantGst ? (
        <>
          {pricing.cgstAmount > 0 && (
            <div className="flex justify-between text-[#52525B]">
              <span>Food CGST ({pricing.cgstPercentage}%)</span>
              <span className="font-bold text-[#18181B] tabular-nums">
                ₹{pricing.cgstAmount.toFixed(2)}
              </span>
            </div>
          )}
          {pricing.sgstAmount > 0 && (
            <div className="flex justify-between text-[#52525B]">
              <span>Food SGST ({pricing.sgstPercentage}%)</span>
              <span className="font-bold text-[#18181B] tabular-nums">
                ₹{pricing.sgstAmount.toFixed(2)}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="flex justify-between text-[#2F4B37]">
          <span>GST (Non-GST Restaurant)</span>
          <span className="font-bold tabular-nums">₹0.00</span>
        </div>
      )}
      {orderTypeId === 3 && (
        <>
          <div className="flex justify-between text-[#52525B]">
            <span>Delivery Charge{distanceKm > 0 ? ` (${distanceKm.toFixed(1)} km)` : ''}</span>
            <span className="font-bold text-[#18181B] tabular-nums">
              {checkingServiceability
                ? 'Checking...'
                : !activeAddress
                ? 'Select address'
                : serviceability?.isServiceable === false
                ? 'Unavailable'
                : pricing.deliveryFee === 0
                ? 'Free'
                : `₹${pricing.deliveryFee.toFixed(2)}`}
            </span>
          </div>
          {pricing.hasRegisteredRestaurantGst && pricing.deliveryGstAmount > 0 && (
            pricing.isInterState ? (
              <div className="flex justify-between text-[#52525B]">
                <span>Delivery IGST ({pricing.deliveryGstPercentage}%)</span>
                <span className="font-bold text-[#18181B] tabular-nums">
                  ₹{pricing.deliveryGstAmount.toFixed(2)}
                </span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-[#52525B]">
                  <span>Delivery CGST ({pricing.deliveryGstPercentage / 2}%)</span>
                  <span className="font-bold text-[#18181B] tabular-nums">
                    ₹{pricing.deliveryCgstAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-[#52525B]">
                  <span>Delivery SGST ({pricing.deliveryGstPercentage / 2}%)</span>
                  <span className="font-bold text-[#18181B] tabular-nums">
                    ₹{pricing.deliverySgstAmount.toFixed(2)}
                  </span>
                </div>
              </>
            )
          )}
        </>
      )}
      {pricing.roundOff !== 0 && (
        <div className="flex justify-between text-[#71717A]">
          <span>Round Off</span>
          <span className="font-semibold tabular-nums">{formatRoundOff(pricing.roundOff)}</span>
        </div>
      )}
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: EASE }}
        className="max-w-6xl xl:max-w-7xl mx-auto sm:px-6 lg:px-8 sm:py-6 pb-48 md:pb-28 lg:pb-14 space-y-4 sm:space-y-5"
      >
        {/* Warm Orange Gradient Header */}
        <header className="space-y-3">
          <div className="relative overflow-hidden bg-gradient-to-r from-[#FF7A1A] via-[#F26311] to-[#E24808] sm:rounded-3xl px-4 sm:px-6 py-4 sm:py-5 text-white shadow-[0_14px_32px_-16px_rgba(234,76,8,0.5)]">
            <BagHeaderWatermark />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  to="/cart"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/18 hover:bg-white/28 flex items-center justify-center text-white transition-all shrink-0"
                  aria-label="Back to bag"
                >
                  <ArrowLeft className="w-4.5 h-4.5" />
                </Link>
                <div className="min-w-0">
                  <h1 className="font-display text-lg sm:text-2xl font-black text-white tracking-tight truncate">
                    Order Setup
                  </h1>
                  <p className="text-[11.5px] sm:text-xs font-semibold text-white/85 truncate mt-0.5">
                    {restaurantName ? `${restaurantName} • Direct outlet order` : 'Direct outlet order'}
                  </p>
                </div>
              </div>

              <div className="hidden lg:block shrink-0">
                <OrderStepBar currentStep="delivery" isTableOrder={isTableOrder} />
              </div>
            </div>
          </div>

          <div className="px-3.5 sm:px-0 lg:hidden">
            <OrderStepBar currentStep="delivery" isTableOrder={isTableOrder} />
          </div>
        </header>

        <div className="px-3.5 sm:px-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* LEFT: Clean Numbered Modular Setup Cards */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. Order Mode Selection */}
            <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 space-y-3.5 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h2 className="text-sm sm:text-[15px] font-black text-[#18181B] tracking-tight">
                    How would you like your order?
                  </h2>
                </div>
                {!isTableOrder && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[#71717A]">
                    <Clock className="w-3 h-3 text-[#E85D04]" />
                    ~{prepMinutes} mins prep
                  </span>
                )}
              </div>

              {isTableOrder ? (
                <div className="rounded-2xl bg-[#FFF9F6] border border-[#F7DEC9] px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#E85D04] text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Utensils className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#18181B]">
                        Dine-In · Table {activeTable?.tableNumber || activeTableId}
                      </div>
                      <div className="text-xs text-[#71717A]">
                        Prepared fresh &amp; served directly at your table
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#EFF7F2] border border-[#D4E6D9] text-[11px] font-extrabold text-[#2F4B37] shrink-0">
                    Active Table
                  </span>
                </div>
              ) : (
                <div
                  className={`grid gap-2 sm:gap-3 ${
                    orderModes.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {orderModes.map((mode) => {
                    const Icon = mode.icon;
                    const active = orderTypeId === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleSelectOrderType(mode.id)}
                        className={`relative rounded-2xl p-3 sm:p-4 text-left border transition-all cursor-pointer flex flex-col justify-between gap-2.5 min-w-0 ${
                          active
                            ? 'bg-[#FFF9F6] border-[#E85D04] ring-1 ring-[#E85D04]/25 shadow-[0_8px_18px_-10px_rgba(232,93,4,0.28)]'
                            : 'bg-white border-[#EAE4DC] hover:border-[#D6CEC2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <Icon
                            className={`w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0 transition-colors ${
                              active ? 'text-[#E85D04]' : 'text-[#52525B]'
                            }`}
                          />
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              active
                                ? 'border-[#E85D04] bg-[#E85D04] text-white'
                                : 'border-[#D4CFC7] bg-white'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="text-[11.5px] sm:text-[13px] font-black text-[#18181B] leading-tight truncate">
                            {mode.label}
                          </div>
                          <div className="text-[10px] sm:text-[11px] font-medium text-[#71717A] mt-0.5 truncate">
                            {mode.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. Fulfillment Location / Address */}
            {!isTableOrder && (
              <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                <AnimatePresence mode="wait" initial={false}>
                  {orderTypeId !== 3 ? (
                    <motion.div
                      key="pickup-dinein"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE }}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0">
                            2
                          </span>
                          <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                            {orderTypeId === 2 ? 'Pickup Location' : 'Outlet Location'}
                          </h2>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF7F2] border border-[#D4E6D9] text-[10.5px] font-extrabold text-[#2F4B37]">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Zero Delivery Fee</span>
                        </span>
                      </div>

                      <div className="rounded-2xl border border-[#EAE4DC] bg-white overflow-hidden">
                        <div className="p-3.5 sm:p-4 flex items-start gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-[#FFF5EE] border border-[#F7DEC9] text-[#E85D04] flex items-center justify-center shrink-0">
                            <Store className="w-4.5 h-4.5" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="text-sm font-black text-[#18181B]">
                              {restaurantName || 'Partner Kitchen'}
                            </div>
                            <p className="text-xs text-[#52525B] leading-relaxed">
                              {[catalog?.address, catalog?.city, catalog?.state]
                                .filter(Boolean)
                                .join(', ') || 'Direct partner restaurant outlet'}
                            </p>
                          </div>
                        </div>
                        <div className="px-3.5 py-2.5 bg-[#EFF7F2] border-t border-[#DCECE2] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#2F4B37]">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Ready in ~{prepMinutes} mins</span>
                          </span>
                          {orderTypeId === 2 && (
                            <span className="text-[11px] font-semibold">
                              Pickup OTP shared after payment
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="delivery-loc"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE }}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0">
                            2
                          </span>
                          <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                            Delivery Address
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={openAddressPage}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#E85D04] hover:underline cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {activeAddress
                              ? savedAddresses.length > 1
                                ? `Change (${savedAddresses.length})`
                                : 'Change Pin'
                              : 'Select Address'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {loadingAddresses && !activeAddress ? (
                        <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE4DC] p-4 flex items-center gap-2.5 text-xs font-medium text-[#71717A]">
                          <Loader2 className="w-4 h-4 animate-spin text-[#E85D04]" />
                          <span>Loading your saved delivery address...</span>
                        </div>
                      ) : activeAddress ? (
                        <div className="space-y-2.5">
                          <div className="rounded-2xl border border-[#EAE4DC] bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={openAddressPage}
                              className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-[#FCFBF9] transition-colors cursor-pointer"
                            >
                              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                <div className="w-10 h-10 rounded-xl bg-[#FFF5EE] border border-[#F7DEC9] text-[#E85D04] flex items-center justify-center shrink-0 mt-0.5">
                                  <ActiveAddrIcon className="w-4.5 h-4.5" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center flex-wrap gap-2">
                                    <span className="text-sm font-black text-[#18181B]">
                                      {activeAddress.label || 'Delivery Pin'}
                                    </span>
                                    {activeAddress.isDefault && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#E7F5EC] text-[10px] font-extrabold text-[#2F4B37]">
                                        Default
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#52525B] leading-relaxed">
                                    {formatDeliveryAddressLine(activeAddress)}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                            </button>

                            {/* Connected Serviceability Strip */}
                            {checkingServiceability ? (
                              <div className="px-3.5 py-2.5 bg-[#FAF7F2] border-t border-[#EAE4DC] text-[11px] font-semibold text-[#71717A] flex items-center gap-2">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E85D04]" />
                                <span>Verifying outlet delivery zone &amp; distance...</span>
                              </div>
                            ) : serviceability ? (
                              <div
                                className={`px-3.5 py-2.5 border-t text-xs font-bold flex items-center justify-between gap-2 ${
                                  serviceability.isServiceable === false
                                    ? 'bg-red-50 border-red-200 text-red-700'
                                    : 'bg-[#EFF7F2] border-[#DCECE2] text-[#2F4B37]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  {serviceability.isServiceable === false ? (
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Target className="w-3.5 h-3.5 shrink-0 text-[#2F4B37]" />
                                  )}
                                  <span className="truncate">
                                    {serviceability.isServiceable === false
                                      ? serviceability.reason ||
                                        'Outside restaurant delivery radius.'
                                      : `Deliverable by restaurant partner${
                                          distanceKm > 0 ? ` · ${distanceKm.toFixed(1)} km` : ''
                                        }`}
                                  </span>
                                </span>
                                {serviceability.isServiceable !== false &&
                                  Number.isFinite(Number(serviceability.deliveryFee)) && (
                                    <span className="font-black pl-2.5 border-l border-[#C9E2D2] shrink-0 tabular-nums">
                                      {Number(serviceability.deliveryFee) === 0
                                        ? 'FREE'
                                        : `₹${Number(serviceability.deliveryFee).toFixed(0)} fee`}
                                    </span>
                                  )}
                              </div>
                            ) : null}
                          </div>

                          {pricing.shortfallForMinOrder > 0 && (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-800 flex items-center justify-between gap-2">
                              <span>
                                Minimum delivery order is ₹{pricing.minDeliveryOrderAmount}
                              </span>
                              {storeEncId && (
                                <Link
                                  to={`/store/${encodeURIComponent(storeEncId)}`}
                                  className="text-[#E85D04] underline shrink-0"
                                >
                                  Add ₹{pricing.shortfallForMinOrder.toFixed(0)} more
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-2xl border-2 border-dashed border-[#DDD5C8] bg-[#FAF7F2]/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                          <div className="space-y-1">
                            <div className="text-xs font-black text-[#18181B]">
                              Where should we deliver?
                            </div>
                            <p className="text-xs text-[#71717A]">
                              Pick a saved address or drop a map pin for outlet-managed delivery.
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={openAddressPage}
                              className="px-4 py-2.5 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-extrabold cursor-pointer transition-colors shadow-2xs"
                            >
                              Choose Address
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate('/addresses/new', { state: { returnTo: '/delivery' } })
                              }
                              className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-white border border-[#E0DDD8] text-xs font-extrabold text-[#18181B] hover:border-[#E85D04] cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              New Pin
                            </button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )}

            {/* 3. Receiver Contact Card */}
            <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 space-y-3 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    {isTableOrder ? 2 : 3}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                      Receiver Details
                    </h2>
                    <p className="text-[11px] text-[#71717A] leading-snug mt-0.5">
                      We&apos;ll use this number to share order updates (OTP, tracking, etc.)
                    </p>
                  </div>
                </div>

                {contactReady && !editingContact && (
                  <button
                    type="button"
                    onClick={() => setEditingContact(true)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFF8F3] hover:bg-[#FFF4EC] border border-[#F5E4D9] text-xs font-extrabold text-[#E85D04] transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {contactReady && !editingContact ? (
                <div className="rounded-2xl border border-[#EAE4DC] bg-white px-3.5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE4DC] text-[#52525B] flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#18181B] truncate">
                        {contactName}
                      </div>
                      <div className="text-xs font-semibold text-[#52525B] tabular-nums">
                        +91 {cleanSanitizedPhone}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF7F2] border border-[#D4E6D9] text-[11px] font-extrabold text-[#2F4B37] shrink-0">
                    <MessageCircle className="w-3.5 h-3.5 text-[#3E5845]" />
                    <span>Notify</span>
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {!savedCustomer && (
                    <div className="rounded-xl bg-[#FFF9F6] border border-[#FFE4D8] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#52525B] font-medium">
                        Have an account? Sync saved addresses automatically.
                      </span>
                      <Link
                        to="/signin"
                        state={{
                          returnTo: '/delivery',
                          nextState: { orderTypeId },
                          reason: 'Sign in with mobile OTP to sync profile & addresses.',
                        }}
                        className="font-extrabold text-[#E85D04] hover:underline no-underline"
                      >
                        Sign In with OTP →
                      </Link>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-bold text-[#52525B]">Full Name</span>
                      <input
                        type="text"
                        maxLength={50}
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Receiver full name"
                        className="w-full h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2]/60 focus:bg-white px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#E85D04] focus:outline-none transition-colors"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-bold text-[#52525B]">Mobile Number</span>
                      <div className="flex items-center h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2]/60 focus-within:bg-white focus-within:border-[#E85D04] overflow-hidden transition-colors">
                        <span className="px-3 h-full flex items-center border-r border-[#E0DDD8] text-xs font-extrabold text-[#52525B] bg-[#FAF7F2]">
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
                          placeholder="10-digit mobile"
                          className="flex-1 h-full bg-transparent px-3 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none"
                        />
                      </div>
                    </label>
                  </div>

                  {contactReady && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingContact(false)}
                        className="text-xs font-extrabold text-[#E85D04] hover:underline cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 4. Special Instructions Card */}
            <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 space-y-3 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#FFF5EE] border border-[#F7DEC9] text-[#E85D04] flex items-center justify-center shrink-0 mt-0.5">
                    <MessageSquareText className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                      Special Instructions
                    </h2>
                    <p className="text-[11px] text-[#71717A] mt-0.5">
                      Optional: Add any preferences or request for the restaurant.
                    </p>
                  </div>
                </div>
                {orderNotes.trim() && (
                  <button
                    type="button"
                    onClick={() => handleNotesChange('')}
                    className="text-[11px] font-bold text-[#71717A] hover:text-[#E85D04] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <input
                type="text"
                maxLength={150}
                value={orderNotes}
                onChange={(e) => handleNotesChange(e.target.value)}
                placeholder="e.g. Less spicy, ring bell once, avoid plastic cutlery"
                className="w-full h-11 rounded-2xl border border-transparent bg-[#F4F3F1] focus:bg-white focus:border-[#E85D04] px-4 text-base sm:text-sm text-[#18181B] placeholder:text-[#8E8C88] focus:outline-none transition-colors"
              />

              <div className="flex flex-wrap gap-2">
                {INSTRUCTION_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  const active = orderNotes.toLowerCase().includes(chip.label.toLowerCase());
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => toggleChip(chip.label)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border shadow-2xs ${
                        active
                          ? 'bg-[#FFF4EC] border-[#E85D04] text-[#E85D04]'
                          : 'bg-white border-[#EAE4DC] text-[#3F3F46] hover:border-[#E85D04]/50'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${chip.iconColor}`} />
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Mobile Collapsible Bill Details */}
            <section className="lg:hidden rounded-3xl bg-white border border-[#EAE4DC] overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setShowMobileBill((v) => !v)}
                className="w-full px-5 py-4 flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black text-[#18181B]">Bill Details</div>
                  <div className="text-[11px] text-[#71717A] mt-0.5">
                    {pricing.itemCount} {pricing.itemCount === 1 ? 'item' : 'items'} · Est. Total ₹
                    {pricing.grandTotal.toFixed(2)}
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#71717A] transition-transform ${
                    showMobileBill ? 'rotate-180 text-[#E85D04]' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {showMobileBill && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: EASE }}
                    className="overflow-hidden border-t border-[#F1ECE4]"
                  >
                    <div className="px-5 py-4 space-y-2.5 text-xs bg-[#FCFBF9]">
                      {renderBillRows()}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>

          {/* RIGHT: Desktop Sticky Premium Order Summary */}
          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white border border-[#EAE4DC] overflow-hidden shadow-[0_14px_36px_-18px_rgba(24,24,27,0.14)]">
              <div className="px-6 py-4 bg-[#FDF5F1] border-b border-[#F2E6E0] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">Order Summary</h2>
                  <p className="text-[11px] font-medium text-[#71717A] truncate mt-0.5">
                    {selectedModeLabel}{restaurantName ? ` · ${restaurantName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBagItems((v) => !v)}
                  className="px-2.5 py-1 rounded-full bg-white border border-[#F0DDD4] text-[11px] font-extrabold text-[#E85D04] hover:border-[#E85D04]/40 cursor-pointer inline-flex items-center gap-1 transition-colors"
                >
                  <span>
                    {pricing.itemCount} {pricing.itemCount === 1 ? 'item' : 'items'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showBagItems ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <AnimatePresence initial={false}>
                  {showBagItems && (
                    <motion.ul
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE }}
                      className="overflow-hidden space-y-2 pb-3 border-b border-[#F1ECE4]"
                    >
                      {cartItems.map((ci) => (
                        <li
                          key={getCartLineKey(ci)}
                          className="flex justify-between gap-2 text-xs text-[#52525B]"
                        >
                          <span className="truncate">
                            <strong className="text-[#18181B]">{ci.quantity}×</strong>{' '}
                            {ci.itemName || ci.name}
                          </span>
                          <span className="font-bold text-[#18181B] tabular-nums">
                            ₹{(getItemEffectiveUnitPrice(ci) * Number(ci.quantity || 1)).toFixed(0)}
                          </span>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>

                <div className="space-y-2.5 text-xs">
                  {renderBillRows()}
                  <div className="flex justify-between items-baseline text-base font-black text-[#18181B] pt-3.5 border-t border-dashed border-[#E4DDD3]">
                    <span>Estimated Total</span>
                    <span className="tabular-nums text-xl">₹{pricing.grandTotal.toFixed(2)}</span>
                  </div>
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
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer transition-all"
                >
                  <span>
                    {orderTypeId === 3 && !activeAddress
                      ? 'Select Delivery Address'
                      : `Continue to Pay · ₹${pricing.grandTotal.toFixed(0)}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#71717A] pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845]" />
                  <span>Direct outlet order · Zero platform fee</span>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Clean Floating Bottom Continue Card (Mobile & Tablet, sits cleanly above MobileBottomDock) */}
        <div className="lg:hidden fixed bottom-[82px] md:bottom-4 inset-x-0 z-30 px-3 sm:px-6 pointer-events-none">
          <div className="max-w-xl mx-auto pointer-events-auto space-y-1.5">
            {validationError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-[11px] font-bold text-red-700 flex items-center gap-1.5 shadow-sm">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{validationError}</span>
              </div>
            )}
            <div className="rounded-3xl bg-white/98 backdrop-blur-md border border-[#EAE4DC] px-4 py-3 shadow-[0_12px_32px_-8px_rgba(24,24,27,0.16)] flex items-center justify-between gap-3">
              <div className="min-w-0 pr-3 border-r border-[#EFEAE1]">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#71717A] truncate">
                  {selectedModeLabel}
                  {orderTypeId === 3 && activeAddress
                    ? ` · ${activeAddress.label || 'Pinned'}`
                    : ''}
                </div>
                <div className="text-lg font-black text-[#18181B] tabular-nums leading-tight">
                  ₹{pricing.grandTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleContinueToCheckout}
                className="flex-1 max-w-[225px] h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer transition-all"
              >
                <span>
                  {orderTypeId === 3 && !activeAddress ? 'Select Address' : 'Continue to Pay'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
