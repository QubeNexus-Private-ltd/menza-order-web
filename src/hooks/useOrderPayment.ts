import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../services/api';
import { openRazorpayCheckout } from '../services/razorpayPayment';
import { useMarketplace } from '../context/MarketplaceContext';
import { getStoreClosedMessage, isStoreAcceptingOrders } from '@shared/storeStatusUtils';

export interface ExecuteOrderPaymentParams {
  orderPayload: Record<string, any>;
  paymentMethod: 'ONLINE' | 'COUNTER';
  hasRazorpay: boolean;
  restaurantId: number;
  restaurantName?: string;
  razorpayKeyId?: string;
  grandTotal: number;
  cleanName: string;
  cleanPhone: string;
  orderTypeId: number;
  isTableOrder: boolean;
  tableId?: any;
  remarks: string;
}

/**
 * Shared checkout payment execution hook handling Counter/COD, Razorpay modal + verification,
 * and Cashfree Web SDK v3 redirect with crash-recovery local storage keys.
 */
export function useOrderPayment() {
  const navigate = useNavigate();
  const { clearCart, setActiveOrderState, showToast, refreshStoreOperatingStatus } = useMarketplace();
  const [submitting, setSubmitting] = useState(false);

  const executeOrderPayment = async ({
    orderPayload,
    paymentMethod,
    hasRazorpay,
    restaurantId,
    restaurantName,
    razorpayKeyId,
    grandTotal,
    cleanName,
    cleanPhone,
    orderTypeId,
    isTableOrder,
    tableId,
    remarks,
  }: ExecuteOrderPaymentParams) => {
    setSubmitting(true);
    try {
      // One-shot server check at submit time (no polling) so we never charge a customer for a closed store
      const latestStatus = await refreshStoreOperatingStatus(restaurantId, { silent: true });
      if (latestStatus && !isStoreAcceptingOrders(latestStatus)) {
        throw new Error(getStoreClosedMessage(latestStatus));
      }

      // Branch 1: Counter / COD Checkout
      if (paymentMethod === 'COUNTER') {
        const res = await api.placeOrder({
          ...orderPayload,
          paymentMode: orderTypeId === 3 ? 'CASH_ON_DELIVERY' : 'COUNTER_CASH',
          paymentStatus: 'Pending',
          orderStatus: 'Placed',
          requiresCashierConfirmation: true,
        });
        const placed = res?.data || res;
        const placedId = placed?.id || placed?.orderId;
        setActiveOrderState(placed);
        try {
          sessionStorage.removeItem('menza_order_remarks');
        } catch {}
        navigate(placedId ? `/track/${placedId}` : '/orders', { replace: true });
        showToast(`Order #${placedId || ''} placed successfully!`, 'success');
        void clearCart();
        return;
      }

      // Branch 2: Online Payment (Razorpay preferred if configured, else Cashfree JS SDK)
      if (hasRazorpay) {
        // Initiate Razorpay order first — do NOT create a food order until payment is verified PAID.
        const rzpInit = await api.initiateRazorpayCheckout({
          restaurantId,
          amount: grandTotal,
          customerName: cleanName,
          customerPhone: cleanPhone,
          tableNumber: isTableOrder ? String(tableId || '') : '',
          orderNotes: remarks.trim(),
        });
        const rzpOrderId = rzpInit?.orderId || rzpInit?.data?.orderId || rzpInit?.razorpayOrderId;
        const rzpKey = rzpInit?.key || rzpInit?.keyId || razorpayKeyId;
        if (!rzpOrderId || !rzpKey) {
          throw new Error('Online payment gateway is currently unavailable. Please try again later.');
        }

        try {
          localStorage.setItem(
            `pending_rzp_order_${rzpOrderId}`,
            JSON.stringify({
              razorpayOrderId: rzpOrderId,
              orderPayload: { ...orderPayload, paymentMode: 'RAZORPAY' },
            })
          );
        } catch {}

        const rzpRes = await openRazorpayCheckout({
          key: rzpKey,
          amountPaise: Math.round(grandTotal * 100),
          name: restaurantName || 'MenzaOrder',
          description: `Order at ${restaurantName || 'Restaurant'}`,
          orderId: rzpOrderId,
          prefill: { name: cleanName, contact: cleanPhone },
          themeColor: '#E85D04',
        });

        await api.verifyRazorpayPayment({
          orderId: rzpRes.razorpay_order_id,
          restaurantId,
          razorpayPaymentId: rzpRes.razorpay_payment_id,
          razorpaySignature: rzpRes.razorpay_signature,
        });

        const placed = await api.placeOrder({
          ...orderPayload,
          paymentMode: 'RAZORPAY',
          paymentStatus: 'Paid',
          orderStatus: 'Confirmed',
          paymentOrderId: rzpRes.razorpay_order_id,
          razorpayOrderId: rzpRes.razorpay_order_id,
          razorpayPaymentId: rzpRes.razorpay_payment_id,
          razorpayAccountId: rzpInit?.razorpayAccountId || undefined,
        });
        const finalOrder = placed?.data || placed;
        try {
          localStorage.removeItem(`pending_rzp_order_${rzpOrderId}`);
        } catch {}

        const placedId = finalOrder?.id || finalOrder?.orderId;
        setActiveOrderState({
          ...finalOrder,
          paymentMode: finalOrder?.paymentMode || 'RAZORPAY',
          paymentStatus: 'Paid',
        });
        try {
          sessionStorage.removeItem('menza_order_remarks');
        } catch {}
        navigate(placedId ? `/track/${placedId}` : '/orders', { replace: true });
        showToast(
          orderTypeId === 1
            ? `Payment verified! Order #${placedId || ''} placed and awaiting restaurant confirmation.`
            : `Payment verified! Order #${placedId || ''} sent to kitchen.`,
          'success'
        );
        void clearCart();
        return;
      }

      // Cashfree Web SDK v3 redirect checkout
      const cfInit = await api.initiateCashfreeCheckout({
        restaurantId,
        amount: grandTotal,
        customerName: cleanName,
        customerPhone: cleanPhone,
        returnUrl: `${window.location.origin}/?cf_order_id={order_id}`,
      });
      const sessionId =
        cfInit?.paymentSessionId || cfInit?.payment_session_id || cfInit?.data?.payment_session_id;
      const cfOrderId = cfInit?.orderId || cfInit?.cfOrderId || cfInit?.data?.order_id;
      if (!sessionId || !cfOrderId) {
        throw new Error('Unable to initiate Cashfree checkout session.');
      }

      try {
        const serialized = JSON.stringify({ ...orderPayload, cashfreeOrderId: cfOrderId });
        sessionStorage.setItem(`pending_cf_order_${cfOrderId}`, serialized);
        localStorage.setItem(`pending_cf_order_${cfOrderId}`, serialized);
        localStorage.setItem('pending_cf_order_latest', serialized);
      } catch {}

      if (typeof (window as any).Cashfree === 'function') {
        const cashfree = (window as any).Cashfree({ mode: 'production' });
        await cashfree.checkout({
          paymentSessionId: sessionId,
          redirectTarget: '_self',
        });
      } else if (cfInit?.paymentLink) {
        window.location.href = cfInit.paymentLink;
      } else {
        throw new Error('Cashfree SDK unavailable. Try Pay at Counter or reload page.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return {
    submitting,
    executeOrderPayment,
  };
}
