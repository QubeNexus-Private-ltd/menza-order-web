import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MessageSquareText, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import OrderStepBar from '../components/OrderStepBar';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';

const ORDER_REMARKS_KEY = 'menza_order_remarks';

export default function CartPage() {
  const navigate = useNavigate();
  const {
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
    : 2;

  const summary = calculateCartPricingSummary(cartItems, catalog, orderTypeId, isTableOrder);
  const storeName =
    catalog?.restaurantName || cartItems[0]?.restaurantName || 'Selected Restaurant';
  const storeEncId =
    catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';

  if (cartItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-white border border-[#EAE5DC] mx-auto flex items-center justify-center text-[#747878] shadow-2xs">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-[#18181B]">Your Menza Cart is Empty</h1>
        <p className="text-sm text-[#747878] max-w-md mx-auto">
          Explore restaurants near you or scan a table QR code to add dishes directly at menu prices.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold shadow-sm"
        >
          <span>Explore Restaurants</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-44 md:pb-24 lg:pb-12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={storeEncId ? `/store/${encodeURIComponent(storeEncId)}` : '/'}
            className="w-10 h-10 rounded-xl bg-white border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:border-[#D33401] hover:text-[#D33401] transition-colors shadow-2xs shrink-0"
            aria-label="Back to restaurant menu"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-[#18181B] truncate">
              Your Cart ({summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'})
            </h1>
            <p className="text-xs text-[#747878] truncate">
              Ordering from <strong className="text-[#18181B]">{storeName}</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <OrderStepBar currentStep="cart" isTableOrder={isTableOrder} />
          <button
            type="button"
            onClick={() => void clearCart()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Empty Cart</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span className="text-[#747878]">Want to add more dishes?</span>
          {storeEncId && (
            <Link
              to={`/store/${encodeURIComponent(storeEncId)}`}
              className="font-extrabold text-[#D33401] hover:underline no-underline"
            >
              + Add more items
            </Link>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#EAE5DC] divide-y divide-[#F2EEE8]">
          {cartItems.map((item, idx) => {
            const id = Number(item.itemId || item.id || 0);
            const qty = Number(item.quantity || 1);
            const unitPrice = getItemEffectiveUnitPrice(item);
            const lineKey = getCartLineKey(item);
            return (
              <div key={`${lineKey}_${idx}`} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        item.isVeg === false ? 'border-red-600' : 'border-emerald-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          item.isVeg === false ? 'bg-red-600' : 'bg-emerald-600'
                        }`}
                      />
                    </span>
                    <span className="text-sm font-extrabold text-[#18181B]">
                      {item.itemName || item.name}
                    </span>
                  </div>
                  {item.variantName && (
                    <div className="text-xs text-[#52525B] mt-0.5">Size: {item.variantName}</div>
                  )}
                  {Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
                    <div className="text-xs text-[#747878] mt-0.5">
                      Add-ons: {item.modifiers.map((m: any) => m.modifierName || m.name).join(', ')}
                    </div>
                  )}
                  {item.cookingInstruction && (
                    <div className="text-xs italic text-[#D33401] mt-0.5">
                      Instruction: “{item.cookingInstruction}”
                    </div>
                  )}
                  <div className="text-xs font-bold text-[#52525B] mt-1">
                    ₹{unitPrice.toFixed(0)} each
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center rounded-xl border border-[#D33401]/30 bg-[#FAF7F2]">
                    <button
                      type="button"
                      onClick={() => void updateCartItemQuantity(id, qty - 1, lineKey)}
                      aria-label="Decrease quantity"
                      className="w-10 h-10 flex items-center justify-center text-[#D33401] hover:bg-[#FFF1EC] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center text-xs font-black text-[#18181B]">{qty}</span>
                    <button
                      type="button"
                      onClick={() => void updateCartItemQuantity(id, qty + 1, lineKey)}
                      aria-label="Increase quantity"
                      className="w-10 h-10 flex items-center justify-center text-[#D33401] hover:bg-[#FFF1EC] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-sm font-black text-[#18181B] w-16 text-right">
                    ₹{(unitPrice * qty).toFixed(0)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Kitchen / Order Notes moved cleanly onto Cart step */}
        <section className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 space-y-2.5 shadow-2xs">
          <label
            htmlFor="cart-order-notes"
            className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#18181B]"
          >
            <MessageSquareText className="w-4 h-4 text-[#D33401]" />
            <span>Kitchen / Cooking Instructions (Optional)</span>
          </label>
          <input
            id="cart-order-notes"
            type="text"
            maxLength={150}
            value={orderNotes}
            onChange={(e) => handleNotesChange(e.target.value)}
            placeholder="e.g. Less spicy, no onion, pack extra cutlery, ring bell once..."
            className="w-full h-11 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 text-base sm:text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none transition-colors"
          />
        </section>
      </div>

      {/* Right Order Summary Box */}
      <aside className="lg:col-span-4">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xs sticky top-28">
          <h2 className="text-sm font-black text-[#18181B]">Cart Total</h2>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-[#52525B]">
              <span>Items ({summary.itemCount})</span>
              <span className="font-bold text-[#18181B]">₹{summary.subTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-black text-[#18181B] pt-2 border-t border-[#F2EEE8]">
              <span>Items Total</span>
              <span>₹{summary.subTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(isTableOrder ? '/checkout' : '/delivery')}
            className="hidden lg:inline-flex w-full py-3.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span>{isTableOrder ? 'Proceed to Checkout' : 'Choose Delivery & Checkout'}</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </button>
        </div>
      </aside>
      </div>

      {/* Mobile Sticky Bottom Cart Bar (sits cleanly above MobileBottomDock) */}
      <div className="lg:hidden fixed bottom-[76px] md:bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EAE5DC] px-4 py-2.5 shadow-lg">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#747878]">
              Items Total ({summary.itemCount})
            </div>
            <div className="text-base font-black text-[#18181B] tabular-nums">
              ₹{summary.subTotal.toFixed(2)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(isTableOrder ? '/checkout' : '/delivery')}
            className="flex-1 max-w-[240px] h-11 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <span>{isTableOrder ? 'Checkout' : 'Choose Delivery'}</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
