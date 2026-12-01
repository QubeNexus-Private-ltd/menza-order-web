import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';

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
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-black text-[#18181B]">
              Shopping Cart ({summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'})
            </h1>
            <p className="text-xs text-[#747878]">
              Ordering from <strong className="text-[#18181B]">{storeName}</strong>
              {storeEncId && (
                <>
                  {' '}
                  ·{' '}
                  <Link
                    to={`/store/${encodeURIComponent(storeEncId)}`}
                    className="font-bold text-[#D33401] hover:underline"
                  >
                    + Add more items
                  </Link>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void clearCart()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Empty Cart</span>
          </button>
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
      </div>

      {/* Right Order Summary Box */}
      <aside className="lg:col-span-4">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-5 space-y-4 shadow-xs sticky top-28">
          <h2 className="text-sm font-black text-[#18181B]">Price Summary</h2>

          {summary.freeDeliveryAbove > 0 && orderTypeId === 3 && (
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-xs text-blue-800 flex items-center gap-2">
              <Truck className="w-4 h-4 shrink-0 text-blue-600" />
              {summary.amountToFreeDelivery > 0 ? (
                <span>
                  Add <strong>₹{summary.amountToFreeDelivery.toFixed(0)}</strong> more for free delivery
                </span>
              ) : (
                <span className="font-bold text-emerald-700">Free Delivery Applied!</span>
              )}
            </div>
          )}

          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-[#52525B]">
              <span>Subtotal ({summary.itemCount} items)</span>
              <span className="font-bold text-[#18181B]">₹{summary.subTotal.toFixed(2)}</span>
            </div>
            {summary.taxAmount > 0 && (
              <div className="flex justify-between text-[#52525B]">
                <span>Estimated GST</span>
                <span className="font-bold text-[#18181B]">₹{summary.taxAmount.toFixed(2)}</span>
              </div>
            )}
            {summary.deliveryFee > 0 && (
              <div className="flex justify-between text-[#52525B]">
                <span>Delivery Fee</span>
                <span className="font-bold text-[#18181B]">₹{summary.deliveryFee.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-black text-[#18181B] pt-2 border-t border-[#F2EEE8]">
              <span>Total</span>
              <span>₹{summary.grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full py-3.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </button>
        </div>
      </aside>
    </div>
  );
}
