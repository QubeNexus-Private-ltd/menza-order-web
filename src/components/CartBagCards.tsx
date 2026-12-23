import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Minus, Plus, ShoppingBag, Store, Trash2, Utensils } from 'lucide-react';
import { getCartLineKey, getItemEffectiveUnitPrice } from '@shared/cartUtils';
import * as api from '../services/api';

interface CartStorePillProps {
  itemCount: number;
  storeName: string;
  storeHomePath: string;
  onNavigate?: () => void;
  rightAction?: React.ReactNode;
}

/**
 * Shared store & item-count pill strip shown beneath the orange Your Bag header.
 */
export function CartStorePill({
  itemCount,
  storeName,
  storeHomePath,
  onNavigate,
  rightAction,
}: CartStorePillProps) {
  return (
    <div className="rounded-2xl bg-white border border-[#EFE7DF] shadow-[0_8px_22px_-14px_rgba(24,24,27,0.16)] px-2.5 py-2 flex items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FFF2EA] text-[#E85D04] text-xs font-extrabold shrink-0 tabular-nums">
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>
            {itemCount} {itemCount === 1 ? 'Item' : 'Items'}
          </span>
        </span>

        <span className="h-5 w-px bg-[#EFE7DF] shrink-0" aria-hidden="true" />

        <Link
          to={storeHomePath}
          onClick={onNavigate}
          className="min-w-0 flex-1 flex items-center justify-between gap-2 text-xs sm:text-[13px] font-bold text-[#18181B] hover:text-[#E85D04] no-underline transition-colors pr-1"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Store className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            <span className="truncate">{storeName || 'Menza Restaurant'}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
        </Link>
      </div>

      {rightAction}
    </div>
  );
}

interface CartBagItemCardProps {
  item: any;
  catalogItems?: any[];
  variant?: 'page' | 'drawer';
  failedImages: Record<string, boolean>;
  onImageError: (lineKey: string) => void;
  onUpdateQuantity: (itemId: number, nextQty: number, lineKey: string) => void;
}

/**
 * Shared warm-orange bag item card with large photo thumbnail, description,
 * warm rounded-full quantity stepper, and clear bold pricing.
 */
