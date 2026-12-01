import React from 'react';
import { AlertTriangle, ShoppingBag, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

export default function ReplaceCartModal() {
  const { replaceCartConflict, confirmReplaceCart, dismissReplaceCart } = useMarketplace();
  if (!replaceCartConflict) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissReplaceCart();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Replace cart items confirmation"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E7E1DA] shadow-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#18181B]">Replace cart item?</h3>
              <p className="text-xs text-[#747878] mt-0.5">Single-restaurant cart policy</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissReplaceCart}
            aria-label="Close"
            className="p-1.5 rounded-full text-[#747878] hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#3F3F46] leading-relaxed">
          Your cart currently contains dishes from{' '}
          <strong className="text-[#18181B]">{replaceCartConflict.existingRestaurantName}</strong>.
          Do you want to discard that selection and add dishes from{' '}
          <strong className="text-[#D33401]">
            {replaceCartConflict.pendingAddition.targetRestaurantName}
          </strong>
          ?
        </p>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={dismissReplaceCart}
            className="flex-1 py-2.5 rounded-xl border border-[#E0DDD8] text-xs font-extrabold text-[#3F3F46] hover:bg-zinc-50 cursor-pointer"
          >
            Keep Existing Cart
          </button>
          <button
            type="button"
            onClick={() => void confirmReplaceCart()}
            className="flex-1 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Replace Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
}
