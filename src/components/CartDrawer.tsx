import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Pencil,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { BagHeaderWatermark, CartBagItemCard, CartStorePill } from './CartBagCards';
import CartSuggestionsRail from './CartSuggestionsRail';
import { ENV } from '../config/env';
import { calculateCartPricingSummary } from '@shared/cartUtils';

const ORDER_REMARKS_KEY = 'menza_order_remarks';
const EASE = [0.22, 1, 0.36, 1] as const;

export default function CartDrawer() {
  const navigate = useNavigate();
  const {
    cartDrawerOpen,
    setCartDrawerOpen,
    cartItems,
    catalog,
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

  useEffect(() => {
    if (!cartDrawerOpen) return;
    try {
      const saved = sessionStorage.getItem(ORDER_REMARKS_KEY) || '';
      setOrderNotes(saved);
    } catch {}
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartDrawerOpen, setCartDrawerOpen]);

  const handleNotesChange = (val: string) => {
    setOrderNotes(val);
    try {
      if (val.trim()) sessionStorage.setItem(ORDER_REMARKS_KEY, val);
      else sessionStorage.removeItem(ORDER_REMARKS_KEY);
    } catch {}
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
  const showMinOrderBar = !isTableOrder && orderTypeId === 3 && minDeliveryAmount > 0 && cartItems.length > 0;
  const minProgressPct = showMinOrderBar
    ? Math.min(100, Math.round((summary.subTotal / minDeliveryAmount) * 100))
    : 0;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {cartDrawerOpen && (
          <motion.div
            key="cart-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCartDrawerOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Shopping cart drawer"
          >
            <motion.div
              key="cart-drawer-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.25, ease: EASE }}
              className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#EAE5DC] sm:rounded-l-3xl overflow-hidden"
            >
              {/* Modern Warm Orange Gradient Header */}
              <div className="relative overflow-hidden bg-gradient-to-r from-[#FF7A1A] via-[#F26311] to-[#E24808] px-4 sm:px-5 pt-4 pb-7 text-white shrink-0">
                <BagHeaderWatermark />
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setCartDrawerOpen(false)}
                      aria-label="Close bag"
                      className="w-9 h-9 rounded-full bg-white/18 hover:bg-white/28 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-4.5 h-4.5" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight truncate">
                        Your Bag
                      </h2>
                      <p className="text-[11px] font-semibold text-white/85 truncate">
                        {storeName ? `${storeName} • Direct Ordering` : 'Menza Food Ordering'}
                      </p>
                    </div>
                  </div>

                  {cartItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearCart()}
                      aria-label="Clear cart"
                      title="Clear Cart"
                      className="w-9 h-9 rounded-full bg-white/18 hover:bg-white/28 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Rounded Sheet Body */}
              <div className="relative -mt-4 rounded-t-[24px] bg-[#FAFAFA] flex-1 flex flex-col min-h-0 overflow-hidden">
                {cartItems.length > 0 && (
                  <div className="px-4 sm:px-5 pt-3.5 pb-1 shrink-0">
                    <CartStorePill
                      itemCount={summary.itemCount}
                      storeName={storeName}
                      storeHomePath={storeHomePath}
                      onNavigate={() => setCartDrawerOpen(false)}
                    />
                  </div>
                )}

                {/* Minimum Order Progress Bar */}
                {showMinOrderBar && (
                  <div className="px-4 sm:px-5 pt-2 shrink-0">
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                        summary.shortfallForMinOrder > 0
                          ? 'bg-amber-50/85 border-amber-200/80'
                          : 'bg-[#EFF6F1] border-[#D4E6D9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            summary.shortfallForMinOrder > 0 ? 'text-amber-900' : 'text-[#2F4B37]'
                          }`}
                        >
                          {summary.shortfallForMinOrder > 0 ? (
                            <Truck className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#3E5845] shrink-0" />
                          )}
                          <span>
                            {summary.shortfallForMinOrder > 0
                              ? `Add ₹${summary.shortfallForMinOrder.toFixed(0)} more for Home Delivery`
                              : 'Eligible for Home Delivery'}
                          </span>
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            summary.shortfallForMinOrder > 0 ? 'bg-amber-500' : 'bg-[#3E5845]'
                          }`}
                          style={{ width: `${minProgressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Scrollable Bag Content */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
                  {cartItems.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                      <div className="w-16 h-16 rounded-3xl bg-[#FFF5EE] border border-[#F7DEC9] flex items-center justify-center text-[#E85D04] mb-4">
                        <ShoppingBag className="w-7 h-7" />
                      </div>
                      <h3 className="text-base font-black text-[#18181B]">Your bag is empty</h3>
                      <p className="text-xs text-[#71717A] mt-1.5 max-w-xs leading-relaxed">
                        {storeName
                          ? `Browse dishes at ${storeName} and add your favourites directly at outlet prices.`
                          : 'Browse nearby restaurants or scan a table QR to add delicious dishes.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate(storeHomePath);
                        }}
                        className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] text-white text-xs font-extrabold cursor-pointer shadow-2xs transition-all"
                      >
                        {storeEncId ? 'Browse Menu' : 'Explore Restaurants'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {cartItems.map((item, idx) => {
                          const key = String(item.itemId ?? item.id ?? idx);
                          return (
                            <CartBagItemCard
                              key={`${key}_${idx}`}
                              item={item}
                              catalogItems={catalog?.items}
                              variant="drawer"
                              failedImages={failedImages}
                              onImageError={(lk) => setFailedImages((p) => ({ ...p, [lk]: true }))}
                              onUpdateQuantity={(id, nextQty, lk) =>
                                void updateCartItemQuantity(id, nextQty, lk)
                              }
                            />
                          );
                        })}
                      </div>

                      <CartSuggestionsRail
                        variant="drawer"
                        shortfallForMinOrder={summary.shortfallForMinOrder}
                        amountToFreeDelivery={summary.amountToFreeDelivery}
                      />
                    </>
                  )}
                </div>

                {/* Sticky Footer */}
                {cartItems.length > 0 && (
                  <div
                    className="border-t border-[#EFE7DF] bg-white px-4 sm:px-5 pt-3 pb-4 space-y-3 shadow-[0_-8px_24px_-16px_rgba(24,24,27,0.12)] shrink-0"
                    style={{ paddingBottom: 'max(16px, var(--safe-bottom, 16px))' }}
                  >
                    <div className="flex items-center gap-2 rounded-2xl border border-[#EAE2DA] bg-white px-3.5 h-10.5 focus-within:border-[#E85D04] transition-colors">
                      <Pencil className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                      <input
                        type="text"
                        maxLength={150}
                        value={orderNotes}
                        onChange={(e) => handleNotesChange(e.target.value)}
                        placeholder="Kitchen note (e.g. less spicy, extra chutney)"
                        aria-label="Kitchen note"
                        className="flex-1 bg-transparent text-base sm:text-xs text-[#18181B] placeholder:text-[#8E8C88] focus:outline-none"
                      />
                      {orderNotes && (
                        <button
                          type="button"
                          onClick={() => handleNotesChange('')}
                          aria-label="Clear note"
                          className="p-1 rounded-full text-[#71717A] hover:text-[#E85D04] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-baseline text-sm font-black text-[#18181B]">
                        <span>Items Subtotal ({summary.itemCount})</span>
                        <span className="text-lg tabular-nums">₹{summary.subTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#71717A]">
                        <Info className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        <span>Direct outlet menu pricing • ₹0 platform fee</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate('/cart');
                        }}
                        className="flex-1 h-12 rounded-2xl border-[1.5px] border-[#EA8A55] bg-white hover:bg-[#FFF8F3] text-xs sm:text-sm font-extrabold text-[#18181B] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <ShoppingCart className="w-4 h-4 text-[#E85D04]" />
                        <span>View Cart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate(isTableOrder ? '/checkout' : '/delivery');
                        }}
                        className="flex-[1.25] h-12 rounded-2xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)] cursor-pointer transition-all"
                      >
                        <span>{isTableOrder ? 'Checkout' : 'Order Setup'}</span>
                        <ArrowRight className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