export function CartBagItemCard({
  item,
  catalogItems = [],
  variant = 'page',
  failedImages,
  onImageError,
  onUpdateQuantity,
}: CartBagItemCardProps) {
  const id = Number(item.itemId || item.id || 0);
  const qty = Number(item.quantity || 1);
  const unitPrice = getItemEffectiveUnitPrice(item);
  const lineTotal = unitPrice * qty;
  const lineKey = getCartLineKey(item);
  const catalogMatch = catalogItems.find((ci) => Number(ci?.itemId ?? ci?.id ?? 0) === id);

  const rawImg =
    item.imageUrl && item.imageUrl !== api.IMAGE_NOT_AVAILABLE
      ? item.imageUrl
      : catalogMatch?.imageUrl && catalogMatch.imageUrl !== api.IMAGE_NOT_AVAILABLE
      ? catalogMatch.imageUrl
      : '';
  const hasImg = Boolean(rawImg) && !failedImages[lineKey];
  const isVeg = api.normalizeItemVegFlag(item);
  const unitLabel = api.formatServingUnitLabel(item);
  const rawDescription = String(
    item.description || item.itemDescription || catalogMatch?.description || catalogMatch?.itemDescription || ''
  ).trim();

  const isDrawer = variant === 'drawer';

  return (
    <div
      className={`rounded-2xl bg-white border border-[#F0E9E2] shadow-[0_6px_20px_-14px_rgba(24,24,27,0.14)] flex items-stretch gap-3 sm:gap-3.5 ${
        isDrawer ? 'p-3' : 'p-3.5 sm:p-4'
      }`}
    >
      {/* Large Square Dish Image */}
      <div
        className={`relative rounded-2xl overflow-hidden bg-[#FAF7F2] border border-[#EFE7DF] shrink-0 ${
          isDrawer ? 'w-[78px] h-[78px]' : 'w-20 h-20 sm:w-24 sm:h-24'
        }`}
      >
        {hasImg ? (
          <img
            src={rawImg}
            alt={item.itemName || item.name || 'Dish'}
            onError={() => onImageError(lineKey)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#FFF4EC] via-[#FDF7F2] to-[#F6E8DD] flex items-center justify-center">
            <Utensils className="w-6 h-6 text-[#E85D04]/45" />
          </div>
        )}
      </div>

      {/* Right Content: Title, Description, Stepper & Clear Price */}
      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-start gap-2">
            <span
              className={`mt-1 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                isVeg ? 'border-emerald-600' : 'border-red-600'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isVeg ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              />
            </span>
            <h3
              className={`font-extrabold text-[#18181B] leading-snug line-clamp-1 ${
                isDrawer ? 'text-[14.5px]' : 'text-[15px] sm:text-base'
              }`}
            >
              {item.itemName || item.name}
            </h3>
          </div>

          {rawDescription ? (
            <p className="text-[11.5px] sm:text-xs text-[#71717A] line-clamp-1 pl-6">
              {rawDescription}
            </p>
          ) : unitLabel ? (
            <p className="text-[11.5px] sm:text-xs text-[#71717A] pl-6">
              ₹{unitPrice.toFixed(0)} / {unitLabel.toLowerCase()}
            </p>
          ) : null}

          {item.variantName && (
            <div className="text-[11px] font-semibold text-[#52525B] pl-6">
              Portion: <strong className="text-[#18181B]">{item.variantName}</strong>
            </div>
          )}
          {Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
            <div className="text-[11px] text-[#71717A] pl-6 line-clamp-1">
              + {item.modifiers.map((m: any) => m.modifierName || m.name).join(', ')}
            </div>
          )}
          {item.cookingInstruction && (
            <div className="text-[11px] italic text-[#E85D04] pl-6 truncate">
              Note: &ldquo;{item.cookingInstruction}&rdquo;
            </div>
          )}
        </div>

        {/* Stepper & Price Row */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center rounded-full bg-[#FFF4EC] border border-[#F7DEC9] px-1 h-8.5 gap-2">
            <button
              type="button"
              onClick={() => onUpdateQuantity(id, qty - 1, lineKey)}
              aria-label={qty === 1 ? `Remove ${item.itemName || item.name}` : `Decrease ${item.itemName || item.name}`}
              className="w-6.5 h-6.5 rounded-full bg-white text-[#E85D04] hover:bg-[#FFE6D6] flex items-center justify-center shadow-2xs cursor-pointer transition-colors"
            >
              {qty === 1 ? <Trash2 className="w-3 h-3" /> : <Minus className="w-3.5 h-3.5" />}
            </button>
            <span className="min-w-[16px] text-center text-xs sm:text-[13px] font-black text-[#18181B] tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQuantity(id, qty + 1, lineKey)}
              aria-label={`Increase ${item.itemName || item.name}`}
              className="w-6.5 h-6.5 rounded-full bg-white text-[#E85D04] hover:bg-[#FFE6D6] flex items-center justify-center shadow-2xs cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-right">
            <div
              className={`font-black text-[#18181B] tabular-nums leading-none ${
                isDrawer ? 'text-base' : 'text-[17px] sm:text-lg'
              }`}
            >
              ₹{lineTotal.toFixed(0)}
            </div>
            {qty > 1 && (
              <div className="text-[10px] font-medium text-[#71717A] tabular-nums mt-0.5">
                ₹{unitPrice.toFixed(0)} ea
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Decorative subtle platter/cloche outline SVG matching the warm orange gradient header.
 */
export function BagHeaderWatermark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 84"
      className="pointer-events-none absolute right-10 -bottom-2 h-20 w-28 text-white/15"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
    >
      <circle cx="60" cy="24" r="7" />
      <path d="M22 64c0-20 17-34 38-34s38 14 38 34" />
      <path d="M12 68h96" />
    </svg>
  );
}
