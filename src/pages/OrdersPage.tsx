import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  FileText,
  MessageSquare,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import * as api from '../services/api';
import OrderReviewModal, { OrderReviewData } from '../components/OrderReviewModal';
import { formatIstDateTime } from '../utils/dateTime';
import {
  getEffectiveOrderStatus,
  isCancelledStatus,
  isTerminalOrderStatus,
} from '@shared/orderStatus';

export default function OrdersPage() {
  const navigate = useNavigate();
  const {
    localOrders,
    activeOrder,
    refreshOrdersList,
    reorderItems,
    savedCustomer,
  } = useMarketplace();
  const [tab, setTab] = useState<'active' | 'past'>('active');
  const [refreshing, setRefreshing] = useState(false);
  const [reviewsByOrder, setReviewsByOrder] = useState<Record<number, OrderReviewData>>({});
  const [reviewModalOrder, setReviewModalOrder] = useState<any | null>(null);
  const [reviewModalInitialStar, setReviewModalInitialStar] = useState(0);

  useEffect(() => {
    void refreshOrdersList();
  }, [refreshOrdersList]);

  const combinedOrders = useMemo(() => {
    const map = new Map<number, any>();
    [...(activeOrder ? [activeOrder] : []), ...localOrders].forEach((o: any) => {
      const id = Number(o?.id || o?.orderId || 0);
      if (id && !map.has(id)) map.set(id, o);
    });
    return Array.from(map.values()).sort(
      (a, b) => Number(b.id || b.orderId || 0) - Number(a.id || a.orderId || 0)
    );
  }, [activeOrder, localOrders]);

  const activeList = useMemo(
    () => combinedOrders.filter((o) => !isTerminalOrderStatus(getEffectiveOrderStatus(o))),
    [combinedOrders]
  );

  const pastList = useMemo(
    () => combinedOrders.filter((o) => isTerminalOrderStatus(getEffectiveOrderStatus(o))),
    [combinedOrders]
  );

  // Load existing reviews for completed (non-cancelled) orders
  useEffect(() => {
    const eligible = pastList
      .filter((o) => !isCancelledStatus(getEffectiveOrderStatus(o)))
      .slice(0, 15);
    if (eligible.length === 0) return;
    let active = true;
    Promise.all(
      eligible.map(async (ord) => {
        const oid = Number(ord.id || ord.orderId || 0);
        if (!oid) return null;
        const rev = await api.getOrderReview(oid);
        return rev ? { oid, rev } : null;
      })
    ).then((results) => {
      if (!active) return;
      setReviewsByOrder((prev) => {
        const next = { ...prev };
        results.forEach((entry) => {
          if (entry) next[entry.oid] = entry.rev;
        });
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [pastList.map((o) => Number(o.id || o.orderId || 0)).join(',')]);

  useEffect(() => {
    if (activeList.length === 0 && pastList.length > 0) {
      setTab('past');
    }
  }, [activeList.length, pastList.length]);

  const visibleList = tab === 'active' ? activeList : pastList;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await refreshOrdersList();
    setRefreshing(false);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-28 md:pb-12 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-[#18181B]">Your Orders</h1>
          <p className="text-xs text-[#747878]">
            {savedCustomer?.mobileNumber
              ? `Showing orders linked to +91 ${savedCustomer.mobileNumber}`
              : 'Track live kitchen progress, download tax bills, or reorder in 1 tap'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!savedCustomer && (
            <Link
              to="/signin"
              state={{
                returnTo: '/orders',
                reason: 'Sign in with mobile OTP to sync your past and active orders.',
              }}
              className="px-3.5 py-2 rounded-xl border border-[#E0DDD8] bg-white text-xs font-bold text-[#18181B] hover:bg-[#FAF7F2] no-underline"
            >
              Sign In to Sync Orders
            </Link>
          )}
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E0DDD8] text-xs font-extrabold text-[#18181B] hover:bg-[#FAF7F2] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-[#EAE5DC]/70 p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
            tab === 'active' ? 'bg-white text-[#E85D04] shadow-2xs' : 'text-[#52525B]'
          }`}
        >
          Active ({activeList.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('past')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
            tab === 'past' ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#52525B]'
          }`}
        >
          Past Orders ({pastList.length})
        </button>
      </div>

      {visibleList.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#EAE5DC] p-10 text-center space-y-3">
          <Package className="w-10 h-10 text-[#E85D04] mx-auto" />
          <h2 className="text-base font-black text-[#18181B]">
            {tab === 'active' ? 'No Active Orders Right Now' : 'No Past Orders Found'}
          </h2>
          <p className="text-xs text-[#747878] max-w-sm mx-auto">
            Placed orders will appear here with live kitchen progress, GST invoices, and 1-tap reorder.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs font-extrabold shadow-xs"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Explore Restaurants</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleList.map((ord: any) => {
            const orderId = ord.id || ord.orderId;
            const status = getEffectiveOrderStatus(ord);
            const cancelled = isCancelledStatus(status);
            const items = Array.isArray(ord.items) ? ord.items : [];
            return (
              <article
                key={orderId}
                className="rounded-2xl bg-white border border-[#EAE5DC] p-4 sm:p-5 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-[#18181B]">
                        {ord.restaurantName || `Restaurant #${ord.restaurantId || ''}`}
                      </span>
                      <span className="text-xs font-bold text-[#747878]">Order #{orderId}</span>
                    </div>
                    <div className="text-[11px] text-[#747878] flex items-center gap-2 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>
                        {formatIstDateTime(ord.createdDateUtc || ord.createdAt, 'Recent Order')}
                      </span>
                      {ord.deliveryType && <span>• {ord.deliveryType}</span>}
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                      cancelled
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : isTerminalOrderStatus(status)
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {status}
                  </span>
                </div>

                {items.length > 0 && (
                  <p className="text-xs text-[#3F3F46] line-clamp-2">
                    {items
                      .map((it: any) => `${it.quantity || 1}× ${it.itemName || it.name}`)
                      .join(', ')}
                  </p>
                )}

                {isTerminalOrderStatus(status) && !cancelled && (() => {
                  const existingReview = reviewsByOrder[Number(orderId)];
                  if (existingReview) {
                    return (
                      <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 font-extrabold text-[#18181B]">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>You rated {existingReview.overallRating}/5</span>
                            {existingReview.comment && (
                              <span className="font-medium text-[#747878] truncate max-w-[180px]">
                                · &ldquo;{existingReview.comment}&rdquo;
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewModalInitialStar(existingReview.overallRating);
                              setReviewModalOrder(ord);
                            }}
                            className="text-[11px] font-extrabold text-[#E85D04] hover:underline cursor-pointer shrink-0"
                          >
                            View / Edit
                          </button>
                        </div>
                        {existingReview.ownerReply && (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[11px] text-emerald-900 flex items-start gap-1.5">
                            <MessageSquare className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5" />
                            <span>
                              <strong>Restaurant:</strong> {existingReview.ownerReply}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div className="rounded-xl bg-[#FFF8F2] border border-[#F6DFC9] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#3F3F46]">
                        <span>Rate this order:</span>
                        <div className="inline-flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              aria-label={`Rate ${star} stars`}
                              onClick={() => {
                                setReviewModalInitialStar(star);
                                setReviewModalOrder(ord);
                              }}
                              className="cursor-pointer hover:scale-110 transition-transform p-0.5"
                            >
                              <Star className="w-4 h-4 text-amber-400 hover:fill-amber-400" />
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewModalInitialStar(0);
                          setReviewModalOrder(ord);
                        }}
                        className="text-[11px] font-extrabold text-[#E85D04] hover:underline cursor-pointer"
                      >
                        Write Feedback
                      </button>
                    </div>
                  );
                })()}

                <div className="pt-3 border-t border-[#F2EEE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-sm font-black text-[#18181B] tabular-nums">
                    Total: ₹
                    {(() => {
                      const explicitTotal = Number(ord.totalAmount ?? ord.TotalAmount ?? 0);
                      if (explicitTotal > 0) return explicitTotal;
                      const base = Number(ord.orderAmount || ord.subTotal || ord.itemTotal || 0);
                      const itemsSum = items.reduce(
                        (acc: number, it: any) =>
                          acc +
                          Number(
                            it.totalAmount ??
                              Number(it.amount ?? it.unitPrice ?? it.price ?? 0) *
                                Number(it.quantity || 1)
                          ),
                        0
                      );
                      const sub = base > 0 ? base : itemsSum;
                      const tax = Number(
                        ord.taxAmount ?? Number(ord.cgstAmount || ord.cgst || 0) + Number(ord.sgstAmount || ord.sgst || 0)
                      );
                      const delivery = Number(ord.deliveryFee || 0) + Number(ord.deliveryGstAmount || 0);
                      const discount = Number(ord.discountAmount || 0);
                      return Math.max(0, sub - discount + tax + delivery);
                    })().toFixed(2)}
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                    {items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void reorderItems(ord)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E85D04]/40 text-xs font-extrabold text-[#E85D04] hover:bg-[#FFF4EC] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Buy Again</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/bill/${orderId}`)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E0DDD8] text-xs font-bold text-[#18181B] hover:bg-[#FAF7F2] cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(`/track/${orderId}`)}
                      className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                    >
                      <span>{isTerminalOrderStatus(status) ? 'View Summary' : 'Track Live'}</span>
                      {isTerminalOrderStatus(status) ? (
                        <ExternalLink className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <OrderReviewModal
        open={Boolean(reviewModalOrder)}
        onClose={() => setReviewModalOrder(null)}
        order={reviewModalOrder}
        initialStar={reviewModalInitialStar}
        existingReview={
          reviewModalOrder
            ? reviewsByOrder[Number(reviewModalOrder.id || reviewModalOrder.orderId || 0)] || null
            : null
        }
        customerPhone={savedCustomer?.mobileNumber}
        customerName={savedCustomer?.name}
        onSubmitted={(saved) => {
          const oid = Number(saved?.orderId || reviewModalOrder?.id || reviewModalOrder?.orderId || 0);
          if (oid) {
            setReviewsByOrder((prev) => ({ ...prev, [oid]: saved }));
          }
        }}
      />
    </div>
  );
}
