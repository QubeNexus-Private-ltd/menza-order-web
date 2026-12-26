import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, Star, X } from 'lucide-react';
import * as api from '../services/api';

const POSITIVE_TAGS = ['Tasty Food', 'Fresh & Hot', 'Fast Pickup', 'Great Packaging', 'Value for Money', 'Friendly Staff'];
const NEGATIVE_TAGS = ['Cold Food', 'Delayed Order', 'Packaging Issue', 'Missing Item', 'Portion Size', 'Needs More Flavour'];

export interface OrderReviewItemInput {
  itemId: number;
  itemName: string;
  rating: number;
  comment: string;
}

export interface OrderReviewData {
  id?: number;
  orderId: number;
  overallRating: number;
  foodQualityRating?: number | null;
  serviceOrPackagingRating?: number | null;
  deliverySpeedRating?: number | null;
  tags?: string[];
  comment?: string | null;
  ownerReply?: string | null;
  ownerRepliedAtUtc?: string | null;
  itemRatings?: Array<{ itemId: number; itemName?: string; rating: number; comment?: string }>;
}

interface OrderReviewModalProps {
  open: boolean;
  onClose: () => void;
  order: any;
  initialStar?: number;
  existingReview?: OrderReviewData | null;
  customerPhone?: string;
  customerName?: string;
  onSubmitted: (review: OrderReviewData) => void;
}

