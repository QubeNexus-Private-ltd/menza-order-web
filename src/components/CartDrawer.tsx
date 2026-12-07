import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  MessageSquareText,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';

const ORDER_REMARKS_KEY = 'menza_order_remarks';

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
  const [showNoteInput, setShowNoteInput] = useState(false);

  useEffect(() => {
    if (!cartDrawerOpen) return;
    try {
      const saved = sessionStorage.getItem(ORDER_REMARKS_KEY) || '';
      setOrderNotes(saved);
      if (saved.trim()) setShowNoteInput(true);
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

  if (!cartDrawerOpen) return null;

  const isTableOrder = Boolean(activeTableId);
  const orderTypeId = isTableOrder
    ? 1
    : preferredOrderMode === 'delivery' && catalog?.isDeliveryEnabled !== false
    ? 3
    : 2;

  const summary = calculateCartPricingSummary(cartItems, catalog, orderTypeId, isTableOrder);
  const storeName =
    catalog?.restaurantName || cartItems[0]?.restaurantName || 'Your Selected Restaurant';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCartDrawerOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart drawer"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#EAE5DC]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F2EEE8]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFF1EC] flex items-center justify-center text-[#D33401] shrink-0">
              <ShoppingBag className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#18181B] truncate">
                Your Cart ({summary.itemCount})
              </h2>
              <p className="text-[11px] font-semibold text-[#747878] truncate">{storeName}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={() => void clearCart()}
                aria-label="Clear cart"
                className="p-2 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                title="Clear Cart"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartDrawerOpen(false)}
              aria-label="Close cart drawer"
              className="p-2 rounded-full text-[#747878] hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Line items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-16 h-16 rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] flex items-center justify-center text-[#747878] mb-3">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="text-base font-extrabold text-[#18181B]">Your cart is empty</h3>
              <p className="text-xs text-[#747878] mt-1 max-w-xs">
                Browse nearby restaurants or scan a table QR to add delicious dishes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/');
                }}
                className="mt-4 px-5 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold cursor-pointer"
              >
                Explore Restaurants
              </button>
            </div>
          ) : (
            cartItems.map((item, idx) => {
              const id = Number(item.itemId || item.id || 0);
              const qty = Number(item.quantity || 1);
              const unitPrice = getItemEffectiveUnitPrice(item);
              const lineTotal = unitPrice * qty;
              const lineKey = getCartLineKey(item);
              return (
                <div
                  key={`${lineKey}_${idx}`}
                  className="rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2]/60 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-3 h-3 rounded-[3px] border flex items-center justify-center shrink-0 ${
                          item.isVeg === false ? 'border-red-600' : 'border-emerald-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.isVeg === false ? 'bg-red-600' : 'bg-emerald-600'
                          }`}
                        />
                      </span>
                      <span className="text-xs font-extrabold text-[#18181B] truncate">
                        {item.itemName || item.name}
                      </span>
                    </div>
                    {item.variantName && (
                      <div className="text-[11px] font-semibold text-[#52525B] mt-0.5">
                        Size: {item.variantName}
                      </div>
                    )}
                    {Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
                      <div className="text-[11px] text-[#747878] mt-0.5 truncate">
                        + {item.modifiers.map((m: any) => m.modifierName || m.name).join(', ')}
                      </div>
                    )}
                    {item.cookingInstruction && (
                      <div className="text-[11px] italic text-[#D33401] mt-0.5 truncate">
                        Note: “{item.cookingInstruction}”
                      </div>
                    )}
                    <div className="text-xs font-extrabold text-[#18181B] mt-1">
                      ₹{lineTotal.toFixed(0)}{' '}
                      <span className="text-[10.5px] font-medium text-[#747878]">
                        (₹{unitPrice.toFixed(0)} × {qty})
                      </span>
                    </div>
                  </div>

                  {/* >=36px accessible stepper */}
                  <div className="inline-flex items-center rounded-xl border border-[#D33401]/30 bg-white overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateCartItemQuantity(id, qty - 1, lineKey)}
                      aria-label={`Decrease quantity of ${item.itemName || item.name}`}
                      className="w-9 h-9 flex items-center justify-center text-[#D33401] hover:bg-[#FFF1EC] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-black text-[#18181B]">{qty}</span>
                    <button
                      type="button"
                      onClick={() => void updateCartItemQuantity(id, qty + 1, lineKey)}
                      aria-label={`Increase quantity of ${item.itemName || item.name}`}
                      className="w-9 h-9 flex items-center justify-center text-[#D33401] hover:bg-[#FFF1EC] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Footer */}
        {cartItems.length > 0 && (
          <div
            className="border-t border-[#EAE5DC] bg-white px-5 py-4 space-y-3"
            style={{ paddingBottom: 'max(16px, var(--safe-bottom, 16px))' }}
          >
            {!showNoteInput ? (
              <button
                type="button"
                onClick={() => setShowNoteInput(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#52525B] hover:text-[#D33401] cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5 text-[#D33401]" />
                <span>Add kitchen / cooking note (optional)</span>
              </button>
            ) : (
              <input
                type="text"
                maxLength={150}
                value={orderNotes}
                onChange={(e) => handleNotesChange(e.target.value)}
                placeholder="Kitchen note (e.g. less spicy, extra chutney)..."
                className="w-full h-9 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3 text-base sm:text-xs text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:bg-white focus:outline-none"
              />
            )}

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-sm font-black text-[#18181B]">
                <span>Items Total ({summary.itemCount})</span>
                <span>₹{summary.subTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/cart');
                }}
                className="px-4 py-3 rounded-xl border border-[#E0DDD8] text-xs font-extrabold text-[#18181B] hover:bg-[#FAF7F2] cursor-pointer"
              >
                View Cart
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate(isTableOrder ? '/checkout' : '/delivery');
                }}
                className="flex-1 py-3 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <span>{isTableOrder ? 'Proceed to Checkout' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
