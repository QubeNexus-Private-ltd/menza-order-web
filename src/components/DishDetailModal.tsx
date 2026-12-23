import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Minus, Plus, Utensils, X } from 'lucide-react';
import { MenuItem } from '../types';
import * as api from '../services/api';

interface DishDetailModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (payload: {
    item: MenuItem;
    quantity: number;
    variant?: any;
    modifiers?: any[];
    cookingInstruction?: string;
  }) => Promise<void> | void;
}

export default function DishDetailModal({ item, onClose, onAdd }: DishDetailModalProps) {
  const variants = useMemo(
    () => (Array.isArray(item?.variants) ? item!.variants : []),
    [item]
  );
  const modifiers = useMemo(
    () => (Array.isArray(item?.modifiers) ? item!.modifiers : []),
    [item]
  );

  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<any[]>([]);
  const [cookingInstruction, setCookingInstruction] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!item) return;
    setSelectedVariant(variants[0] || null);
    setSelectedModifiers([]);
    setCookingInstruction('');
    setQuantity(1);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, variants, onClose]);

  if (!item) return null;

  const basePrice =
    selectedVariant?.price !== undefined
      ? Number(selectedVariant.price)
      : Number(item.price ?? item.amount ?? item.unitPrice ?? 0);
  const modsSum = selectedModifiers.reduce(
    (s, m) => s + Number(m?.extraPrice ?? m?.price ?? 0),
    0
  );
  const unitPrice = Math.max(0, basePrice + modsSum);
  const totalPrice = unitPrice * quantity;
  const imgUrl = item.imageUrl && item.imageUrl !== api.IMAGE_NOT_AVAILABLE ? item.imageUrl : '';
  const prepTime = String(item.preparationTime || '').trim();

  const toggleModifier = (mod: any) => {
    const key = String(mod.modifierId ?? mod.id ?? mod.modifierName ?? mod.name);
    setSelectedModifiers((prev) => {
      const exists = prev.some(
        (m) => String(m.modifierId ?? m.id ?? m.modifierName ?? m.name) === key
      );
      return exists
        ? prev.filter((m) => String(m.modifierId ?? m.id ?? m.modifierName ?? m.name) !== key)
        : [...prev, mod];
    });
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onAdd({
        item,
        quantity,
        variant: selectedVariant || undefined,
        modifiers: selectedModifiers,
        cookingInstruction: cookingInstruction.trim() || undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Customize ${item.itemName || item.name}`}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#EAE5DC] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header image or clean title bar */}
        <div className="relative">
          {imgUrl ? (
            <div className="h-44 w-full bg-[#FAF7F2] overflow-hidden">
              <img
                src={imgUrl}
                alt={item.itemName || item.name || 'Dish photo'}
                className="w-full h-full object-cover"
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish customization"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 shadow-md border border-[#EAE5DC] flex items-center justify-center text-[#18181B] hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center ${
                  item.isVeg === false ? 'border-red-600' : 'border-emerald-600'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    item.isVeg === false ? 'bg-red-600' : 'bg-emerald-600'
                  }`}
                />
              </span>
              {prepTime && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#747878] bg-[#FAF7F2] px-2 py-0.5 rounded-full border border-[#EAE5DC]">
                  <Clock className="w-3 h-3 text-[#E85D04]" />
                  {prepTime}
                </span>
              )}
              {api.formatServingUnitLabel(item) && (
                <span className="inline-flex items-center text-[11px] font-bold text-[#747878] bg-[#FAF7F2] px-2 py-0.5 rounded-full border border-[#EAE5DC]">
                  {api.formatServingUnitLabel(item)}
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-[#18181B]">
              {item.itemName || item.name}
            </h2>
            {item.description && (
              <p className="text-xs text-[#52525B] mt-1 leading-relaxed">{item.description}</p>
            )}
          </div>

          {/* Variants */}
          {variants.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
                Choose Portion / Variant
              </h3>
              <div className="space-y-1.5">
                {variants.map((v: any, idx: number) => {
                  const vId = v.id ?? v.variantId ?? idx;
                  const active = (selectedVariant?.id ?? selectedVariant?.variantId ?? 0) === vId;
                  return (
                    <button
                      key={vId}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#E85D04] bg-[#FFF4EC]/70'
                          : 'border-[#EAE5DC] bg-white hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#18181B]">
                        {v.name || v.variantName || `Option ${idx + 1}`}
                      </span>
                      <span className="text-xs font-black text-[#18181B]">
                        ₹{Number(v.price ?? basePrice).toFixed(0)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Modifiers */}
          {modifiers.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
                Optional Add-ons
              </h3>
              <div className="space-y-1.5">
                {modifiers.map((mod: any, idx: number) => {
                  const key = String(mod.modifierId ?? mod.id ?? mod.modifierName ?? mod.name ?? idx);
                  const checked = selectedModifiers.some(
                    (m) => String(m.modifierId ?? m.id ?? m.modifierName ?? m.name) === key
                  );
                  const extra = Number(mod.extraPrice ?? mod.price ?? 0);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleModifier(mod)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        checked
                          ? 'border-[#E85D04] bg-[#FFF4EC]/60'
                          : 'border-[#EAE5DC] bg-white hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#18181B]">
                        {mod.modifierName || mod.name}
                      </span>
                      <span className="text-xs font-extrabold text-[#52525B]">
                        {extra > 0 ? `+₹${extra.toFixed(0)}` : 'Free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kitchen Note */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#52525B] mb-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#E85D04]" />
              <span>Special Kitchen Instructions (Optional)</span>
            </label>
            <textarea
              rows={2}
              maxLength={140}
              value={cookingInstruction}
              onChange={(e) => setCookingInstruction(e.target.value)}
              placeholder="e.g. Less spicy, no onion/garlic, pack chutney separately..."
              className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3.5 py-2.5 text-base sm:text-xs text-[#18181B] placeholder:text-[#747878] focus:border-[#E85D04] focus:bg-white focus:outline-none resize-none"
            />
          </div>
        </div>

        {/* Sticky Add-to-Cart Footer */}
        <div
          className="border-t border-[#EAE5DC] bg-white px-5 py-3.5 flex items-center gap-3"
          style={{ paddingBottom: 'max(14px, var(--safe-bottom, 14px))' }}
        >
          <div className="inline-flex items-center rounded-xl border border-[#E0DDD8] bg-[#FAF7F2]">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-10 h-10 flex items-center justify-center text-[#18181B] hover:text-[#E85D04] cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center text-sm font-black text-[#18181B]">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Increase quantity"
              className="w-10 h-10 flex items-center justify-center text-[#18181B] hover:text-[#E85D04] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="flex-1 h-11 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
          >
            Add Item — ₹{totalPrice.toFixed(0)}
          </button>
        </div>
      </div>
    </div>
  );
}