function StarPicker({
  value,
  onChange,
  size = 'md',
}: {
  value: number;
  onChange: (n: number) => void;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconCls = size === 'lg' ? 'w-8 h-8' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`Rate ${n} stars`}
          className="cursor-pointer transition-transform hover:scale-110 p-0.5"
        >
          <Star
            className={`${iconCls} ${
              n <= value ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export default function OrderReviewModal({
  open,
  onClose,
  order,
  initialStar = 0,
  existingReview,
  customerPhone,
  customerName,
  onSubmitted,
}: OrderReviewModalProps) {
  const orderId = Number(order?.id || order?.orderId || 0);
  const orderTypeId = Number(order?.orderTypeId || 1);
  const isDelivery = orderTypeId === 3 || Boolean(order?.isHomeDelivery);
  const isSelfPickup = orderTypeId === 2;
  const orderItems: any[] = Array.isArray(order?.items) ? order.items : [];

  const [overallRating, setOverallRating] = useState(0);
  const [foodQualityRating, setFoodQualityRating] = useState(0);
  const [serviceOrPackagingRating, setServiceOrPackagingRating] = useState(0);
  const [deliverySpeedRating, setDeliverySpeedRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [itemRatings, setItemRatings] = useState<Record<number, { rating: number; comment: string }>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (existingReview) {
      setOverallRating(existingReview.overallRating || 0);
      setFoodQualityRating(existingReview.foodQualityRating || 0);
      setServiceOrPackagingRating(existingReview.serviceOrPackagingRating || 0);
      setDeliverySpeedRating(existingReview.deliverySpeedRating || 0);
      setSelectedTags(Array.isArray(existingReview.tags) ? existingReview.tags : []);
      setComment(existingReview.comment || '');
      const map: Record<number, { rating: number; comment: string }> = {};
      (existingReview.itemRatings || []).forEach((ir) => {
        map[Number(ir.itemId)] = { rating: ir.rating || 0, comment: ir.comment || '' };
      });
      setItemRatings(map);
    } else {
      setOverallRating(initialStar || 0);
      setFoodQualityRating(0);
      setServiceOrPackagingRating(0);
      setDeliverySpeedRating(0);
      setSelectedTags([]);
      setComment('');
      setItemRatings({});
    }
  }, [open, existingReview, initialStar, orderId]);

  if (!open || !orderId) return null;

  const suggestedTags = overallRating >= 4 ? POSITIVE_TAGS : overallRating > 0 ? NEGATIVE_TAGS : POSITIVE_TAGS;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (overallRating < 1 || overallRating > 5) {
      setError('Please select an overall star rating (1 to 5).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        overallRating,
        foodQualityRating: foodQualityRating > 0 ? foodQualityRating : null,
        serviceOrPackagingRating: serviceOrPackagingRating > 0 ? serviceOrPackagingRating : null,
        deliverySpeedRating: isDelivery && deliverySpeedRating > 0 ? deliverySpeedRating : null,
        customerName: customerName || order?.customerName || undefined,
        customerPhone: customerPhone || order?.customerPhone || order?.mobileNumber || undefined,
        tags: selectedTags,
        comment: comment.trim() || null,
        itemRatings: orderItems
          .map((it) => {
            const itemId = Number(it.itemId || it.id || 0);
            const entry = itemRatings[itemId];
            if (!itemId || !entry || entry.rating <= 0) return null;
            return {
              itemId,
              itemName: it.itemName || it.name || `Item #${itemId}`,
              rating: entry.rating,
              comment: entry.comment?.trim() || null,
            };
          })
          .filter(Boolean),
      };

      const saved = await api.submitOrderReview(orderId, payload);
      onSubmitted(saved);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Unable to submit feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92dvh] overflow-y-auto shadow-2xl border border-[#EAE5DC]">
        <div className="sticky top-0 bg-white px-5 py-4 border-b border-[#F2EEE8] flex items-center justify-between rounded-t-3xl z-10">
          <div>
            <h2 className="text-base font-black text-[#18181B]">
              {existingReview ? 'Update Your Feedback' : 'Rate Your Order'}
            </h2>
            <p className="text-xs text-[#747878]">
              Order #{orderId} · {order?.restaurantName || 'Restaurant'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#FAF7F2] flex items-center justify-center text-[#52525B] hover:text-[#18181B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Overall Stars */}
          <div className="text-center space-y-2 py-2 bg-[#FAF7F2] rounded-2xl border border-[#EAE5DC]">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              How was your experience?
            </p>
            <StarPicker value={overallRating} onChange={setOverallRating} size="lg" />
            <p className="text-xs font-bold text-[#E85D04]">
              {overallRating === 5
                ? 'Loved it!'
                : overallRating === 4
                ? 'Really good'
                : overallRating === 3
                ? 'It was okay'
                : overallRating === 2
                ? 'Needs improvement'
                : overallRating === 1
                ? 'Very disappointed'
                : 'Tap a star to rate'}
            </p>
          </div>

          {/* Existing Owner Reply */}
          {existingReview?.ownerReply && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold text-emerald-800">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Restaurant Reply</span>
              </div>
              <p className="text-emerald-900">{existingReview.ownerReply}</p>
            </div>
          )}

          {/* Quick Tags */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[#18181B]">What stood out? (Optional)</p>
            <div className="flex flex-wrap gap-2">
              {suggestedTags.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-[#E85D04] text-white border-[#E85D04]'
                        : 'bg-white text-[#52525B] border-[#E0DDD8] hover:border-[#E85D04]/50'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratings */}
          <div className="space-y-2.5 bg-[#FAF7F2]/60 rounded-2xl p-3.5 border border-[#F2EEE8]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#3F3F46]">Food Taste &amp; Quality</span>
              <StarPicker value={foodQualityRating} onChange={setFoodQualityRating} size="sm" />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#3F3F46]">
                {isDelivery || isSelfPickup ? 'Packaging & Hygiene' : 'Service & Ambience'}
              </span>
              <StarPicker value={serviceOrPackagingRating} onChange={setServiceOrPackagingRating} size="sm" />
            </div>
            {isDelivery && (
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#3F3F46]">Delivery Speed</span>
                <StarPicker value={deliverySpeedRating} onChange={setDeliverySpeedRating} size="sm" />
              </div>
            )}
          </div>

          {/* Per-item ratings */}
          {orderItems.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-extrabold text-[#18181B]">Rate individual dishes (Optional)</p>
              <div className="space-y-2">
                {orderItems.map((it) => {
                  const itemId = Number(it.itemId || it.id || 0);
                  if (!itemId) return null;
                  const entry = itemRatings[itemId] || { rating: 0, comment: '' };
                  return (
                    <div
                      key={itemId}
                      className="rounded-xl border border-[#EAE5DC] p-3 space-y-2 bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#18181B] truncate">
                          {it.quantity || 1}× {it.itemName || it.name}
                        </span>
                        <StarPicker
                          size="sm"
                          value={entry.rating}
                          onChange={(r) =>
                            setItemRatings((prev) => ({
                              ...prev,
                              [itemId]: { ...entry, rating: r },
                            }))
                          }
                        />
                      </div>
                      {entry.rating > 0 && (
                        <input
                          type="text"
                          value={entry.comment}
                          onChange={(e) =>
                            setItemRatings((prev) => ({
                              ...prev,
                              [itemId]: { ...entry, comment: e.target.value },
                            }))
                          }
                          placeholder="Short note about this dish (optional)"
                          maxLength={300}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#E0DDD8] focus:outline-none focus:border-[#E85D04]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Comment */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#18181B] block">
              Additional Comments (Optional)
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Share what you liked or how the restaurant can improve..."
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#E0DDD8] focus:outline-none focus:border-[#E85D04] resize-none"
            />
          </div>

          {error && (
            <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || overallRating === 0}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Submitting...' : existingReview ? 'Save Updated Feedback' : 'Submit Feedback'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
