import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  MessageSquareText,
  Pencil,
  RefreshCw,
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
import { useDeliveryState, formatDeliveryAddressLine } from '../hooks/useDeliveryState';
import { useOrderPayment } from '../hooks/useOrderPayment';
import { ENV } from '../config/env';
import {
  formatRoundOff,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';
import { resolveStorePaymentCapabilities } from '@shared/paymentUtils';
import {
  getStoreClosedMessage,
  getStoreStatusLabel,
  isStoreAcceptingOrders,
} from '@shared/storeStatusUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';
const ORDER_REMARKS_KEY = 'menza_order_remarks';
const EASE = [0.22, 1, 0.36, 1] as const;

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    catalog,
    storeOperatingStatus,
    storeStatusRefreshing,
    refreshStoreOperatingStatus,
    activeTable,
    activeTableId,
    cartItems,
    savedCustomer,
    preferredOrderMode,
    showToast,
  } = useMarketplace();
  const { submitting, executeOrderPayment } = useOrderPayment();

  const isTableOrder = Boolean(activeTableId);
  const routeOrderTypeId = (location.state as { orderTypeId?: number } | null)?.orderTypeId;

  const [orderTypeId, setOrderTypeId] = useState<number>(() => {
    if (isTableOrder) return 1;
    if (routeOrderTypeId) return routeOrderTypeId === 4 ? 1 : routeOrderTypeId;
    if (preferredOrderMode === 'delivery') return 3;
    if (preferredOrderMode === 'dinein') return 1;
    return 2;
  });

  // Guest / Customer fields (auto-filled from savedCustomer or local guest profile)
  const [customerName, setCustomerName] = useState<string>(() => {
    if (savedCustomer?.name) return savedCustomer.name;
    try {
      const g = JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}');
      return g.name || '';
    } catch {
      return '';
    }
  });
  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    if (savedCustomer?.mobileNumber) return savedCustomer.mobileNumber;
    try {
      const g = JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}');
      return g.mobileNumber || '';
    } catch {
      return '';
    }
  });
  const savedOrderRemarks = useMemo(() => {
    try {
      return (sessionStorage.getItem(ORDER_REMARKS_KEY) || '').trim();
    } catch {
      return '';
    }
  }, []);

  const resolvedCustomerName = useMemo(() => {
    if (savedCustomer?.name?.trim()) return savedCustomer.name.trim();
    if (customerName.trim()) return customerName.trim();
    return 'Customer';
  }, [savedCustomer?.name, customerName]);

  const resolvedCustomerPhone = useMemo(() => {
    return api.sanitizeIndianMobile(
      savedCustomer?.mobileNumber || customerPhone || ''
    );
  }, [savedCustomer?.mobileNumber, customerPhone]);

  // Payment Gateway Config & Selected Method
  const [gatewayConfig, setGatewayConfig] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'COUNTER'>('ONLINE');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isTableOrder) {
      setOrderTypeId(1);
    } else if (routeOrderTypeId) {
      setOrderTypeId(routeOrderTypeId === 4 ? 1 : routeOrderTypeId);
    } else if (preferredOrderMode === 'delivery') {
      setOrderTypeId(3);
    } else if (preferredOrderMode === 'dinein') {
      setOrderTypeId(1);
    } else {
      setOrderTypeId(2);
    }
  }, [isTableOrder, routeOrderTypeId, preferredOrderMode]);

  const {
    loadingAddresses,
    activeAddress,
    deliveryLat,
    deliveryLng,
    deliveryState,
    serviceability,
    checkingServiceability,
    pricing,
  } = useDeliveryState(orderTypeId, customerPhone, 0);

  // Reactively sync account details whenever user signs in
  useEffect(() => {
    if (savedCustomer?.name) {
      setCustomerName(savedCustomer.name);
    }
    if (savedCustomer?.mobileNumber) {
      const cleanSavedPhone = api.sanitizeIndianMobile(savedCustomer.mobileNumber);
      if (cleanSavedPhone) setCustomerPhone(cleanSavedPhone);
    }
  }, [savedCustomer?.name, savedCustomer?.mobileNumber]);

  // Fallback contact fill from selected delivery address when fields are empty
  useEffect(() => {
    if (!activeAddress) return;
    if (!customerName.trim() && activeAddress.recipientName) {
      setCustomerName(activeAddress.recipientName);
    }
    if (!customerPhone.trim() && activeAddress.mobileNumber) {
      setCustomerPhone(api.sanitizeIndianMobile(activeAddress.mobileNumber));
    }
  }, [activeAddress]);

  useEffect(() => {
    void api.getPaymentGatewayConfig().then(setGatewayConfig).catch(() => {});
  }, []);

  const paymentCaps = useMemo(
    () =>
      resolveStorePaymentCapabilities(
        catalog,
        storeOperatingStatus,
        gatewayConfig,
        orderTypeId,
        isTableOrder,
        ENV.DIRECT_SAAS_MODE
      ),
    [catalog, storeOperatingStatus, gatewayConfig, orderTypeId, isTableOrder]
  );

  useEffect(() => {
    if (paymentCaps.requireOnlinePayment || (paymentCaps.allowOnlinePayment && !paymentCaps.allowPayAtCounterOrCod)) {
      setPaymentMethod('ONLINE');
    } else if (!paymentCaps.allowOnlinePayment && paymentCaps.allowPayAtCounterOrCod) {
      setPaymentMethod('COUNTER');
    }
  }, [paymentCaps.requireOnlinePayment, paymentCaps.allowOnlinePayment, paymentCaps.allowPayAtCounterOrCod]);

  const resolveActiveDeliveryAddressText = (): string => {
    if (orderTypeId !== 3) return '';
    return formatDeliveryAddressLine(activeAddress);
  };

  const isStoreOpen = isStoreAcceptingOrders(storeOperatingStatus);
  const storeStatusLabel = getStoreStatusLabel(storeOperatingStatus, false);
  const storeClosedMessage = getStoreClosedMessage(storeOperatingStatus);

  const handlePlaceOrder = async () => {
    setFormError(null);
    if (!isStoreOpen) {
      setFormError(storeClosedMessage);
      return;
    }
    if (paymentCaps.onlinePaymentUnavailableReason && !paymentCaps.allowPayAtCounterOrCod) {
      setFormError(paymentCaps.onlinePaymentUnavailableReason);
      return;
    }
    if (cartItems.length === 0) {
      setFormError('Your cart is empty.');
      return;
    }
    if (!savedCustomer) {
      showToast('Please sign in with mobile OTP before placing your order.', 'info');
      navigate('/signin', {
        state: {
          returnTo: '/checkout',
          nextState: { orderTypeId },
          reason: 'Please sign in with your mobile number via OTP before placing your order.',
        },
      });
      return;
    }
    const cleanName = resolvedCustomerName;
    const cleanPhone = resolvedCustomerPhone;
    if (!api.isValidIndianMobile(cleanPhone)) {
      setFormError('Valid 10-digit mobile number is required. Please sign in or update contact details.');
      return;
    }

    // Persist contact details cleanly for repeat checkouts
    try {
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify({ name: cleanName, mobileNumber: cleanPhone }));
    } catch {}

    let deliveryAddressText = '';
    if (orderTypeId === 3) {
      if (!activeAddress) {
        setFormError('Please add or select a delivery address before placing your order.');
        return;
      }
      if (pricing.shortfallForMinOrder > 0) {
        setFormError(
          `Minimum order for delivery is ₹${pricing.minDeliveryOrderAmount}. Add ₹${pricing.shortfallForMinOrder.toFixed(
            0
          )} more.`
        );
        return;
      }
      if (serviceability && serviceability.isServiceable === false) {
        setFormError(
          serviceability.reason ||
            'Selected delivery address is outside this restaurant delivery radius. Try a closer address or Self Pickup.'
        );
        return;
      }
      deliveryAddressText = resolveActiveDeliveryAddressText();
    }

    const restId = Number(catalog?.restaurantId || cartItems[0]?.restaurantId || 1);
    const encRestId = String(catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '');
    const deliveryTypeLabel =
      orderTypeId === 3 ? 'Delivery' : orderTypeId === 2 ? 'Takeaway' : 'Dine-In';

    const orderPayload = {
      restaurantId: restId,
      encryptedRestaurantId: encRestId,
      tableId: isTableOrder ? activeTableId : null,
      tableNumber: isTableOrder ? String(activeTable?.tableNumber || activeTableId) : null,
      orderTypeId,
      deliveryType: deliveryTypeLabel,
      isHomeDelivery: orderTypeId === 3,
      collectorType: 'RESTAURANT_DIRECT',
      gstNumber: catalog?.gstNumber || undefined,
      cgstPercentage: pricing.cgstPercentage,
      sgstPercentage: pricing.sgstPercentage,
      foodCgstPercentage: pricing.cgstPercentage,
      foodSgstPercentage: pricing.sgstPercentage,
      isEcoSection95: false,
      ecoGstNumber: undefined,
      placeOfSupplyStateCode: pricing.placeOfSupplyStateCode || undefined,
      deliveryAddressId: orderTypeId === 3 ? activeAddress?.id || undefined : undefined,
      deliveryAddress: orderTypeId === 3 ? deliveryAddressText : undefined,
      deliveryHouseFlatFloor: orderTypeId === 3 ? activeAddress?.houseFlatFloor || undefined : undefined,
      deliveryLandmark: orderTypeId === 3 ? activeAddress?.landmark || undefined : undefined,
      deliveryCity: orderTypeId === 3 ? String(activeAddress?.city || catalog?.city || '').trim() || undefined : undefined,
      deliveryState: orderTypeId === 3 ? String(activeAddress?.state || deliveryState || '').trim() || undefined : undefined,
      deliveryStateCode: orderTypeId === 3 ? pricing.placeOfSupplyStateCode || undefined : undefined,
      deliveryPincode: orderTypeId === 3 ? String(activeAddress?.pincode || '').trim() || undefined : undefined,
      customerLatitude: orderTypeId === 3 ? deliveryLat : undefined,
      customerLongitude: orderTypeId === 3 ? deliveryLng : undefined,
      deliveryFee: pricing.deliveryFee,
      deliveryGstAmount: pricing.deliveryGstAmount,
      deliveryCgstAmount: pricing.deliveryCgstAmount,
      deliverySgstAmount: pricing.deliverySgstAmount,
      deliveryIgstAmount: pricing.deliveryIgstAmount,
      deliveryGstPercentage: pricing.deliveryGstPercentage,
      platformFee: pricing.platformFee,
      platformFeeGstAmount: pricing.platformFeeGstAmount,
      platformFeeCgstAmount: pricing.platformFeeCgstAmount,
      platformFeeSgstAmount: pricing.platformFeeSgstAmount,
      platformFeeIgstAmount: pricing.platformFeeIgstAmount,
      platformFeeGstPercentage: pricing.platformFeeGstPercentage,
      customerName: cleanName,
      customerPhone: cleanPhone,
      mobileNumber: cleanPhone,
      remarks: savedOrderRemarks || undefined,
      items: cartItems.map((ci) => ({
        itemId: Number(ci.itemId || ci.id),
        itemName: ci.itemName || ci.name,
        quantity: Number(ci.quantity || 1),
        unitPrice: getItemEffectiveUnitPrice(ci),
        totalAmount: getItemEffectiveUnitPrice(ci) * Number(ci.quantity || 1),
        variantId: ci.variantId,
        variantName: ci.variantName,
        modifiers: ci.modifiers,
        cookingInstruction: ci.cookingInstruction,
      })),
      subTotal: pricing.subTotal,
      cgstAmount: pricing.cgstAmount,
      sgstAmount: pricing.sgstAmount,
      taxAmount: pricing.taxAmount,
      discountAmount: pricing.discountAmount,
      totalAmount: pricing.grandTotal,
    };

    try {
      await executeOrderPayment({
        orderPayload,
        paymentMethod,
        hasRazorpay: paymentCaps.hasRazorpay,
        restaurantId: restId,
        restaurantName: catalog?.restaurantName,
        razorpayKeyId: catalog?.razorpayKeyId,
        grandTotal: pricing.grandTotal,
        cleanName,
        cleanPhone,
        orderTypeId,
        isTableOrder,
        tableId: activeTableId,
        remarks: savedOrderRemarks,
      });
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Checkout failed. Please try again.');
    }
  };

  const storeName = catalog?.restaurantName || cartItems[0]?.restaurantName || '';
  const storeEncId = catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';
  const storeHomePath =
    !ENV.ENABLE_MARKETPLACE_LANDING && catalog?.storeSlug
      ? `/${encodeURIComponent(catalog.storeSlug)}`
      : storeEncId
      ? `/store/${encodeURIComponent(storeEncId)}`
      : '/';

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 sm:py-24 text-center space-y-5">
        <div className="w-20 h-20 rounded-3xl bg-[#FFF5EE] border border-[#F7DEC9] mx-auto flex items-center justify-center text-[#E85D04] shadow-xs">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-black text-[#18181B]">Nothing in Cart to Checkout</h1>
          <p className="text-xs sm:text-sm text-[#71717A]">
            {storeName
              ? `Add dishes from ${storeName} before checking out.`
              : 'Add dishes from the restaurant menu first.'}
          </p>
        </div>
        <Link
          to={storeHomePath}
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs sm:text-sm font-extrabold no-underline shadow-[0_10px_22px_-10px_rgba(232,93,4,0.5)] transition-all"
        >
          <span>{storeName ? `Back to ${storeName}` : storeEncId ? 'Back to Menu' : 'Browse Restaurants'}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE }}
        className="max-w-6xl xl:max-w-7xl mx-auto sm:px-6 lg:px-8 sm:py-6 pb-48 md:pb-28 lg:pb-14 space-y-5"
      >
        {/* Warm Orange Gradient Header */}
        <header className="space-y-3">
          <div className="relative overflow-hidden bg-gradient-to-r from-[#FF7A1A] via-[#F26311] to-[#E24808] sm:rounded-3xl px-4 sm:px-6 py-4 sm:py-5 text-white shadow-[0_14px_32px_-16px_rgba(234,76,8,0.5)]">
            <BagHeaderWatermark />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  to={isTableOrder ? '/cart' : '/delivery'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/18 hover:bg-white/28 flex items-center justify-center text-white transition-colors shrink-0"
                  aria-label={isTableOrder ? 'Back to bag' : 'Back to order setup'}
                >
                  <ArrowLeft className="w-4.5 h-4.5" />
                </Link>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-lg sm:text-2xl font-black text-white tracking-tight truncate">
                      Review &amp; Payment
                    </h1>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold text-white tabular-nums">
                      {pricing.itemCount} {pricing.itemCount === 1 ? 'Item' : 'Items'}
                    </span>
                  </div>
                  {storeName && (
                    <p className="text-[11.5px] sm:text-xs font-semibold text-white/85 truncate mt-0.5">
                      {storeName} • Direct outlet checkout
                    </p>
                  )}
                </div>
              </div>

              <div className="hidden lg:block shrink-0">
                <OrderStepBar currentStep="checkout" isTableOrder={isTableOrder} />
              </div>
            </div>
          </div>

          <div className="px-3.5 sm:px-0 lg:hidden">
            <OrderStepBar currentStep="checkout" isTableOrder={isTableOrder} />
          </div>
        </header>

        <div className="px-3.5 sm:px-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* LEFT COLUMN: Modular White Cards */}
          <div className="lg:col-span-8 space-y-4">
            {!isStoreOpen && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4.5 h-4.5 text-red-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-red-800">{storeStatusLabel}</div>
                    <p className="text-[11.5px] font-medium text-red-700 mt-0.5 leading-snug">
                      {storeClosedMessage}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshStoreOperatingStatus()}
                  disabled={storeStatusRefreshing}
                  aria-label="Refresh restaurant status"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-100/60 text-red-700 text-[11px] font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${storeStatusRefreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            )}

            {/* 1. Fulfillment & Verification Card */}
            <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 space-y-3.5 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                    {orderTypeId === 3
                      ? 'Delivery Details'
                      : isTableOrder
                      ? 'Table Dining Details'
                      : orderTypeId === 2
                      ? 'Pickup Details'
                      : 'Outlet Dining Details'}
                  </h2>
                </div>

                {!isTableOrder && (
                  <div className="flex items-center gap-2 shrink-0">
                    {orderTypeId === 3 && (
                      <Link
                        to="/delivery/addresses"
                        state={{ returnTo: '/checkout', selectionMode: true }}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-[#E85D04] hover:underline no-underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{activeAddress ? 'Change Pin' : 'Select Address'}</span>
                      </Link>
                    )}
                    <Link
                      to="/delivery"
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#F5E4D9] bg-[#FFF8F3] hover:bg-[#FFF4EC] text-xs font-extrabold text-[#E85D04] transition-colors no-underline"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit Setup</span>
                    </Link>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#EAE4DC] bg-white overflow-hidden">
                <div className="p-3.5 sm:p-4 space-y-3">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FFF5EE] border border-[#F7DEC9] text-[#E85D04] flex items-center justify-center shrink-0">
                      {orderTypeId === 3 ? (
                        <Bike className="w-4.5 h-4.5" />
                      ) : orderTypeId === 2 ? (
                        <ShoppingBag className="w-4.5 h-4.5" />
                      ) : !isTableOrder && (orderTypeId === 1 || orderTypeId === 4) ? (
                        <Utensils className="w-4.5 h-4.5" />
                      ) : (
                        <Store className="w-4.5 h-4.5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-[#18181B]">
                          {isTableOrder
                            ? `Dine-In · Table ${activeTable?.tableNumber || activeTableId}`
                            : orderTypeId === 3
                            ? activeAddress?.label || 'Delivery Address'
                            : orderTypeId === 2
                            ? 'Self Pickup'
                            : 'Dine-In at Outlet'}
                        </span>
                        {orderTypeId === 3 && activeAddress?.isDefault && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EFF7F2] text-[#2F4B37] text-[10px] font-extrabold">
                            Default
                          </span>
                        )}
                      </div>

                      {orderTypeId === 3 ? (
                        activeAddress ? (
                          <p className="text-xs text-[#52525B] leading-relaxed">
                            {resolveActiveDeliveryAddressText()}
                          </p>
                        ) : loadingAddresses ? (
                          <p className="text-xs text-[#71717A]">Loading saved address...</p>
                        ) : (
                          <p className="text-xs text-red-600 font-bold">
                            No delivery address selected yet.
                          </p>
                        )
                      ) : (
                        <p className="text-xs text-[#52525B] leading-snug">
                          {[storeName || 'Partner Outlet', catalog?.address, catalog?.city]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#71717A]">
                        <span className="inline-flex items-center gap-1.5">
                          <User className="w-3 h-3 text-[#52525B]" />
                          <span className="font-bold text-[#18181B]">{resolvedCustomerName}</span>
                          {resolvedCustomerPhone && (
                            <span className="tabular-nums">· +91 {resolvedCustomerPhone}</span>
                          )}
                          {savedCustomer && api.isValidIndianMobile(resolvedCustomerPhone) && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-[#EFF7F2] text-[#2F4B37] text-[10px] font-extrabold">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Verified
                            </span>
                          )}
                        </span>
                        {savedOrderRemarks && (
                          <span className="inline-flex items-center gap-1 text-[#52525B] truncate max-w-xs sm:max-w-md">
                            <MessageSquareText className="w-3 h-3 text-[#E85D04] shrink-0" />
                            <span className="truncate">&ldquo;{savedOrderRemarks}&rdquo;</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Connected Bottom Green / Verification Status Band */}
                {orderTypeId !== 3 ? (
                  <div className="px-3.5 py-2.5 bg-[#EFF7F2] border-t border-[#DCECE2] flex items-center justify-between gap-2 text-xs font-bold text-[#2F4B37]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {orderTypeId === 2
                          ? 'OTP verification code issued right after checkout'
                          : isTableOrder
                          ? 'Served fresh straight to your table'
                          : 'Verified outlet order'}
                      </span>
                    </span>
                    <span className="font-black pl-2.5 border-l border-[#C9E2D2] shrink-0">
                      ₹0 Delivery Fee
                    </span>
                  </div>
                ) : activeAddress && checkingServiceability ? (
                  <div className="px-3.5 py-2.5 bg-[#FAF7F2] border-t border-[#EAE4DC] text-[11px] font-semibold text-[#71717A] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E85D04]" />
                    <span>Verifying outlet delivery zone &amp; distance...</span>
                  </div>
                ) : activeAddress && serviceability ? (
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
                        <Target className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {serviceability.isServiceable === false
                          ? serviceability.reason || 'Selected address is outside delivery radius.'
                          : (() => {
                              const km = Number(
                                serviceability.estimatedRoadDistanceKm ??
                                  serviceability.distanceKm ??
                                  serviceability.straightDistanceKm ??
                                  0
                              );
                              return `Deliverable by restaurant partner${km > 0 ? ` · ${km.toFixed(1)} km` : ''}`;
                            })()}
                      </span>
                    </span>

                    {serviceability.isServiceable === false ? (
                      <Link
                        to="/delivery/addresses"
                        state={{ returnTo: '/checkout', selectionMode: true }}
                        className="underline font-extrabold shrink-0"
                      >
                        Change Pin
                      </Link>
                    ) : (
                      Number.isFinite(Number(serviceability.deliveryFee)) && (
                        <span className="font-black pl-2.5 border-l border-[#C9E2D2] shrink-0 tabular-nums">
                          {Number(serviceability.deliveryFee) === 0
                            ? 'FREE Delivery'
                            : `₹${Number(serviceability.deliveryFee).toFixed(0)} fee`}
                        </span>
                      )
                    )}
                  </div>
                ) : null}
              </div>
            </section>

            {/* 2. Payment Method Card */}
            <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-6 space-y-4 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#FFF4EC] text-[#E85D04] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <h2 className="text-sm sm:text-[15px] font-black text-[#18181B]">
                    Choose Payment Method
                  </h2>
                  <p className="text-[11px] text-[#71717A] mt-0.5">
                    {paymentCaps.requireOnlinePayment
                      ? `Prepaid online payment required for ${orderTypeId === 3 ? 'Home Delivery' : 'Self Pickup'} orders`
                      : paymentCaps.allowOnlinePayment && paymentCaps.hasRazorpay
                      ? 'Pay online securely via Razorpay or pay at the restaurant counter'
                      : 'Pay online securely or settle at the restaurant counter'}
                  </p>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  paymentCaps.allowOnlinePayment && paymentCaps.allowPayAtCounterOrCod
                    ? 'sm:grid-cols-2'
                    : ''
                } gap-3`}
              >
                {paymentCaps.onlinePaymentUnavailableReason && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>{paymentCaps.onlinePaymentUnavailableReason}</span>
                  </div>
                )}
                {paymentCaps.allowOnlinePayment && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('ONLINE')}
                    className={`p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                      paymentMethod === 'ONLINE'
                        ? 'border-[#E85D04] bg-[#FFF9F6] ring-1 ring-[#E85D04]/25 shadow-[0_8px_18px_-10px_rgba(232,93,4,0.24)]'
                        : 'border-[#EAE4DC] bg-white hover:border-[#D6CEC2]'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        paymentMethod === 'ONLINE'
                          ? 'bg-[#E85D04] text-white shadow-xs'
                          : 'bg-[#FAF7F2] border border-[#EAE4DC] text-[#52525B]'
                      }`}
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#18181B]">
                        {paymentCaps.hasRazorpay
                          ? 'Pay Online via Razorpay'
                          : 'Pay Online (UPI / Cards / Wallets)'}
                      </div>
                      <div className="text-[11px] font-medium text-[#2F4B37] mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-[#3E5845] shrink-0" />
                        <span className="truncate">
                          {paymentCaps.isRazorpayOAuthConnected
                            ? `UPI / Cards / Wallets · Direct to ${storeName || 'restaurant'}`
                            : paymentCaps.hasRazorpay
                            ? 'UPI / Cards / NetBanking / Wallets'
                            : 'Instant verification · Zero surcharge'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        paymentMethod === 'ONLINE'
                          ? 'border-[#E85D04] bg-[#E85D04] text-white'
                          : 'border-[#D4CFC7] bg-white'
                      }`}
                    >
                      {paymentMethod === 'ONLINE' && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                )}

                {paymentCaps.allowPayAtCounterOrCod && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COUNTER')}
                    className={`p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                      paymentMethod === 'COUNTER'
                        ? 'border-[#E85D04] bg-[#FFF9F6] ring-1 ring-[#E85D04]/25 shadow-[0_8px_18px_-10px_rgba(232,93,4,0.24)]'
                        : 'border-[#EAE4DC] bg-white hover:border-[#D6CEC2]'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        paymentMethod === 'COUNTER'
                          ? 'bg-[#E85D04] text-white shadow-xs'
                          : 'bg-[#FAF7F2] border border-[#EAE4DC] text-[#3E5845]'
                      }`}
                    >
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#18181B]">
                        {orderTypeId === 3 ? 'Cash / UPI on Delivery' : 'Pay at Counter'}
                      </div>
                      <div className="text-[11px] text-[#71717A] mt-0.5">
                        {orderTypeId === 3
                          ? 'Pay restaurant partner at your door'
                          : 'Pay via Cash or UPI at the counter'}
                      </div>
                    </div>
                    <span
                      className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        paymentMethod === 'COUNTER'
                          ? 'border-[#E85D04] bg-[#E85D04] text-white'
                          : 'border-[#D4CFC7] bg-white'
                      }`}
                    >
                      {paymentMethod === 'COUNTER' && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT STICKY BILL SUMMARY */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white border border-[#EAE4DC] overflow-hidden shadow-[0_14px_36px_-18px_rgba(24,24,27,0.14)]">
              <div className="px-5 sm:px-6 py-4 bg-[#FDF5F1] border-b border-[#F2E6E0] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">Bill Summary</h2>
                  {storeName && (
                    <p className="text-[11px] font-medium text-[#71717A] truncate mt-0.5">
                      {storeName}
                    </p>
                  )}
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#F0DDD4] text-[11px] font-extrabold text-[#E85D04] tabular-nums">
                  {pricing.itemCount} {pricing.itemCount === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 text-xs divide-y divide-[#F2EEE8]">
                  {cartItems.map((ci, idx) => {
                    const qty = Number(ci.quantity || 1);
                    const lineTotal = getItemEffectiveUnitPrice(ci) * qty;
                    return (
                      <div key={`${getCartLineKey(ci)}_${idx}`} className="pt-2 first:pt-0 flex justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#18181B] truncate">
                            {qty}× {ci.itemName || ci.name}
                          </div>
                          {ci.variantName && (
                            <div className="text-[10.5px] text-[#71717A]">{ci.variantName}</div>
                          )}
                        </div>
                        <span className="font-bold text-[#18181B] tabular-nums shrink-0">
                          ₹{lineTotal.toFixed(0)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Direct Menu Price Assurance (Mint Verification Pill) */}
                <div className="rounded-xl bg-[#EFF7F2] border border-[#DCECE2] px-3 py-2 text-[11px] font-bold text-[#2F4B37] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845] shrink-0" />
                    <span>Direct restaurant menu pricing</span>
                  </span>
                  <span className="font-black shrink-0">0% markup</span>
                </div>

                {/* Full Transparent Bifurcation Before Payment */}
                <div className="space-y-2 text-xs pt-2 border-t border-[#F2EEE8]">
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

                  {orderTypeId === 3 && (() => {
                    const apiDistanceKm = Number(
                      serviceability?.estimatedRoadDistanceKm ??
                        serviceability?.distanceKm ??
                        serviceability?.straightDistanceKm ??
                        0
                    );
                    const kmSuffix = apiDistanceKm > 0 ? ` (${apiDistanceKm.toFixed(1)} km)` : '';
                    return (
                      <>
                        <div className="flex justify-between text-[#52525B]">
                          <span>Delivery Charge{kmSuffix}</span>
                          <span
                            className={`font-bold tabular-nums ${
                              pricing.deliveryFee === 0 && serviceability?.isServiceable !== false
                                ? 'text-[#2F4B37]'
                                : 'text-[#18181B]'
                            }`}
                          >
                            {checkingServiceability
                              ? 'Calculating...'
                              : !serviceability
                              ? 'Select pin'
                              : serviceability.isServiceable === false
                              ? 'Unavailable'
                              : pricing.deliveryFee === 0
                              ? 'FREE'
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
                    );
                  })()}

                  <div className="flex justify-between text-[#71717A] pt-1 border-t border-dashed border-[#EFEAE1]">
                    <span>Round Off (+/-)</span>
                    <span className="font-semibold tabular-nums">
                      {formatRoundOff(pricing.roundOff)}
                    </span>
                  </div>

                  <p className="text-[10.5px] text-[#71717A]">
                    Invoice &amp; bill issued directly by {storeName || 'the restaurant'}.
                  </p>

                  <div className="flex justify-between items-baseline text-base font-black text-[#18181B] pt-3.5 border-t border-dashed border-[#E4DDD3]">
                    <span>To Pay</span>
                    <span className="tabular-nums text-xl">₹{pricing.grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                {formError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* DPDP Act 2023 & Consumer Fulfillment Notice */}
                <div className="rounded-2xl border border-[#EAE4DC] bg-[#FAF7F2] px-3.5 py-3 text-[11px] text-[#52525B] leading-relaxed space-y-1">
                  {catalog?.fssaiNumber && (
                    <div className="font-bold text-[#18181B] font-mono text-[10.5px]">
                      Seller: {catalog.restaurantName} · FSSAI: {catalog.fssaiNumber}
                      {catalog.gstNumber ? ` · GSTIN: ${catalog.gstNumber}` : ''}
                    </div>
                  )}
                  <p>
                    {orderTypeId === 3
                      ? `Delivery is managed directly by ${catalog?.restaurantName || 'the restaurant'} (own rider or external parcel courier). By placing this order, you consent under the DPDP Act to share your name, delivery address, and phone strictly for delivery coordination & OTP handover.`
                      : orderTypeId === 2
                      ? `Self Pickup orders are prepared fresh by ${catalog?.restaurantName || 'the restaurant'}. Please collect promptly once Ready with your 4-digit Handover PIN; uncollected perishable food is non-refundable.`
                      : `By placing this order, you consent to sharing your name and contact details with ${catalog?.restaurantName || 'the restaurant'} strictly for order fulfillment and digital billing.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-bold text-[#18181B]">
                    <Link to="/terms" className="hover:text-[#E85D04] underline">Terms</Link>
                    <Link to="/privacy" className="hover:text-[#E85D04] underline">Privacy</Link>
                    <Link to="/refund-policy" className="hover:text-[#E85D04] underline">Refund Policy</Link>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isStoreOpen || submitting || Boolean(paymentCaps.onlinePaymentUnavailableReason && !paymentCaps.allowPayAtCounterOrCod)}
                  onClick={() => void handlePlaceOrder()}
                  className="hidden lg:inline-flex w-full h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-sm font-extrabold items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Processing Order...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {!isStoreOpen
                          ? storeStatusLabel
                          : !savedCustomer
                          ? 'Sign In to Order'
                          : `${paymentMethod === 'ONLINE' ? 'Pay & Place Order' : 'Place Order'} · ₹${pricing.grandTotal.toFixed(
                              0
                            )}`}
                      </span>
                      <ArrowRight className="w-4 h-4 text-white" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* Floating Bottom Checkout Card (Mobile & Tablet, sits cleanly above MobileBottomDock) */}
        <div className="lg:hidden fixed bottom-[82px] md:bottom-4 inset-x-0 z-30 px-3 sm:px-6 pointer-events-none">
          <div className="max-w-xl mx-auto pointer-events-auto space-y-1.5">
            {formError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-[11px] font-bold text-red-700 flex items-center gap-1.5 shadow-sm">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{formError}</span>
              </div>
            )}
            <div className="rounded-3xl bg-white/98 backdrop-blur-md border border-[#EAE4DC] px-4 py-3 shadow-[0_12px_32px_-8px_rgba(24,24,27,0.16)] flex items-center justify-between gap-3">
              <div className="min-w-0 pr-3 border-r border-[#EFEAE1]">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#71717A]">
                  To Pay
                </div>
                <div className="text-lg font-black text-[#18181B] tabular-nums leading-tight">
                  ₹{pricing.grandTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                disabled={!isStoreOpen || submitting || Boolean(paymentCaps.onlinePaymentUnavailableReason && !paymentCaps.allowPayAtCounterOrCod)}
                onClick={() => void handlePlaceOrder()}
                className="flex-1 max-w-[235px] h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {!isStoreOpen
                        ? storeStatusLabel
                        : !savedCustomer
                        ? 'Sign In to Order'
                        : paymentMethod === 'ONLINE'
                        ? 'Pay & Place Order'
                        : 'Place Order'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-white" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
