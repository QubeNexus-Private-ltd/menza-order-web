import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  ChevronDown,
  CreditCard,
  Loader2,
  MessageSquareText,
  ShoppingBag,
  Store,
  User,
  Utensils,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import OrderStepBar from '../components/OrderStepBar';
import { useDeliveryState, formatDeliveryAddressLine } from '../hooks/useDeliveryState';
import { useOrderPayment } from '../hooks/useOrderPayment';
import { ENV } from '../config/env';
import {
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';
import { resolveStorePaymentCapabilities } from '@shared/paymentUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';
const ORDER_REMARKS_KEY = 'menza_order_remarks';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    catalog,
    storeOperatingStatus,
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
    if (routeOrderTypeId) return routeOrderTypeId;
    if (preferredOrderMode === 'delivery') return 3;
    if (preferredOrderMode === 'dinein') return 4;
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
  const [showTaxDetails, setShowTaxDetails] = useState(false);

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
      setOrderTypeId(routeOrderTypeId);
    } else if (preferredOrderMode === 'delivery') {
      setOrderTypeId(3);
    } else if (preferredOrderMode === 'dinein') {
      setOrderTypeId(4);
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
        isTableOrder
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

  const handlePlaceOrder = async () => {
    setFormError(null);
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
      orderTypeId === 1 ? 'Dine-In' : orderTypeId === 3 ? 'Delivery' : orderTypeId === 4 ? 'Counter' : 'Takeaway';

    const orderPayload = {
      restaurantId: restId,
      encryptedRestaurantId: encRestId,
      tableId: isTableOrder ? activeTableId : null,
      tableNumber: isTableOrder ? String(activeTable?.tableNumber || activeTableId) : null,
      orderTypeId,
      deliveryType: deliveryTypeLabel,
      isHomeDelivery: orderTypeId === 3,
      collectorType: pricing.collectorType,
      gstNumber: catalog?.gstNumber || undefined,
      cgstPercentage: pricing.cgstPercentage,
      sgstPercentage: pricing.sgstPercentage,
      foodCgstPercentage: pricing.cgstPercentage,
      foodSgstPercentage: pricing.sgstPercentage,
      isEcoSection95: pricing.isEcoSection95,
      ecoGstNumber: catalog?.platformGstin || ENV.PLATFORM_GSTIN || undefined,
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

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-[#D33401] mx-auto" />
        <h1 className="text-xl font-black text-[#18181B]">Nothing in Cart to Checkout</h1>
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-44 md:pb-24 lg:pb-12 space-y-5">
      {/* Top Checkout Navigation Header + Unified Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={isTableOrder ? '/cart' : '/delivery'}
            className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#D33401] hover:text-[#D33401] transition-colors shadow-2xs shrink-0"
            aria-label={isTableOrder ? 'Back to cart' : 'Back to delivery'}
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-[#18181B] tracking-tight truncate">
              Review &amp; Payment
            </h1>
            <p className="text-xs text-[#747878] truncate">
              {catalog?.restaurantName || 'Restaurant Outlet'} · {pricing.itemCount}{' '}
              {pricing.itemCount === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <div className="self-start sm:self-auto">
          <OrderStepBar currentStep="checkout" isTableOrder={isTableOrder} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Clean Order Summary + Payment */}
      <div className="lg:col-span-8 space-y-5">
        {/* Clean Single Fulfillment & Recipient Summary Card */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 shadow-2xs space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-[#FFF1EC] border border-[#FFDCD0] text-[#D33401] flex items-center justify-center shrink-0 mt-0.5">
                {orderTypeId === 3 ? (
                  <Bike className="w-4.5 h-4.5" />
                ) : orderTypeId === 2 ? (
                  <ShoppingBag className="w-4.5 h-4.5" />
                ) : orderTypeId === 4 ? (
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
                      ? `Delivering to ${activeAddress?.label || 'Address'}`
                      : orderTypeId === 2
                      ? 'Self Pickup'
                      : 'Dine-In / Counter'}
                  </span>

                  {orderTypeId !== 3 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#E7F0EA] text-[#2F4B37] text-[10.5px] font-bold">
                      {orderTypeId === 2 ? 'No Delivery Fee' : 'Free · No extra fee'}
                    </span>
                  )}

                  {orderTypeId === 3 && activeAddress && checkingServiceability && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#747878]">
                      <Loader2 className="w-3 h-3 animate-spin text-[#D33401]" />
                      Checking distance...
                    </span>
                  )}

                  {orderTypeId === 3 &&
                    activeAddress &&
                    !checkingServiceability &&
                    serviceability?.isServiceable !== false &&
                    serviceability && (
                      <span className="px-2 py-0.5 rounded-full bg-[#E7F0EA] text-[#2F4B37] text-[10.5px] font-bold tabular-nums">
                        {(() => {
                          const km = Number(
                            serviceability.estimatedRoadDistanceKm ??
                              serviceability.distanceKm ??
                              serviceability.straightDistanceKm ??
                              0
                          );
                          const fee = Number(serviceability.deliveryFee);
                          return `${km > 0 ? `${km.toFixed(1)} km · ` : ''}${
                            Number.isFinite(fee)
                              ? fee === 0
                                ? 'FREE Delivery'
                                : `₹${fee.toFixed(0)} fee`
                              : 'Serviceable'
                          }`;
                        })()}
                      </span>
                    )}
                </div>

                {orderTypeId === 3 ? (
                  activeAddress ? (
                    <p className="text-xs text-[#52525B] leading-relaxed">
                      {resolveActiveDeliveryAddressText()}
                    </p>
                  ) : loadingAddresses ? (
                    <p className="text-xs text-[#747878]">Loading saved address...</p>
                  ) : (
                    <p className="text-xs text-red-600 font-bold">
                      No delivery address selected yet.
                    </p>
                  )
                ) : (
                  <p className="text-xs text-[#52525B] leading-snug">
                    {catalog?.restaurantName || 'Restaurant Outlet'}
                    {catalog?.address ? ` · ${catalog.address}` : ''}
                    {catalog?.city ? `, ${catalog.city}` : ''}
                  </p>
                )}

                {/* Subtle Inline Recipient & Note Meta (no heavy divider strip) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[#747878]">
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span className="font-semibold text-[#3F3F46]">{resolvedCustomerName}</span>
                    {resolvedCustomerPhone && <span>· +91 {resolvedCustomerPhone}</span>}
                  </span>
                  {savedOrderRemarks && (
                    <span className="inline-flex items-center gap-1 text-[#52525B] truncate max-w-xs sm:max-w-md">
                      <MessageSquareText className="w-3 h-3 text-[#D33401] shrink-0" />
                      <span className="truncate">“{savedOrderRemarks}”</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!isTableOrder && (
              <Link
                to="/delivery"
                className="px-3.5 py-2 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] hover:border-[#D33401] hover:text-[#D33401] text-xs font-extrabold text-[#18181B] transition-colors shrink-0 no-underline"
              >
                {orderTypeId === 3 && !activeAddress ? 'Select →' : 'Change'}
              </Link>
            )}
          </div>

          {orderTypeId === 3 && activeAddress && serviceability?.isServiceable === false && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {serviceability.reason || 'Selected address is outside restaurant delivery radius.'}
                </span>
              </div>
              <Link to="/delivery" className="underline font-extrabold">
                Pick closer address →
              </Link>
            </div>
          )}
        </section>

        {/* Payment Method Card (adaptive 1 or 2 column layout — no empty column!) */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-4 shadow-2xs">
          <div>
            <h2 className="text-sm sm:text-base font-black text-[#18181B]">Payment Method</h2>
            <p className="text-xs text-[#747878] mt-0.5">
              {paymentCaps.requireOnlinePayment
                ? `Prepaid online payment required for ${orderTypeId === 3 ? 'Home Delivery' : 'Self Pickup'} orders`
                : 'Settle via Cash or UPI directly at the restaurant counter'}
            </p>
          </div>

          <div
            className={`grid grid-cols-1 ${
              paymentCaps.allowOnlinePayment && paymentCaps.allowPayAtCounterOrCod
                ? 'sm:grid-cols-2'
                : ''
            } gap-3`}
          >
            {paymentCaps.allowOnlinePayment && (
              <button
                type="button"
                onClick={() => setPaymentMethod('ONLINE')}
                className={`p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                  paymentMethod === 'ONLINE'
                    ? 'border-[#D33401] bg-[#FFF7F4] ring-1 ring-[#D33401]/20'
                    : 'border-[#EAE5DC] bg-[#FAF7F2]/70 hover:bg-white'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    paymentMethod === 'ONLINE'
                      ? 'bg-[#D33401] text-white'
                      : 'bg-white border border-[#EAE5DC] text-[#52525B]'
                  }`}
                >
                  <CreditCard className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#18181B]">
                    Pay Online (UPI / Cards / Wallets)
                  </div>
                  <div className="text-[11px] text-[#747878] mt-0.5">
                    Instant confirmation · Zero extra surcharge
                  </div>
                </div>
                <span
                  className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 ${
                    paymentMethod === 'ONLINE'
                      ? 'border-[#D33401] bg-[#D33401] text-white'
                      : 'border-[#D4CFC7] bg-white'
                  }`}
                >
                  {paymentMethod === 'ONLINE' && <Check className="w-3 h-3" />}
                </span>
              </button>
            )}

            {paymentCaps.allowPayAtCounterOrCod && (
              <button
                type="button"
                onClick={() => setPaymentMethod('COUNTER')}
                className={`p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                  paymentMethod === 'COUNTER'
                    ? 'border-[#D33401] bg-[#FFF7F4] ring-1 ring-[#D33401]/20'
                    : 'border-[#EAE5DC] bg-[#FAF7F2]/70 hover:bg-white'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    paymentMethod === 'COUNTER'
                      ? 'bg-[#D33401] text-white'
                      : 'bg-white border border-[#EAE5DC] text-[#3E5845]'
                  }`}
                >
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#18181B]">
                    {orderTypeId === 3 ? 'Cash / UPI on Delivery' : 'Pay at Counter'}
                  </div>
                  <div className="text-[11px] text-[#747878] mt-0.5">
                    {orderTypeId === 3
                      ? 'Pay delivery partner at your door'
                      : 'Pay via Cash or UPI at the counter'}
                  </div>
                </div>
                <span
                  className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 ${
                    paymentMethod === 'COUNTER'
                      ? 'border-[#D33401] bg-[#D33401] text-white'
                      : 'border-[#D4CFC7] bg-white'
                  }`}
                >
                  {paymentMethod === 'COUNTER' && <Check className="w-3 h-3" />}
                </span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT STICKY BILL SUMMARY */}
      <aside className="lg:col-span-4 lg:sticky lg:top-24">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#18181B]">Bill Summary</h2>
            <span className="text-[11px] font-bold text-[#747878]">
              {pricing.itemCount} {pricing.itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>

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
                      <div className="text-[10.5px] text-[#747878]">{ci.variantName}</div>
                    )}
                  </div>
                  <span className="font-bold text-[#18181B] tabular-nums shrink-0">
                    ₹{lineTotal.toFixed(0)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Direct Menu Price Assurance */}
          <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3 py-2 text-[11px] font-bold text-[#52525B] flex items-center justify-between gap-2">
            <span>Direct restaurant menu pricing</span>
            <span className="text-[#3E5845]">0% markup</span>
          </div>

          {/* Scannable Totals + Collapsible Taxes & Charges */}
          <div className="space-y-2 text-xs pt-3 border-t border-[#F2EEE8]">
            <div className="flex justify-between text-[#52525B]">
              <span>Items Subtotal</span>
              <span className="font-bold text-[#18181B] tabular-nums">
                ₹{pricing.subTotal.toFixed(2)}
              </span>
            </div>

            {orderTypeId === 3 && (() => {
              const apiDistanceKm = Number(
                serviceability?.estimatedRoadDistanceKm ??
                  serviceability?.distanceKm ??
                  serviceability?.straightDistanceKm ??
                  0
              );
              const kmSuffix = apiDistanceKm > 0 ? ` (${apiDistanceKm.toFixed(1)} km)` : '';
              return (
                <div className="flex justify-between text-[#52525B]">
                  <span>Delivery Fee{kmSuffix}</span>
                  <span className="font-bold text-[#18181B] tabular-nums">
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
              );
            })()}

            {(() => {
              const combinedTaxesAndFees =
                pricing.taxAmount +
                (orderTypeId === 3 ? pricing.deliveryGstAmount : 0) +
                pricing.platformFee +
                pricing.platformFeeGstAmount;

              if (combinedTaxesAndFees <= 0) return null;

              return (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowTaxDetails((v) => !v)}
                    className="w-full flex items-center justify-between text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4">
                      <span>Taxes &amp; Charges</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showTaxDetails ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                    <span className="font-bold text-[#18181B] tabular-nums">
                      ₹{combinedTaxesAndFees.toFixed(2)}
                    </span>
                  </button>

                  {showTaxDetails && (
                    <div className="rounded-xl bg-[#FAF7F2] border border-[#F2EEE8] p-2.5 space-y-1 text-[11px] text-[#52525B]">
                      {pricing.taxAmount > 0 && (
                        <div className="flex justify-between">
                          <span>
                            Food GST ({(pricing.cgstPercentage + pricing.sgstPercentage).toFixed(0)}% CGST+SGST
                            {pricing.isEcoSection95 && !pricing.hasRegisteredRestaurantGst ? ' · u/s 9(5)' : ''})
                          </span>
                          <span className="font-semibold text-[#18181B] tabular-nums">
                            ₹{pricing.taxAmount.toFixed(2)}
                          </span>
                        </div>
                      )}
                      {orderTypeId === 3 && pricing.deliveryGstAmount > 0 && (
                        <div className="flex justify-between">
                          <span>
                            Delivery GST ({pricing.deliveryGstPercentage}% ·{' '}
                            {pricing.isInterState ? 'IGST' : 'CGST+SGST'})
                          </span>
                          <span className="font-semibold text-[#18181B] tabular-nums">
                            ₹{pricing.deliveryGstAmount.toFixed(2)}
                          </span>
                        </div>
                      )}
                      {pricing.platformFee > 0 && (
                        <div className="flex justify-between">
                          <span>Platform Convenience Fee</span>
                          <span className="font-semibold text-[#18181B] tabular-nums">
                            ₹{pricing.platformFee.toFixed(2)}
                          </span>
                        </div>
                      )}
                      {pricing.platformFeeGstAmount > 0 && (
                        <div className="flex justify-between">
                          <span>
                            Platform GST ({pricing.platformFeeGstPercentage}% ·{' '}
                            {pricing.isInterState ? 'IGST' : 'CGST+SGST'})
                          </span>
                          <span className="font-semibold text-[#18181B] tabular-nums">
                            ₹{pricing.platformFeeGstAmount.toFixed(2)}
                          </span>
                        </div>
                      )}
                      {(orderTypeId === 3 || pricing.platformFee > 0) && (
                        <p className="text-[10px] text-[#747878] pt-1 border-t border-[#EAE5DC]">
                          {orderTypeId === 3
                            ? 'Delivery & platform charges'
                            : 'Platform convenience charges'}{' '}
                          billed by {catalog?.platformLegalName || ENV.PLATFORM_LEGAL_NAME}.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex justify-between items-baseline text-base font-black text-[#18181B] pt-3 border-t border-[#F2EEE8]">
              <span>To Pay</span>
              <span className="tabular-nums">₹{pricing.grandTotal.toFixed(2)}</span>
            </div>
          </div>

          {formError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handlePlaceOrder()}
            className="hidden lg:inline-flex w-full h-12 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Processing Order...</span>
              </>
            ) : (
              <>
                <span>
                  {!savedCustomer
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
      </aside>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar (sits cleanly above MobileBottomDock) */}
      <div className="lg:hidden fixed bottom-[76px] md:bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EAE5DC] px-4 py-2.5 shadow-lg space-y-2">
        {formError && (
          <div className="max-w-xl mx-auto rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] font-bold text-red-700 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{formError}</span>
          </div>
        )}
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#747878]">
              To Pay
            </div>
            <div className="text-base font-black text-[#18181B] tabular-nums">
              ₹{pricing.grandTotal.toFixed(2)}
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handlePlaceOrder()}
            className="flex-1 max-w-[240px] h-11 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>
                  {!savedCustomer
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
  );
}
