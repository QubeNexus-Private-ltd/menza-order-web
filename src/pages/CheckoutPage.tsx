import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  User,
  Utensils,
} from 'lucide-react';
import * as api from '../services/api';
import DeliveryLocationMap from '../components/DeliveryLocationMap';
import { useMarketplace } from '../context/MarketplaceContext';
import { openRazorpayCheckout } from '../services/razorpayPayment';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';
import { resolveStorePaymentCapabilities } from '@shared/paymentUtils';
import { parseNominatimReverseResponse } from '@shared/locationUtils';

const GUEST_PROFILE_KEY = 'menza_guest_profile';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const {
    catalog,
    storeOperatingStatus,
    activeTable,
    activeTableId,
    cartItems,
    savedCustomer,
    customerLocation,
    preferredOrderMode,
    clearCart,
    setActiveOrderState,
    showToast,
  } = useMarketplace();

  const isTableOrder = Boolean(activeTableId);
  const allowDelivery = Boolean(catalog?.isDeliveryEnabled);

  const [orderTypeId, setOrderTypeId] = useState<number>(() => {
    if (isTableOrder) return 1;
    if (preferredOrderMode === 'delivery' && allowDelivery) return 3;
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
  const [remarks, setRemarks] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);

  // Delivery Address & Serviceability State
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [houseFlat, setHouseFlat] = useState('');
  const [landmark, setLandmark] = useState('');
  const [deliveryCity, setDeliveryCity] = useState(customerLocation?.city || catalog?.city || '');
  const [deliveryPincode, setDeliveryPincode] = useState('');
  const [addressLabel, setAddressLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [deliveryLat, setDeliveryLat] = useState<number>(
    customerLocation?.lat ?? Number(catalog?.latitude || 12.9716)
  );
  const [deliveryLng, setDeliveryLng] = useState<number>(
    customerLocation?.lng ?? Number(catalog?.longitude || 77.5946)
  );
  const [formattedPinAddress, setFormattedPinAddress] = useState(customerLocation?.label || '');
  const [serviceability, setServiceability] = useState<any>(null);
  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);

  // Payment Gateway Config & Selected Method
  const [gatewayConfig, setGatewayConfig] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'COUNTER'>('ONLINE');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isTableOrder) setOrderTypeId(1);
  }, [isTableOrder]);

  useEffect(() => {
    void api.getPaymentGatewayConfig().then(setGatewayConfig).catch(() => {});
  }, []);

  // Sync saved addresses when phone changes or checkout mounts
  useEffect(() => {
    if (orderTypeId !== 3) return;
    const cleanPhone = api.sanitizeIndianMobile(customerPhone);
    api
      .getCustomerDeliveryAddresses(cleanPhone)
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setSavedAddresses(list);
          const def = list.find((a: any) => a.isDefault) || list[0];
          if (def && selectedAddressId === 'new' && !houseFlat) {
            setSelectedAddressId(def.id);
            if (def.latitude && def.longitude) {
              setDeliveryLat(Number(def.latitude));
              setDeliveryLng(Number(def.longitude));
            }
            if (def.city) setDeliveryCity(def.city);
            if (def.pincode) setDeliveryPincode(def.pincode);
          }
        } else {
          setSavedAddresses([]);
        }
      })
      .catch(() => {});
  }, [orderTypeId, customerPhone]);

  // Reverse geocode coordinates into City/Pincode when pin moves
  const handleMapPinMoved = async (nextLat: number, nextLng: number) => {
    setDeliveryLat(nextLat);
    setDeliveryLng(nextLng);
    setSelectedAddressId('new');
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
          setFormattedPinAddress(parsed.displayName || parsed.address);
          if (!deliveryCity.trim() && parsed.city) setDeliveryCity(parsed.city);
          if (!deliveryPincode.trim() && parsed.pincode) setDeliveryPincode(parsed.pincode);
        }
      }
    } catch {}
  };

  // Serviceability check whenever delivery coordinates or subtotal change
  const pricing = useMemo(
    () =>
      calculateCartPricingSummary(
        cartItems,
        catalog,
        orderTypeId,
        isTableOrder,
        discountAmount,
        serviceability?.deliveryFee
      ),
    [cartItems, catalog, orderTypeId, isTableOrder, discountAmount, serviceability?.deliveryFee]
  );

  useEffect(() => {
    if (orderTypeId !== 3 || !catalog?.restaurantId || !Number.isFinite(deliveryLat)) {
      setServiceability(null);
      return;
    }
    let active = true;
    setCheckingServiceability(true);
    api
      .checkDeliveryServiceability({
        encryptedRestaurantId: catalog.encryptedRestaurantId || '',
        restaurantId: catalog.restaurantId,
        customerLat: deliveryLat,
        customerLng: deliveryLng,
        orderSubTotal: pricing.subTotal,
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
  }, [orderTypeId, catalog?.restaurantId, deliveryLat, deliveryLng, pricing.subTotal]);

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

  const handleDetectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFormError('GPS unavailable in browser. Use the map search box to pin your location.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        void handleMapPinMoved(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
      },
      () => {
        setLocatingGps(false);
        setFormError('Location access blocked. Please search your street or pincode inside the map.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveNewAddress = async () => {
    if (!houseFlat.trim()) {
      setFormError('Please enter House / Flat / Floor number before saving this address.');
      return;
    }
    const cleanPhone = api.sanitizeIndianMobile(customerPhone);
    try {
      const saved = await api.saveCustomerDeliveryAddress({
        label: addressLabel,
        houseFlatFloor: houseFlat.trim(),
        landmark: landmark.trim(),
        formattedAddress: formattedPinAddress || `${deliveryCity} ${deliveryPincode}`.trim(),
        city: deliveryCity.trim(),
        pincode: deliveryPincode.trim(),
        latitude: deliveryLat,
        longitude: deliveryLng,
        mobileNumber: cleanPhone || undefined,
        isDefault: savedAddresses.length === 0,
      });
      if (saved?.id) {
        setSavedAddresses((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
        setSelectedAddressId(saved.id);
        showToast('Delivery address saved!', 'success');
      }
    } catch {
      showToast('Could not save address to server, using for this order.', 'warning');
    }
  };

  const handleConfirmDeleteAddress = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    try {
      await api.deleteCustomerDeliveryAddress(id, api.sanitizeIndianMobile(customerPhone));
      setSavedAddresses((prev) => prev.filter((a) => a.id !== id));
      if (selectedAddressId === id) setSelectedAddressId('new');
      showToast('Saved address removed.', 'info');
    } catch {
      showToast('Failed to delete saved address.', 'error');
    }
  };

  const resolveActiveDeliveryAddressText = (): string => {
    if (orderTypeId !== 3) return '';
    if (selectedAddressId !== 'new') {
      const addr = savedAddresses.find((a) => Number(a.id) === Number(selectedAddressId));
      if (addr) {
        return [addr.houseFlatFloor, addr.landmark, addr.formattedAddress, addr.city, addr.pincode]
          .filter(Boolean)
          .join(', ');
      }
    }
    return [houseFlat.trim(), landmark.trim(), formattedPinAddress, deliveryCity.trim(), deliveryPincode.trim()]
      .filter(Boolean)
      .join(', ');
  };

  const handlePlaceOrder = async () => {
    setFormError(null);
    if (cartItems.length === 0) {
      setFormError('Your cart is empty.');
      return;
    }
    const cleanName = customerName.trim();
    const cleanPhone = api.sanitizeIndianMobile(customerPhone);
    if (!cleanName) {
      setFormError('Please enter customer name.');
      return;
    }
    if (!api.isValidIndianMobile(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    // Persist guest contact details cleanly for faster repeat checkouts
    try {
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify({ name: cleanName, mobileNumber: cleanPhone }));
    } catch {}

    let deliveryAddressText = '';
    if (orderTypeId === 3) {
      if (selectedAddressId === 'new' && !houseFlat.trim()) {
        setFormError('Please enter House / Flat / Floor number or select a saved address.');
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
            'Selected pin is outside this restaurant delivery radius. Try Self Pickup or move the pin.'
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
      deliveryAddress: orderTypeId === 3 ? deliveryAddressText : undefined,
      deliveryCity: orderTypeId === 3 ? deliveryCity.trim() || undefined : undefined,
      deliveryPincode: orderTypeId === 3 ? deliveryPincode.trim() || undefined : undefined,
      customerLatitude: orderTypeId === 3 ? deliveryLat : undefined,
      customerLongitude: orderTypeId === 3 ? deliveryLng : undefined,
      deliveryFee: pricing.deliveryFee,
      platformFee: pricing.platformFee,
      customerName: cleanName,
      customerPhone: cleanPhone,
      mobileNumber: cleanPhone,
      remarks: remarks.trim() || undefined,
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

    setSubmitting(true);
    try {
      // Branch 1: Counter / COD Checkout
      if (paymentMethod === 'COUNTER') {
        const res = await api.placeOrder({
          ...orderPayload,
          paymentMode: orderTypeId === 3 ? 'CASH_ON_DELIVERY' : 'COUNTER_CASH',
          paymentStatus: 'Pending',
          orderStatus: 'Confirmed',
        });
        const placed = res?.data || res;
        const placedId = placed?.id || placed?.orderId;
        setActiveOrderState(placed);
        await clearCart();
        showToast(`Order #${placedId || ''} placed successfully!`, 'success');
        navigate(placedId ? `/track/${placedId}` : '/orders', { replace: true });
        return;
      }

      // Branch 2: Online Payment (Razorpay preferred if configured, else Cashfree JS SDK)
      if (paymentCaps.hasRazorpay) {
        const rzpInit = await api.initiateRazorpayCheckout({
          restaurantId: restId,
          amount: pricing.grandTotal,
          customerName: cleanName,
          customerPhone: cleanPhone,
          tableNumber: isTableOrder ? String(activeTableId) : '',
          orderNotes: remarks.trim(),
        });
        const rzpOrderId = rzpInit?.orderId || rzpInit?.data?.orderId || rzpInit?.razorpayOrderId;
        const rzpKey = rzpInit?.key || rzpInit?.keyId || catalog?.razorpayKeyId;
        if (!rzpOrderId || !rzpKey) {
          throw new Error('Online payment gateway is currently unavailable. Please pay at counter.');
        }

        // Save pending Razorpay payload for post-debit crash recovery
        try {
          localStorage.setItem(
            `pending_rzp_order_${rzpOrderId}`,
            JSON.stringify({ razorpayOrderId: rzpOrderId, orderPayload })
          );
        } catch {}

        const rzpRes = await openRazorpayCheckout({
          key: rzpKey,
          amountPaise: Math.round(pricing.grandTotal * 100),
          name: catalog?.restaurantName || 'MenzaOrder',
          description: `Order at ${catalog?.restaurantName || 'Restaurant'}`,
          orderId: rzpOrderId,
          prefill: { name: cleanName, contact: cleanPhone },
          themeColor: '#D33401',
        });

        await api.verifyRazorpayPayment({
          orderId: rzpRes.razorpay_order_id,
          restaurantId: restId,
          razorpayPaymentId: rzpRes.razorpay_payment_id,
          razorpaySignature: rzpRes.razorpay_signature,
        });

        const placed = await api.placeOrder({
          ...orderPayload,
          paymentMode: 'RAZORPAY',
          paymentStatus: 'Paid',
          orderStatus: 'Confirmed',
          paymentOrderId: rzpRes.razorpay_order_id,
          razorpayOrderId: rzpRes.razorpay_order_id,
          razorpayPaymentId: rzpRes.razorpay_payment_id,
        });
        try {
          localStorage.removeItem(`pending_rzp_order_${rzpOrderId}`);
        } catch {}

        const finalOrder = placed?.data || placed;
        const placedId = finalOrder?.id || finalOrder?.orderId;
        setActiveOrderState(finalOrder);
        await clearCart();
        showToast(`Payment verified! Order #${placedId || ''} sent to kitchen.`, 'success');
        navigate(placedId ? `/track/${placedId}` : '/orders', { replace: true });
        return;
      }

      // Cashfree Web SDK v3 redirect checkout
      const cfInit = await api.initiateCashfreeCheckout({
        restaurantId: restId,
        amount: pricing.grandTotal,
        customerName: cleanName,
        customerPhone: cleanPhone,
        returnUrl: `${window.location.origin}/?cf_order_id={order_id}`,
      });
      const sessionId = cfInit?.paymentSessionId || cfInit?.payment_session_id || cfInit?.data?.payment_session_id;
      const cfOrderId = cfInit?.orderId || cfInit?.cfOrderId || cfInit?.data?.order_id;
      if (!sessionId || !cfOrderId) {
        throw new Error('Unable to initiate Cashfree checkout session.');
      }

      try {
        const serialized = JSON.stringify({ ...orderPayload, cashfreeOrderId: cfOrderId });
        sessionStorage.setItem(`pending_cf_order_${cfOrderId}`, serialized);
        localStorage.setItem(`pending_cf_order_${cfOrderId}`, serialized);
        localStorage.setItem('pending_cf_order_latest', serialized);
      } catch {}

      if (typeof (window as any).Cashfree === 'function') {
        const cashfree = (window as any).Cashfree({ mode: 'production' });
        await cashfree.checkout({
          paymentSessionId: sessionId,
          redirectTarget: '_self',
        });
      } else if (cfInit?.paymentLink) {
        window.location.href = cfInit.paymentLink;
      } else {
        throw new Error('Cashfree SDK unavailable. Try Pay at Counter or reload page.');
      }
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Checkout failed. Please try again.');
    } finally {
      setSubmitting(false);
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
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT 2-COLUMN STEPS */}
      <div className="lg:col-span-8 space-y-5">
        {/* Step 1: Order Type & Delivery Address */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#D33401] text-white text-xs font-black flex items-center justify-center">
              1
            </span>
            <h2 className="text-sm sm:text-base font-black text-[#18181B]">
              Order Type &amp; Location
            </h2>
          </div>

          {isTableOrder ? (
            <div className="rounded-xl bg-[#FFF1EC] border border-[#FFDCD0] p-3.5 flex items-center gap-3 text-xs text-[#D33401] font-bold">
              <Utensils className="w-4 h-4 shrink-0" />
              <span>
                Dine-In Session • Table {activeTable?.tableNumber || activeTableId} at{' '}
                {catalog?.restaurantName}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 2, label: 'Self Pickup / Takeaway', icon: ShoppingBag, enabled: true },
                { id: 3, label: 'Home Delivery', icon: Bike, enabled: allowDelivery },
                { id: 4, label: 'Counter Order', icon: Utensils, enabled: true },
              ]
                .filter((m) => m.enabled)
                .map((mode) => {
                  const Icon = mode.icon;
                  const active = orderTypeId === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setOrderTypeId(mode.id)}
                      className={`p-3 rounded-xl border text-left flex items-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                        active
                          ? 'border-[#D33401] bg-[#FFF1EC] text-[#D33401]'
                          : 'border-[#EAE5DC] bg-[#FAF7F2] text-[#3F3F46] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
            </div>
          )}

          {/* Delivery Address & Map Pinning (Always visible in Delivery mode!) */}
          {orderTypeId === 3 && (
            <div className="pt-2 space-y-4 border-t border-[#F2EEE8]">
              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#52525B]">Saved Addresses</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr: any) => {
                      const active = Number(selectedAddressId) === Number(addr.id);
                      return (
                        <div
                          key={addr.id}
                          className={`rounded-xl border p-3 flex items-start justify-between gap-2 transition-colors ${
                            active
                              ? 'border-[#D33401] bg-[#FFF1EC]/60'
                              : 'border-[#EAE5DC] bg-[#FAF7F2]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAddressId(addr.id);
                              if (addr.latitude && addr.longitude) {
                                setDeliveryLat(Number(addr.latitude));
                                setDeliveryLng(Number(addr.longitude));
                              }
                              if (addr.city) setDeliveryCity(addr.city);
                              if (addr.pincode) setDeliveryPincode(addr.pincode);
                            }}
                            className="text-left flex-1 min-w-0 cursor-pointer"
                          >
                            <div className="text-xs font-extrabold text-[#18181B]">
                              {addr.label || 'Saved'}
                            </div>
                            <div className="text-[11px] text-[#52525B] line-clamp-2 mt-0.5">
                              {[addr.houseFlatFloor, addr.landmark, addr.city, addr.pincode]
                                .filter(Boolean)
                                .join(', ')}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(addr.id)}
                            aria-label="Delete saved address"
                            className="p-2 rounded-lg text-[#747878] hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setSelectedAddressId('new')}
                      className={`rounded-xl border border-dashed p-3 flex items-center justify-center gap-1.5 text-xs font-extrabold cursor-pointer ${
                        selectedAddressId === 'new'
                          ? 'border-[#D33401] bg-[#FFF1EC]/50 text-[#D33401]'
                          : 'border-[#D4CFC7] text-[#52525B] hover:border-[#D33401]'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Use New Pin / Address</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Map + Search + Editable Address Fields */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#18181B] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#D33401]" />
                    <span>Pin Drop Location (Search area, pincode or drag pin)</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectGps}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    {locatingGps ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" />
                    )}
                    <span>Detect My GPS</span>
                  </button>
                </div>

                <DeliveryLocationMap
                  latitude={deliveryLat}
                  longitude={deliveryLng}
                  restaurantLat={catalog?.latitude ? Number(catalog.latitude) : null}
                  restaurantLng={catalog?.longitude ? Number(catalog.longitude) : null}
                  restaurantName={catalog?.restaurantName}
                  showSearchBar
                  height={220}
                  onChangeLocation={(lat, lng) => void handleMapPinMoved(lat, lng)}
                />

                {checkingServiceability ? (
                  <div className="text-xs text-blue-700 flex items-center gap-1.5 font-semibold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking delivery serviceability for pinned location...</span>
                  </div>
                ) : serviceability ? (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-2 ${
                      serviceability.isServiceable === false
                        ? 'bg-red-50 border border-red-200 text-red-700'
                        : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {serviceability.isServiceable === false ? (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {serviceability.isServiceable === false
                        ? serviceability.reason || 'Outside delivery radius.'
                        : `Serviceable${
                            serviceability.distanceKm
                              ? ` (${Number(serviceability.distanceKm).toFixed(1)} km away)`
                              : ''
                          }`}
                    </span>
                  </div>
                ) : null}

                {selectedAddressId === 'new' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1">
                        House / Flat / Floor No. *
                      </label>
                      <input
                        type="text"
                        value={houseFlat}
                        onChange={(e) => setHouseFlat(e.target.value)}
                        placeholder="e.g. Flat 304, Palm Grove Apts"
                        className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3F3F46] mb-1">
                        Street / Landmark
                      </label>
                      <input
                        type="text"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="Near Metro / Main Road"
                        className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-bold text-[#3F3F46] mb-1">City</label>
                        <input
                          type="text"
                          value={deliveryCity}
                          onChange={(e) => setDeliveryCity(e.target.value)}
                          placeholder="City"
                          className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3F3F46] mb-1">Pincode</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={deliveryPincode}
                          onChange={(e) =>
                            setDeliveryPincode(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="560001"
                          className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => setAddressLabel(lbl)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                              addressLabel === lbl
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-white text-[#52525B] border-[#E0DDD8]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveNewAddress()}
                        className="px-3.5 py-2 rounded-xl border border-[#D33401]/40 text-xs font-extrabold text-[#D33401] hover:bg-[#FFF1EC] cursor-pointer"
                      >
                        Save Address for Next Time
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Step 2: Customer Contact & Order Notes */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#D33401] text-white text-xs font-black flex items-center justify-center">
              2
            </span>
            <h2 className="text-sm sm:text-base font-black text-[#18181B]">
              Customer Contact &amp; Instructions
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#3F3F46] mb-1">Full Name *</label>
              <div className="relative">
                <User className="w-4 h-4 text-[#747878] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={50}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Guest Name"
                  className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-3 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#3F3F46] mb-1">
                Mobile Number (+91) *
              </label>
              <input
                type="tel"
                maxLength={10}
                value={customerPhone}
                onChange={(e) =>
                  setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="10-digit mobile for live updates"
                className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#3F3F46] mb-1">
                Kitchen / Delivery Instructions (Optional)
              </label>
              <input
                type="text"
                maxLength={150}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Ring bell once, call on arrival, pack extra spoons..."
                className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Step 3: Payment Options (Enabled dynamically across Dine-In, Takeaway & Delivery!) */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#D33401] text-white text-xs font-black flex items-center justify-center">
              3
            </span>
            <h2 className="text-sm sm:text-base font-black text-[#18181B]">Payment Method</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paymentCaps.allowOnlinePayment && (
              <button
                type="button"
                onClick={() => setPaymentMethod('ONLINE')}
                className={`p-4 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                  paymentMethod === 'ONLINE'
                    ? 'border-[#D33401] bg-[#FFF1EC]/70 shadow-2xs'
                    : 'border-[#EAE5DC] bg-[#FAF7F2] hover:bg-white'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#D33401] shrink-0">
                  <CreditCard className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-extrabold text-[#18181B]">
                    Pay Online (UPI / Cards / Wallet)
                  </div>
                  <div className="text-[11px] text-[#747878] mt-0.5">
                    Instant confirmation • Zero surcharge
                  </div>
                </div>
                {paymentMethod === 'ONLINE' && (
                  <Check className="w-4 h-4 text-[#D33401] shrink-0 mt-1" />
                )}
              </button>
            )}

            {paymentCaps.allowPayAtCounterOrCod && (
              <button
                type="button"
                onClick={() => setPaymentMethod('COUNTER')}
                className={`p-4 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                  paymentMethod === 'COUNTER'
                    ? 'border-[#D33401] bg-[#FFF1EC]/70 shadow-2xs'
                    : 'border-[#EAE5DC] bg-[#FAF7F2] hover:bg-white'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-emerald-700 shrink-0">
                  <ShoppingBag className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-extrabold text-[#18181B]">
                    {orderTypeId === 3 ? 'Cash / UPI on Delivery' : 'Pay at Counter'}
                  </div>
                  <div className="text-[11px] text-[#747878] mt-0.5">
                    {orderTypeId === 3
                      ? 'Pay directly to delivery partner'
                      : 'Settle via Cash/UPI at the counter'}
                  </div>
                </div>
                {paymentMethod === 'COUNTER' && (
                  <Check className="w-4 h-4 text-[#D33401] shrink-0 mt-1" />
                )}
              </button>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT STICKY ORDER SUMMARY */}
      <aside className="lg:col-span-4 sticky top-28">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xs">
          <h2 className="text-sm font-black text-[#18181B]">
            Order Summary ({pricing.itemCount} {pricing.itemCount === 1 ? 'item' : 'items'})
          </h2>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs divide-y divide-[#F2EEE8]">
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
                  <span className="font-bold text-[#18181B] shrink-0">₹{lineTotal.toFixed(0)}</span>
                </div>
              );
            })}
          </div>

          {/* Coupon Box */}
          <div className="flex gap-2 pt-2 border-t border-[#F2EEE8]">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-[#747878] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Promo code"
                className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-8 pr-2.5 py-2 text-base sm:text-xs font-bold text-[#18181B] focus:border-[#D33401] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!couponInput.trim()) return;
                showToast(
                  'Coupon codes require outlet validation—best menu prices are already applied!',
                  'info'
                );
                setDiscountAmount(0);
              }}
              className="px-3.5 py-2 rounded-xl border border-[#E0DDD8] text-xs font-extrabold text-[#18181B] hover:bg-[#FAF7F2] cursor-pointer"
            >
              Apply
            </button>
          </div>

          <div className="space-y-1.5 text-xs pt-2 border-t border-[#F2EEE8]">
            <div className="flex justify-between text-[#52525B]">
              <span>Items Subtotal</span>
              <span className="font-bold text-[#18181B]">₹{pricing.subTotal.toFixed(2)}</span>
            </div>
            {pricing.taxAmount > 0 && (
              <div className="flex justify-between text-[#52525B]">
                <span>GST (CGST + SGST)</span>
                <span className="font-bold text-[#18181B]">₹{pricing.taxAmount.toFixed(2)}</span>
              </div>
            )}
            {orderTypeId === 3 && (
              <div className="flex justify-between text-[#52525B]">
                <span>Delivery Fee</span>
                <span className="font-bold text-[#18181B]">
                  {pricing.deliveryFee === 0 ? 'FREE' : `₹${pricing.deliveryFee.toFixed(2)}`}
                </span>
              </div>
            )}
            {pricing.platformFee > 0 && (
              <div className="flex justify-between text-[#52525B]">
                <span>Platform Convenience Fee</span>
                <span className="font-bold text-[#18181B]">₹{pricing.platformFee.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-black text-[#18181B] pt-2 border-t border-[#F2EEE8]">
              <span>Grand Total</span>
              <span>₹{pricing.grandTotal.toFixed(2)}</span>
            </div>
          </div>

          {/* Validation error placed visibly right above CTA */}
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
            className="w-full h-12 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Processing Order...</span>
              </>
            ) : (
              <>
                <span>
                  {paymentMethod === 'ONLINE' ? 'Pay & Place Order' : 'Place Order'} • ₹
                  {pricing.grandTotal.toFixed(0)}
                </span>
                <ArrowRight className="w-4 h-4 text-white" />
              </>
            )}
          </button>
        </div>
      </aside>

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
