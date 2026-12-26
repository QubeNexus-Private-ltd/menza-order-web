import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChefHat,
  FileText,
  Flame,
  Info,
  Leaf,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';
import OrderStepBar from '../components/OrderStepBar';
import { BagHeaderWatermark, CartBagItemCard, CartStorePill } from '../components/CartBagCards';
import CartSuggestionsRail from '../components/CartSuggestionsRail';
import { calculateCartPricingSummary, formatRoundOff } from '@shared/cartUtils';
import {
  getStoreClosedMessage,
  getStoreStatusLabel,
  isStoreAcceptingOrders,
} from '@shared/storeStatusUtils';

const ORDER_REMARKS_KEY = 'menza_order_remarks';
const EASE = [0.22, 1, 0.36, 1] as const;

const QUICK_INSTRUCTION_CHIPS = [
  { label: 'Less spicy', icon: Flame, iconColor: 'text-red-500' },
  { label: 'No onion/garlic', icon: Ban, iconColor: 'text-rose-500' },
  { label: 'Pack extra chutney', icon: Leaf, iconColor: 'text-emerald-600' },
  { label: 'Jain preparation', icon: ChefHat, iconColor: 'text-amber-600' },
] as const;

export default function CartPage() {
  const navigate = useNavigate();
  const {
    cartItems,
    catalog,
    storeOperatingStatus,
    storeStatusRefreshing,
    refreshStoreOperatingStatus,
    activeTableId,
    preferredOrderMode,
    updateCartItemQuantity,
    clearCart,
  } = useMarketplace();

  const [orderNotes, setOrderNotes] = useState<string>(() => {
    try {
      return sessionStorage.getItem(ORDER_REMARKS_KEY) || '';
    } catch {
      return '';
    }
  });
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  const handleNotesChange = (val: string) => {
    setOrderNotes(val);
    try {
      if (val.trim()) sessionStorage.setItem(ORDER_REMARKS_KEY, val);
      else sessionStorage.removeItem(ORDER_REMARKS_KEY);
    } catch {}
  };

  const toggleNoteChip = (chip: string) => {
    const parts = orderNotes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = parts.findIndex((p) => p.toLowerCase() === chip.toLowerCase());
    if (idx >= 0) parts.splice(idx, 1);
    else parts.push(chip);
    handleNotesChange(parts.join(', ').slice(0, 150));
  };

  const isTableOrder = Boolean(activeTableId);
  const orderTypeId = isTableOrder
    ? 1
    : preferredOrderMode === 'delivery' && catalog?.isDeliveryEnabled !== false
    ? 3
    : preferredOrderMode === 'dinein' && catalog?.isDineInEnabled !== false
    ? 1
    : 2;

  const summary = calculateCartPricingSummary(cartItems, catalog, orderTypeId, isTableOrder);
  const isStoreOpen = isStoreAcceptingOrders(storeOperatingStatus);
  const storeStatusLabel = getStoreStatusLabel(storeOperatingStatus, false);
  const storeClosedMessage = getStoreClosedMessage(storeOperatingStatus);
  const storeName =
    catalog?.restaurantName || cartItems[0]?.restaurantName || '';
  const storeEncId =
    catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';
  const storeHomePath =
    !ENV.ENABLE_MARKETPLACE_LANDING && catalog?.storeSlug
      ? `/${encodeURIComponent(catalog.storeSlug)}`
      : storeEncId
      ? `/store/${encodeURIComponent(storeEncId)}`
      : '/';

  const minDeliveryAmount = Number(catalog?.minDeliveryOrderAmount || 0);
  const showMinOrderBar = !isTableOrder && orderTypeId === 3 && minDeliveryAmount > 0;
  const minProgressPct = showMinOrderBar
    ? Math.min(100, Math.round((summary.subTotal / minDeliveryAmount) * 100))
    : 0;

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 sm:py-24 text-center space-y-5">
        <div className="w-20 h-20 rounded-3xl bg-[#FFF5EE] border border-[#F7DEC9] mx-auto flex items-center justify-center text-[#E85D04] shadow-xs">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-black text-[#18181B] tracking-tight">
            Your Cart is Empty
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] max-w-sm mx-auto leading-relaxed">
            {storeName
              ? `Explore dishes at ${storeName} and add your favourites straight at direct outlet prices.`
              : 'Browse nearby restaurants or scan a table QR code to order directly from the kitchen.'}
          </p>
        </div>
        <Link
          to={storeHomePath}
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs sm:text-sm font-extrabold shadow-[0_10px_22px_-10px_rgba(232,93,4,0.5)] no-underline transition-all"
        >
          <span>{storeName ? `Back to ${storeName}` : storeEncId ? 'Back to Menu' : 'Explore Restaurants'}</span>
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
        className="max-w-6xl xl:max-w-7xl mx-auto sm:px-6 lg:px-8 sm:py-6 pb-48 md:pb-32 lg:pb-14 space-y-5"
      >
        {/* Warm Orange Gradient Header + Overlapping Store Pill */}
        <header className="space-y-3">
          <div className="relative overflow-hidden bg-gradient-to-r from-[#FF7A1A] via-[#F26311] to-[#E24808] sm:rounded-3xl px-4 sm:px-6 pt-4 pb-8 sm:py-6 text-white shadow-[0_14px_32px_-16px_rgba(234,76,8,0.5)]">
            <BagHeaderWatermark />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  to={storeHomePath}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/18 hover:bg-white/28 flex items-center justify-center text-white transition-colors shrink-0"
                  aria-label="Back to restaurant menu"
                >
                  <ArrowLeft className="w-4.5 h-4.5" />
                </Link>
                <div className="min-w-0">
                  <h1 className="font-display text-lg sm:text-2xl font-black tracking-tight text-white leading-tight">
                    Your Bag
                  </h1>
                  <p className="text-[11.5px] sm:text-xs font-semibold text-white/85 truncate">
                    {storeName ? `${storeName} • Direct Ordering` : 'Menza Food Ordering'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void clearCart()}
                aria-label="Clear bag"
                title="Clear bag"
                className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-full bg-white/18 hover:bg-white/28 text-white text-xs font-extrabold cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </div>
          </div>

          <div className="px-3.5 sm:px-0 -mt-7 relative z-20 space-y-3">
            <CartStorePill
              itemCount={summary.itemCount}
              storeName={storeName}
              storeHomePath={storeHomePath}
              rightAction={
                <Link
                  to={storeHomePath}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFF4EC] hover:bg-[#FFE6D6] text-[11.5px] font-extrabold text-[#E85D04] no-underline shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Items</span>
                </Link>
              }
            />

            <div className="flex justify-center lg:justify-start">
              <OrderStepBar currentStep="cart" isTableOrder={isTableOrder} />
            </div>
          </div>
        </header>

        <div className="px-3.5 sm:px-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* LEFT: Food Item Cards, Complete Your Meal & Kitchen Note */}
          <div className="lg:col-span-8 space-y-4">
            {!isStoreOpen && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-black text-red-800">{storeStatusLabel}</div>
                  <p className="text-[11.5px] font-medium text-red-700 mt-0.5 leading-snug">
                    {storeClosedMessage}
                  </p>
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

            {/* Delivery Minimum Progress Banner */}
            {showMinOrderBar && (
              <div
                className={`rounded-2xl border px-4 py-3 space-y-2 ${
                  summary.shortfallForMinOrder > 0
                    ? 'bg-amber-50/85 border-amber-200/80'
                    : 'bg-[#EFF6F1] border-[#D4E6D9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      summary.shortfallForMinOrder > 0 ? 'text-amber-900' : 'text-[#2F4B37]'
                    }`}
                  >
                    {summary.shortfallForMinOrder > 0 ? (
                      <Truck className="w-4 h-4 text-amber-700 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#3E5845] shrink-0" />
                    )}
                    <span>
                      {summary.shortfallForMinOrder > 0
                        ? `Add ₹${summary.shortfallForMinOrder.toFixed(0)} more to unlock Home Delivery`
                        : 'Eligible for Home Delivery'}
                    </span>
                  </span>
                  {summary.shortfallForMinOrder > 0 && (
                    <Link
                      to={storeHomePath}
                      className="text-xs font-extrabold text-[#E85D04] hover:underline no-underline"
                    >
                      + Add Dishes
                    </Link>
                  )}
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      summary.shortfallForMinOrder > 0 ? 'bg-amber-500' : 'bg-[#3E5845]'
                    }`}
                    style={{ width: `${minProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Cleaner Individual Food Item Cards */}
            <div className="space-y-3">
              {cartItems.map((item, idx) => {
                const key = String(item.itemId ?? item.id ?? idx);
                return (
                  <CartBagItemCard
                    key={`${key}_${idx}`}
                    item={item}
                    catalogItems={catalog?.items}
                    variant="page"
                    failedImages={failedImages}
                    onImageError={(lk) => setFailedImages((p) => ({ ...p, [lk]: true }))}
                    onUpdateQuantity={(id, nextQty, lk) =>
                      void updateCartItemQuantity(id, nextQty, lk)
                    }
                  />
                );
              })}
            </div>

            {/* Same-Category, Complementary Meal Pairings & Shortfall Fillers */}
            <CartSuggestionsRail
              variant="page"
              shortfallForMinOrder={summary.shortfallForMinOrder}
              amountToFreeDelivery={summary.amountToFreeDelivery}
            />

            {/* Kitchen Note Input Card */}
            <section className="rounded-2xl bg-white border border-[#EAE2DA] shadow-[0_6px_18px_-14px_rgba(24,24,27,0.1)] p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#EAE2DA] bg-[#FAF9F7] focus-within:bg-white focus-within:border-[#E85D04] px-3.5 h-11 transition-colors">
                <Pencil className="w-4 h-4 text-[#71717A] shrink-0" />
                <input
                  ref={noteInputRef}
                  id="cart-order-notes"
                  type="text"
                  maxLength={150}
                  value={orderNotes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  placeholder="Kitchen note (e.g. less spicy, extra chutney)"
                  aria-label="Kitchen note"
                  className="flex-1 bg-transparent text-base sm:text-sm text-[#18181B] placeholder:text-[#8E8C88] focus:outline-none"
                />
                {orderNotes && (
                  <button
                    type="button"
                    onClick={() => handleNotesChange('')}
                    aria-label="Clear note"
                    className="p-1 rounded-full text-[#71717A] hover:text-[#E85D04] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {QUICK_INSTRUCTION_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  const active = orderNotes.toLowerCase().includes(chip.label.toLowerCase());
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => toggleNoteChip(chip.label)}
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
                <button
                  type="button"
                  onClick={() => noteInputRef.current?.focus()}
                  className="px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-[#EAE4DC] text-[#3F3F46] hover:border-[#E85D04]/50 transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Custom note</span>
                </button>
              </div>
            </section>
          </div>

          {/* RIGHT: Desktop & Large POS Sticky Order Summary */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white border border-[#EFE7DF] overflow-hidden shadow-[0_14px_36px_-18px_rgba(24,24,27,0.14)]">
              <div className="px-6 py-4 bg-gradient-to-r from-[#FFF4EC] to-[#FFF9F5] border-b border-[#F3E5DA] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">Bill Summary</h2>
                  <p className="text-[11px] font-medium text-[#71717A] mt-0.5">
                    {isTableOrder ? 'Direct Table Order' : 'Mode & delivery finalized next'}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#F0DDD4] text-[11px] font-extrabold text-[#E85D04] tabular-nums">
                  {summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <div className="p-6 space-y-4">
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between text-[#52525B]">
                    <span>Items Subtotal ({summary.itemCount})</span>
                    <span className="font-bold text-[#18181B] tabular-nums">
                      ₹{summary.subTotal.toFixed(2)}
                    </span>
                  </div>
                  {summary.hasRegisteredRestaurantGst ? (
                    <>
                      {summary.cgstAmount > 0 && (
                        <div className="flex justify-between text-[#52525B]">
                          <span>Food CGST ({summary.cgstPercentage}%)</span>
                          <span className="font-bold text-[#18181B] tabular-nums">
                            ₹{summary.cgstAmount.toFixed(2)}
                          </span>
                        </div>
                      )}
                      {summary.sgstAmount > 0 && (
                        <div className="flex justify-between text-[#52525B]">
                          <span>Food SGST ({summary.sgstPercentage}%)</span>
                          <span className="font-bold text-[#18181B] tabular-nums">
                            ₹{summary.sgstAmount.toFixed(2)}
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
                  {summary.roundOff !== 0 && (
                    <div className="flex justify-between text-[#71717A]">
                      <span>Round Off</span>
                      <span className="font-semibold tabular-nums">
                        {formatRoundOff(summary.roundOff)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#2F4B37]">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Platform Fee</span>
                    </span>
                    <span className="font-extrabold">₹0.00</span>
                  </div>
                  <div className="flex justify-between items-baseline text-base font-black text-[#18181B] pt-3.5 border-t border-dashed border-[#E4DDD3]">
                    <span>{summary.totalTaxAmount > 0 ? 'Estimated Total' : `Items Subtotal (${summary.itemCount})`}</span>
                    <span className="text-xl tabular-nums">₹{summary.grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#71717A]">
                  <Info className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  <span>Direct outlet menu pricing • ₹0 platform fee</span>
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  <Link
                    to={storeHomePath}
                    className="col-span-2 h-12 rounded-2xl border-[1.5px] border-[#EA8A55] bg-white hover:bg-[#FFF8F3] text-xs font-extrabold text-[#18181B] no-underline inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <UtensilsCrossed className="w-3.5 h-3.5 text-[#E85D04]" />
                    <span>Menu</span>
                  </Link>
                  <button
                    type="button"
                    disabled={!isStoreOpen}
                    onClick={() => navigate(isTableOrder ? '/checkout' : '/delivery')}
                    className="col-span-3 h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed transition-all"
                  >
                    <span>
                      {!isStoreOpen
                        ? storeStatusLabel
                        : isTableOrder
                        ? 'Checkout'
                        : 'Order Setup'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-white" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#71717A] pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845]" />
                  <span>100% direct to restaurant • Zero markups</span>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Sticky Bottom Pricing & Actions (Mobile & Tablet) */}
        <div className="lg:hidden fixed bottom-[76px] md:bottom-0 inset-x-0 z-30 bg-white/98 backdrop-blur-md border-t border-[#EFE7DF] px-4 py-3.5 shadow-[0_-10px_30px_-10px_rgba(24,24,27,0.14)]">
          <div className="max-w-xl mx-auto space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-black text-[#18181B]">
                  {summary.totalTaxAmount > 0
                    ? `Estimated Total (${summary.itemCount})`
                    : `Items Subtotal (${summary.itemCount})`}
                </div>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#71717A] truncate">
                  <Info className="w-3 h-3 shrink-0" />
                  <span>Direct outlet menu pricing • ₹0 platform fee</span>
                </div>
              </div>
              <div className="text-lg font-black text-[#18181B] tabular-nums shrink-0">
                ₹{summary.grandTotal.toFixed(2)}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                to={storeHomePath}
                className="flex-1 h-11.5 rounded-2xl border-[1.5px] border-[#EA8A55] bg-white hover:bg-[#FFF8F3] text-xs sm:text-sm font-extrabold text-[#18181B] no-underline inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4 text-[#E85D04]" />
                <span>Add Items</span>
              </Link>
              <button
                type="button"
                disabled={!isStoreOpen}
                onClick={() => navigate(isTableOrder ? '/checkout' : '/delivery')}
                className="flex-[1.3] h-11.5 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed transition-all"
              >
                <span>
                  {!isStoreOpen
                    ? storeStatusLabel
                    : isTableOrder
                    ? 'Checkout'
                    : 'Order Setup'}
                </span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
