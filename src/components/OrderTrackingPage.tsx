import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChefHat,
  CheckCircle2,
  Clock,
  UtensilsCrossed,
  MapPin,
  Phone,
  RefreshCw,
  Share2,
  AlertCircle,
  IndianRupee,
  ReceiptText,
  Sparkles,
  CreditCard,
  Hash,
  Store,
  Check,
  ChevronRight,
  ShoppingBag,
  Printer,
  Download,
  Calendar,
  User,
  ShieldCheck,
  MessageCircle,
  Flame,
  ArrowRight,
  FileText,
  BadgeCheck,
  ExternalLink,
  Copy,
  ArrowLeft,
  Bike,
  Star,
  MessageSquare,
  X,
  Send,
  Eye,
  Info,
  QrCode,
  Building2,
  CheckCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import * as api from '../services/api';
import * as signalrService from '../services/signalr';
import { OrderWhatsAppService } from '../services/whatsAppService';
import OrderReviewModal, { OrderReviewData } from './OrderReviewModal';
import { formatIstDateTime } from '../utils/dateTime';
import { Order, OrderItem } from '../types';
import { ENV } from '../config/env';

export interface OrderTrackingPageProps {
  orderId: string | number;
  onExploreMenu?: (restaurantId: number, tableId?: number | null) => void;
  onScanQr?: () => void;
  initialOrder?: Order | null;
  initialTab?: 'receipt' | 'tracker';
}

// Convert numbers to Indian Currency Words (e.g., "Six Hundred One Rupees Only")
function numberToWordsINR(amount: number): string {
  const n = Math.round(amount);
  if (n <= 0) return 'Zero Rupees Only';

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertChunk(num: number): string {
    let str = '';
    if (num >= 100) {
      str += units[Math.floor(num / 100)] + ' Hundred ';
      num %= 100;
    }
    if (num >= 20) {
      str += tens[Math.floor(num / 10)] + ' ';
      num %= 10;
    }
    if (num > 0) {
      str += units[num] + ' ';
    }
    return str.trim();
  }

  let result = '';
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const remainder = n % 1000;

  if (crore > 0) result += convertChunk(crore) + ' Crore ';
  if (lakh > 0) result += convertChunk(lakh) + ' Lakh ';
  if (thousand > 0) result += convertChunk(thousand) + ' Thousand ';
  if (remainder > 0) result += convertChunk(remainder) + ' ';

  return result.trim() + ' Rupees Only';
}

// Stage progress normalizer (6 steps 0..5 for Home Delivery; 5 steps 0..4 for Self-Pickup / Dine-In)
function getStepperStage(
  orderStatus?: string | null,
  kitchenStatus?: string | null,
  isHomeDelivery = false,
  isSelfPickup = false
): number {
  const os = String(orderStatus || '').toUpperCase().trim();
  const ks = String(kitchenStatus || '').toUpperCase().trim();

  if (os === 'CANCELLED' || os === 'CANCELED' || os === 'REJECTED') {
    return -1;
  }

  if (os === 'DELIVERYFAILED' || os === 'DELIVERY_FAILED' || os === 'FAILED_DELIVERY') {
    return -2;
  }

  // For Home Delivery & Self-Pickup, never let a Dine-In kitchen status ("SERVED") jump straight to Delivered/Picked Up.
  if (isHomeDelivery) {
    if (os === 'SETTLED' || os === 'COMPLETED' || os === 'DELIVERED') {
      return 5;
    }
    if (os === 'OUTFORDELIVERY' || os === 'OUT_FOR_DELIVERY' || os === 'DISPATCHED') {
      return 4;
    }
    if (os === 'READY' || os === 'SERVED' || ks === 'READY' || ks === 'SERVED') {
      return 3;
    }
  } else if (
    os === 'SETTLED' ||
    os === 'COMPLETED' ||
    os === 'PICKEDUP' ||
    os === 'PICKED_UP' ||
    (!isSelfPickup && (os === 'SERVED' || os === 'DELIVERED' || ks === 'SERVED' || ks === 'COMPLETED'))
  ) {
    return 4;
  }

  if (os === 'OUTFORDELIVERY' || os === 'OUT_FOR_DELIVERY' || os === 'DISPATCHED') {
    return isHomeDelivery ? 4 : 3;
  }

  if (os === 'READY' || (isSelfPickup && os === 'SERVED') || ks === 'READY' || (isSelfPickup && ks === 'SERVED')) {
    return 3;
  }

  if (
    os === 'PREPARING' ||
    os === 'IN_KITCHEN' ||
    ks === 'PREPARING' ||
    ks === 'IN-PREPARATION' ||
    ks === 'IN_PREPARATION' ||
    ks === 'COOKING' ||
    ks === 'RECEIVED'
  ) {
    return 2;
  }

  if (os === 'CONFIRMED' || os === 'ACCEPTED' || ks === 'CONFIRMED') {
    return 1;
  }

  return 0;
}

// 6-step timeline for Home Delivery; 5-step timeline for Self-Pickup / Dine-In
function getTimelineSteps(isHomeDelivery: boolean, isSelfPickup: boolean) {
  if (isHomeDelivery) {
    return [
      { id: 0, title: 'Placed', subtitle: 'Order received', icon: Clock },
      { id: 1, title: 'Confirmed', subtitle: 'Kitchen accepted', icon: CheckCircle2 },
      { id: 2, title: 'Preparing', subtitle: 'Chef cooking', icon: Flame },
      { id: 3, title: 'Ready', subtitle: 'Packed for dispatch', icon: ShoppingBag },
      { id: 4, title: 'Out for Delivery', subtitle: 'On the way to you', icon: Bike },
      { id: 5, title: 'Delivered', subtitle: 'Delivered to door', icon: Check },
    ];
  }
  if (isSelfPickup) {
    return [
      { id: 0, title: 'Placed', subtitle: 'Order received', icon: Clock },
      { id: 1, title: 'Confirmed', subtitle: 'Kitchen accepted', icon: CheckCircle2 },
      { id: 2, title: 'Preparing', subtitle: 'Chef cooking', icon: Flame },
      { id: 3, title: 'Ready', subtitle: 'Ready at counter', icon: ShoppingBag },
      { id: 4, title: 'Picked Up', subtitle: 'Collected & completed', icon: Check },
    ];
  }
  return [
    { id: 0, title: 'Placed', subtitle: 'Ticket generated', icon: Clock },
    { id: 1, title: 'Confirmed', subtitle: 'Kitchen accepted', icon: CheckCircle2 },
    { id: 2, title: 'In Kitchen', subtitle: 'Cooking fresh', icon: Flame },
    { id: 3, title: 'Food Ready', subtitle: 'Plated to serve', icon: Sparkles },
    { id: 4, title: 'Served', subtitle: 'Settled & completed', icon: Check },
  ];
}

// Rich Sample Demo Order for Instantaneous Review
const DEMO_ORDER: Order = {
  id: 1048,
  orderId: 1048,
  restaurantId: 1,
  restaurantName: 'MENZA GOURMET BISTRO & RESTAURANT PRIVATE LIMITED',
  address: 'Plot No. 128, 100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka - 560038',
  gstNumber: '29ABCDE1234F1Z5',
  contactPhone: '+91 98765 43210',
  customerName: 'Praveen Kumar',
  customerPhone: '9876543210',
  mobileNumber: '9876543210',
  tableName: 'Table 04',
  tableId: 4,
  pickupToken: 'TK-1048',
  deliveryType: 'Dine-In',
  orderStatus: 'Cooking',
  kitchenStatus: 'In-Preparation',
  isSettled: false,
  paymentStatus: 'PAID',
  paymentMode: 'UPI (GPay / PhonePe)',
  createdDateUtc: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
  itemTotal: 620,
  subTotal: 620,
  cgstAmount: 15.5,
  sgstAmount: 15.5,
  taxAmount: 31,
  discountAmount: 50,
  totalAmount: 601,
  items: [
    {
      id: 1,
      itemName: 'Paneer Butter Masala (Chef Special)',
      name: 'Paneer Butter Masala (Chef Special)',
      quantity: 1,
      price: 260,
      amount: 260,
      totalAmount: 260,
      isVeg: true,
      cookingInstruction: 'Medium spicy, finished with cream',
    },
    {
      id: 2,
      itemName: 'Butter Garlic Naan',
      name: 'Butter Garlic Naan',
      quantity: 3,
      price: 60,
      amount: 60,
      totalAmount: 180,
      isVeg: true,
    },
    {
      id: 3,
      itemName: 'Murgh Awadhi Dum Handi Biryani',
      name: 'Murgh Awadhi Dum Handi Biryani',
      quantity: 1,
      price: 180,
      amount: 180,
      totalAmount: 180,
      isVeg: false,
      cookingInstruction: 'Served with mirchi ka salan & raita',
    },
  ],
};

// Handcrafted Veg / Non-Veg Indicator
function VegBadge({ isVeg, name }: { isVeg?: boolean; name?: string }) {
  const itemName = (name || '').toLowerCase();
  const isDefinitelyVeg =
    isVeg !== undefined
      ? isVeg
      : !itemName.includes('chicken') &&
        !itemName.includes('mutton') &&
        !itemName.includes('fish') &&
        !itemName.includes('egg') &&
        !itemName.includes('prawn') &&
        !itemName.includes('meat') &&
        !itemName.includes('murgh');

  return (
    <span
      className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-xs border shrink-0 ${
        isDefinitelyVeg ? 'border-emerald-700 bg-emerald-50' : 'border-amber-900 bg-amber-50'
      }`}
      title={isDefinitelyVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isDefinitelyVeg ? 'bg-emerald-700' : 'bg-amber-900'
        }`}
      />
    </span>
  );
}

export default function OrderTrackingPage({
  orderId,
  onExploreMenu,
  onScanQr,
  initialOrder = null,
  initialTab,
}: OrderTrackingPageProps) {
  const cleanOrderId = String(orderId || '').trim();
  const isExplicitDemo = cleanOrderId.toLowerCase() === 'demo' || cleanOrderId === 'sample';

  // Smart Initial Tab Selection: Default to formal Bill & Receipt
  const [activeTab, setActiveTab] = useState<'receipt' | 'tracker'>(() => {
    if (initialTab) return initialTab;
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      const s = new URLSearchParams(window.location.search);
      if (p.includes('/track') || s.get('tab') === 'tracker') {
        return 'tracker';
      }
    }
    return 'receipt'; // Immediate professional bill
  });

  const [order, setOrder] = useState<Order | null>(isExplicitDemo ? DEMO_ORDER : initialOrder);
  const orderRef = useRef<Order | null>(isExplicitDemo ? DEMO_ORDER : initialOrder);
  orderRef.current = order;
  const [loading, setLoading] = useState<boolean>(!initialOrder && !isExplicitDemo);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [signalRConnected, setSignalRConnected] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // WhatsApp Interactive Modal
  const [whatsappModalOpen, setWhatsappModalOpen] = useState<boolean>(false);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');

  // Customer Rating & Feedback
  const [existingReview, setExistingReview] = useState<OrderReviewData | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);
  const [reviewInitialStar, setReviewInitialStar] = useState<number>(0);

  useEffect(() => {
    if (!cleanOrderId || isExplicitDemo) return;
    let active = true;
    api.getOrderReview(cleanOrderId).then((rev) => {
      if (active && rev) setExistingReview(rev);
    });
    return () => {
      active = false;
    };
  }, [cleanOrderId, isExplicitDemo]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Fetch Order Data (stable reference: never keyed on mutable `order` object)
  const loadOrder = useCallback(
    async (isManualRefresh = false) => {
      if (!cleanOrderId || isExplicitDemo) return;
      if (isManualRefresh) setRefreshing(true);
      try {
        const data = await api.getOrder(cleanOrderId);
        if (data && (data.orderId || data.id)) {
          orderRef.current = data;
          setOrder(data);
          setError(null);
        } else if (!orderRef.current) {
          setError('Order details could not be found. You can preview the sample professional bill below.');
        }
      } catch (err: any) {
        if (!orderRef.current) {
          setError('Unable to load order details. You can preview the sample professional bill below.');
        }
      } finally {
        setLoading(false);
        if (isManualRefresh) setRefreshing(false);
      }
    },
    [cleanOrderId, isExplicitDemo]
  );

  useEffect(() => {
    if (!isExplicitDemo) {
      loadOrder();
    }
  }, [loadOrder, isExplicitDemo]);

  // Real-time WebSocket synchronization
  useEffect(() => {
    if (!cleanOrderId || isExplicitDemo) return;

    let isMounted = true;
    const targetRestId = order?.restaurantId ? Number(order.restaurantId) : null;

    signalrService
      .startSignalRConnection(targetRestId, cleanOrderId)
      .then(() => {
        if (isMounted) setSignalRConnected(true);
      })
      .catch(() => {
        if (isMounted) setSignalRConnected(false);
      });

    signalrService.joinOrderGroup(cleanOrderId);
    if (targetRestId) {
      signalrService.joinRestaurantGroup(targetRestId);
    }

    const unsubStatus = signalrService.onOrderStatusChanged((payload: any) => {
      const changedId = String(payload?.orderId || payload?.OrderId || payload?.id || payload?.Id || '');
      if (changedId === cleanOrderId) {
        setOrder((prev) => {
          if (!prev) return prev;
          const updatedStatus = payload?.newStatus || payload?.orderStatus || payload?.status || prev.orderStatus;
          const updatedKitchen = payload?.kitchenStatus || prev.kitchenStatus;
          return {
            ...prev,
            orderStatus: updatedStatus,
            kitchenStatus: updatedKitchen,
            isSettled: updatedStatus === 'SETTLED' || updatedStatus === 'Completed' || prev.isSettled,
          };
        });
        loadOrder();
      }
    });

    const unsubKitchen = signalrService.onKitchenProgress((payload: any) => {
      const changedId = String(payload?.orderId || payload?.OrderId || payload?.id || payload?.Id || '');
      if (changedId === cleanOrderId) {
        setOrder((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            kitchenStatus: payload?.kitchenStatus || payload?.status || prev.kitchenStatus,
          };
        });
        loadOrder();
      }
    });

    const unsubPayment = signalrService.onPaymentVerified((payload: any) => {
      const changedId = String(payload?.orderId || payload?.OrderId || payload?.id || payload?.Id || '');
      if (changedId === cleanOrderId) {
        setOrder((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            paymentStatus: 'PAID',
            isSettled: true,
          };
        });
        loadOrder();
      }
    });

    return () => {
      isMounted = false;
      unsubStatus();
      unsubKitchen();
      unsubPayment();
    };
  }, [cleanOrderId, order?.restaurantId, loadOrder, isExplicitDemo]);

  // Derived Data
  const activeOrderData = order || DEMO_ORDER;
  const itemsList: OrderItem[] = Array.isArray(activeOrderData.items) && activeOrderData.items.length > 0
    ? activeOrderData.items
    : Array.isArray(activeOrderData.orderItems)
    ? activeOrderData.orderItems
    : [];

  const deliveryTypeLower = String(activeOrderData.deliveryType || '').toLowerCase();
  const tableNameStr = String(activeOrderData.tableName || '').trim();
  const tableNameLower = tableNameStr.toLowerCase();
  const orderTypeIdNum = Number(activeOrderData.orderTypeId || 0);

  const isExplicitSelfPickup =
    orderTypeIdNum === 2 ||
    deliveryTypeLower.includes('pickup') ||
    deliveryTypeLower.includes('takeaway') ||
    tableNameLower === 'self pickup' ||
    tableNameLower === 'takeaway';

  const isHomeDelivery = Boolean(
    !isExplicitSelfPickup &&
      (activeOrderData.isHomeDelivery ||
        orderTypeIdNum === 3 ||
        Number(activeOrderData.deliveryFee || 0) > 0 ||
        deliveryTypeLower.includes('delivery') ||
        Boolean(activeOrderData.deliveryAddress) ||
        tableNameLower === 'home delivery')
  );

  const isSelfPickup = Boolean(isExplicitSelfPickup && !isHomeDelivery);

  const isDineIn = Boolean(
    !isHomeDelivery &&
      !isSelfPickup &&
      (Boolean(activeOrderData.tableId) ||
        orderTypeIdNum === 1 ||
        orderTypeIdNum === 4 ||
        deliveryTypeLower.includes('dine') ||
        (Boolean(tableNameStr) &&
          !tableNameLower.includes('pickup') &&
          !tableNameLower.includes('takeaway') &&
          !tableNameLower.includes('delivery')))
  );
  const rawGst = activeOrderData.gstNumber;
  const cleanGst = typeof rawGst === 'string' && rawGst.trim().length > 0 ? rawGst.trim() : null;
  const deliveryAddress = String(
    activeOrderData.deliveryAddress || activeOrderData.DeliveryAddress || ''
  ).trim();
  const deliveryHouseFlatFloor = String(
    activeOrderData.deliveryHouseFlatFloor || activeOrderData.DeliveryHouseFlatFloor || ''
  ).trim();
  const deliveryLandmark = String(
    activeOrderData.deliveryLandmark || activeOrderData.DeliveryLandmark || ''
  ).trim();
  const restaurantContactPhone = String(
    activeOrderData.contactPhone ||
      activeOrderData.contactNumber ||
      activeOrderData.ContactPhone ||
      ''
  ).trim();
  const restaurantDisplayName =
    String(activeOrderData.restaurantName || '').trim() || 'Restaurant';

  const subTotal = Number(activeOrderData.itemTotal || activeOrderData.subTotal || activeOrderData.orderAmount || 0);
  const cgst = cleanGst ? Number(activeOrderData.cgstAmount || activeOrderData.cgst || 0) : 0;
  const sgst = cleanGst ? Number(activeOrderData.sgstAmount || activeOrderData.sgst || 0) : 0;
  const deliveryFee = isHomeDelivery ? Number(activeOrderData.deliveryFee || 0) : 0;
  const rawDeliveryGst = isHomeDelivery ? Number(activeOrderData.deliveryGstAmount || 0) : 0;
  const deliveryGstAmount = cleanGst ? rawDeliveryGst : 0;
  const deliveryIgstAmount = isHomeDelivery && cleanGst ? Number(activeOrderData.deliveryIgstAmount || 0) : 0;
  const rawDelCgst = isHomeDelivery && cleanGst ? Number(activeOrderData.deliveryCgstAmount || 0) : 0;
  const rawDelSgst = isHomeDelivery && cleanGst ? Number(activeOrderData.deliverySgstAmount || 0) : 0;
  const deliveryCgstAmount =
    isHomeDelivery && deliveryIgstAmount === 0 && rawDelCgst === 0 && rawDelSgst === 0 && deliveryGstAmount > 0
      ? Number((deliveryGstAmount / 2).toFixed(2))
      : rawDelCgst;
  const deliverySgstAmount =
    isHomeDelivery && deliveryIgstAmount === 0 && rawDelCgst === 0 && rawDelSgst === 0 && deliveryGstAmount > 0
      ? Number((deliveryGstAmount - deliveryCgstAmount).toFixed(2))
      : rawDelSgst;
  const deliveryGstPercentage = isHomeDelivery && cleanGst
    ? Number(activeOrderData.deliveryGstPercentage || (deliveryGstAmount > 0 ? 18 : 0))
    : 0;
  const tax = cleanGst ? Number(activeOrderData.taxAmount || (cgst + sgst)) : 0;
  const discount = Number(activeOrderData.discountAmount || 0);
  const platformFee = Number(activeOrderData.platformFee || 0);
  const platformFeeGstAmount = Number(activeOrderData.platformFeeGstAmount || 0);
  const rawInvoiceTotal = Math.max(
    0,
    Number((subTotal - discount + tax + deliveryFee + deliveryGstAmount + platformFee + platformFeeGstAmount).toFixed(2))
  );
  const roundedInvoiceTotal = Math.floor(rawInvoiceTotal + 0.5 + 1e-9);
  const apiInvoiceTotal = Number(activeOrderData.totalAmount || 0);
  const grandTotal = apiInvoiceTotal > 0 ? Number(apiInvoiceTotal.toFixed(2)) : roundedInvoiceTotal;
  const roundOff = Number((grandTotal - rawInvoiceTotal).toFixed(2));
  const roundOffDisplay =
    roundOff > 0 ? `+₹${roundOff.toFixed(2)}` : roundOff < 0 ? `-₹${Math.abs(roundOff).toFixed(2)}` : '₹0.00';
  const isPaid = String(activeOrderData.paymentStatus || '').toUpperCase() === 'PAID' ||
    (Boolean(activeOrderData.isSettled) && String(activeOrderData.paymentMode || '').toUpperCase() !== 'DIRECT_UPI');

  // Payment Mode Resolution: accurately extract paymentMode from the API response
  const rawPaymentMode = (
    activeOrderData.paymentMode ||
    activeOrderData.PaymentMode ||
    activeOrderData.paymentMethod ||
    activeOrderData.PaymentMethod ||
    activeOrderData.paymentType ||
    activeOrderData.PaymentType ||
    ''
  ).toString().trim();

  const paymentMode =
    rawPaymentMode ||
    ((activeOrderData as any).razorpayPaymentId || (activeOrderData as any).razorpayOrderId
      ? 'RAZORPAY'
      : (activeOrderData as any).cashfreeOrderId
      ? 'CASHFREE'
      : '');

  // Every bill / invoice is issued strictly by the respective restaurant.
  // GST Tax Invoice applies only when that restaurant has a registered GSTNumber.
  const hasFoodGst = Boolean(cleanGst && (cgst > 0 || sgst > 0));
  const hasGstBifurcation = Boolean(
    hasFoodGst || (Boolean(cleanGst) && isHomeDelivery && deliveryGstAmount > 0)
  );
  const foodInvoiceNumber =
    activeOrderData.foodInvoiceNumber ||
    activeOrderData.invoiceNumber ||
    `INV-${cleanOrderId || '1048'}`;
  const foodCgstPct = Number(activeOrderData.cgstPercentage ?? (hasFoodGst ? 2.5 : 0));
  const foodSgstPct = Number(activeOrderData.sgstPercentage ?? (hasFoodGst ? 2.5 : 0));

  const orderTimeFormatted = formatIstDateTime(
    activeOrderData.createdDateUtc || activeOrderData.createdAt,
    'Just now'
  );

  const billUrl = typeof window !== 'undefined'
    ? window.location.href
    : `https://menzaorder.co.in/bill/${cleanOrderId || '1048'}`;

  const currentStage = getStepperStage(
    activeOrderData.orderStatus,
    activeOrderData.kitchenStatus,
    isHomeDelivery,
    isSelfPickup
  );
  const isCancelled = currentStage === -1;
  const isDeliveryFailed = currentStage === -2;
  const finalStage = isHomeDelivery ? 5 : 4;
  const payStatusUpper = String(activeOrderData.paymentStatus || '').toUpperCase().trim();
  const refundStatusLabel = payStatusUpper === 'REFUNDED'
    ? 'Refunded'
    : payStatusUpper === 'PARTIALLY_REFUNDED' || payStatusUpper === 'PARTIALLYREFUNDED'
    ? 'Partially Refunded'
    : (isCancelled && (isPaid || payStatusUpper.includes('REFUND')))
    ? 'Refund Initiated / Pending'
    : null;
  const timelineSteps = getTimelineSteps(isHomeDelivery, isSelfPickup);

  // Handlers
  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(billUrl);
      showToast('Bill link copied to clipboard');
    } catch {
      showToast('Failed to copy link');
    }
  };

  const handleNativeShare = async () => {
    if (typeof window === 'undefined') return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${hasGstBifurcation ? 'Tax Invoice' : 'Bill'} #${cleanOrderId || '1048'} - ${activeOrderData.restaurantName || 'Menza'}`,
          text: `View official ${hasGstBifurcation ? 'tax invoice' : 'bill'} for Order #${cleanOrderId || '1048'}`,
          url: billUrl,
        });
        return;
      } catch {}
    }
    handleCopyLink();
  };

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelPhone, setCancelPhone] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleCancelOrder = async () => {
    if (!cleanOrderId || isCancelling) return;
    const effectivePhone =
      cancelPhone.trim() ||
      String(activeOrderData.customerPhone || activeOrderData.mobileNumber || '').trim();
    if (!effectivePhone) {
      showToast('Please enter the mobile number used for this order.');
      return;
    }
    setIsCancelling(true);
    try {
      const res = await (api as any).cancelPublicOrder(cleanOrderId, {
        phone: effectivePhone,
        reason: cancelReason.trim() || undefined,
      });
      setShowCancelForm(false);
      setCancelReason('');
      showToast(res?.message || 'Your order has been cancelled.');
      await loadOrder(true);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Could not cancel this order. Please contact the restaurant.';
      showToast(msg);
    } finally {
      setIsCancelling(false);
    }
  };

  const triggerWhatsAppDispatch = (targetPhone: string) => {
    OrderWhatsAppService.shareWhatsAppReceipt(
      targetPhone,
      {
        restaurantName: activeOrderData.restaurantName || 'Menza Restaurant',
        orderId: cleanOrderId || '1048',
        customerName: activeOrderData.customerName,
        tableName: isDineIn ? activeOrderData.tableName : undefined,
        orderType: isHomeDelivery
          ? 'Home Delivery'
          : isSelfPickup
          ? 'Self Pickup'
          : activeOrderData.deliveryType || (isDineIn ? 'Dine-In' : 'Takeaway'),
        isHomeDelivery,
        deliveryAddress: deliveryAddress || undefined,
        deliveryFee,
        deliveryGstAmount,
        deliveryCgstAmount,
        deliverySgstAmount,
        deliveryIgstAmount,
        deliveryGstPercentage,
        fssaiNumber: (activeOrderData as any).fssaiNumber || undefined,
        items: itemsList.map((it: any) => ({
          itemName: it.itemName || it.name,
          quantity: Number(it.quantity || 1),
          price: Number(it.amount ?? it.unitPrice ?? it.price ?? 0),
        })),
        subTotal,
        cgst,
        sgst,
        cgstPercentage: foodCgstPct,
        sgstPercentage: foodSgstPct,
        taxAmount: tax,
        discountAmount: discount,
        grandTotal,
        paymentMode: paymentMode || activeOrderData.paymentMode || (isPaid ? (isSelfPickup || isHomeDelivery ? 'ONLINE' : 'PAID') : 'Pending'),
        paymentStatus: activeOrderData.paymentStatus || (isPaid ? 'PAID' : 'Pending'),
        billUrl,
        gstNumber: cleanGst || undefined,
        isEcoSection95: false,
        invoiceNumber: activeOrderData.invoiceNumber || foodInvoiceNumber,
        foodInvoiceNumber,
      },
      activeOrderData
    );
  };

  const handleOpenWhatsAppShare = () => {
    const existingPhone = OrderWhatsAppService.resolveMobileNumber('', activeOrderData);
    if (existingPhone && existingPhone.length >= 10) {
      triggerWhatsAppDispatch(existingPhone);
    } else {
      setWhatsappPhone('');
      setWhatsappModalOpen(true);
    }
  };

  const handleConfirmWhatsAppModal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = whatsappPhone.replace(/[^0-9]/g, '').slice(-10);
    if (clean.length < 10) {
      alert('Please enter a valid 10-digit mobile number.');
      return;
    }
    setWhatsappModalOpen(false);
    triggerWhatsAppDispatch(clean);
  };

  // Loading Screen
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-6 font-sans">
        <div className="bg-white p-8 rounded-3xl border border-[#EAE5DC] shadow-sm text-center max-w-sm w-full space-y-4">
          <div className="w-11 h-11 border-3 border-[#F2EEE8] border-t-[#E85D04] rounded-full animate-spin mx-auto" />
          <div>
            <h3 className="font-black text-[#18181B] text-sm">Loading Live Order Status</h3>
            <p className="text-xs text-[#747878] mt-1">Order #{cleanOrderId}</p>
          </div>
        </div>
      </div>
    );
  }

  // Error / Not Found Screen
  if (error && !order) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#EAE5DC] p-8 text-center shadow-sm">
          <div className="w-14 h-14 bg-red-50 text-red-700 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-red-200">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-black text-[#18181B] mb-1">Order Record Not Found</h2>
          <p className="text-xs text-[#747878] mb-6 leading-relaxed">
            Unable to retrieve details for Order #{cleanOrderId}. Please verify your order ID or try again.
          </p>
          <div className="flex flex-col gap-2.5">
            {(import.meta.env.DEV ||
              (typeof window !== 'undefined' &&
                new URLSearchParams(window.location.search).get('demo') === '1')) && (
              <button
                onClick={() => {
                  setOrder(DEMO_ORDER);
                  setError(null);
                  showToast('Displaying sample GST tax invoice');
                }}
                className="w-full py-3 bg-[#18181B] hover:bg-zinc-800 text-white font-extrabold rounded-xl transition text-xs cursor-pointer flex items-center justify-center gap-2"
              >
                <Eye className="w-4 h-4 text-emerald-400" /> View Sample Order &amp; Bill
              </button>
            )}
            <button
              onClick={() => loadOrder(true)}
              className="w-full py-3 bg-[#E85D04] hover:bg-[#D94E04] text-white font-extrabold rounded-xl transition text-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Retry Query
            </button>
            <Link
              to="/orders"
              className="w-full py-2.5 border border-[#EAE5DC] text-[#52525B] hover:bg-[#FAF7F2] font-bold rounded-xl transition text-xs inline-flex items-center justify-center gap-1.5 no-underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to My Orders</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#FAF7F2] text-[#18181B] ${
        activeTab === 'receipt' ? 'pb-44 md:pb-16' : 'pb-28 md:pb-16'
      } font-sans antialiased`}
    >
      
      {/* 0. Print Stylesheet for High-Definition Physical & PDF Printing */}
      <style>{`
        @media print {
          body {
            background: #FFFFFF !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print, header, footer, .floating-dock, .menu-cta, .tab-switcher, .toast-container, .action-toolbar {
            display: none !important;
          }
          .printable-invoice-sheet {
            display: block !important;
            box-shadow: none !important;
            border: 2px solid #000000 !important;
            border-radius: 0 !important;
            padding: 24px !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 auto !important;
          }
          @page {
            size: auto;
            margin: 8mm;
          }
        }
      `}</style>

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="toast-container fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-2.5 rounded-lg text-xs font-semibold shadow-2xl flex items-center gap-2 border border-slate-700 no-print animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. Clean Top Order Header & Live Track / Bill Switcher */}
      <div
        className={`${
          activeTab === 'tracker' ? 'max-w-6xl' : 'max-w-3xl'
        } mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 no-print space-y-3 transition-all`}
      >
        <div className="bg-white border border-[#EAE4DC] rounded-3xl px-4 sm:px-5 py-3.5 shadow-[0_6px_22px_-14px_rgba(24,24,27,0.08)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/orders"
              className="w-10 h-10 rounded-full border border-[#EAE4DC] bg-white hover:border-[#E85D04] hover:text-[#E85D04] text-[#18181B] flex items-center justify-center transition shrink-0 no-underline shadow-2xs"
              title="Back to My Orders"
              aria-label="Back to My Orders"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="min-w-0">
              <h1 className="font-display font-black text-base sm:text-lg text-[#18181B] truncate leading-tight">
                {activeOrderData.restaurantName || 'Order Details'}
              </h1>
              <p className="text-xs text-[#71717A] font-medium truncate flex items-center gap-1.5 mt-0.5">
                <span className="font-semibold text-[#52525B]">Order #{cleanOrderId || '1048'}</span>
                <span>·</span>
                <span className="font-semibold text-[#18181B]">
                  {isHomeDelivery
                    ? 'Home Delivery'
                    : isSelfPickup
                    ? 'Self Pickup'
                    : activeOrderData.tableName || 'Dine-In'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                signalRConnected
                  ? 'bg-[#EFF7F2] text-[#2F4B37] border-[#DCECE2]'
                  : 'bg-[#FAF7F2] text-[#71717A] border-[#EAE4DC]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${signalRConnected ? 'bg-[#16A34A]' : 'bg-stone-400'}`} />
              <span>{signalRConnected ? 'Live' : 'Offline'}</span>
            </span>

            <button
              type="button"
              onClick={() => loadOrder(true)}
              disabled={refreshing}
              className="w-9 h-9 border border-[#EAE4DC] bg-white rounded-full hover:border-[#E85D04] text-[#18181B] flex items-center justify-center transition cursor-pointer shadow-2xs"
              title="Refresh Status"
              aria-label="Refresh Order Status"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#E85D04]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="w-9 h-9 border border-[#EAE4DC] bg-white rounded-full hover:border-[#E85D04] text-[#18181B] flex items-center justify-center transition cursor-pointer shadow-2xs"
              title="Share Order Link"
              aria-label="Share Order Link"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Responsive Track / Bill Switcher + Order Amount Capsule */}
        <div className="flex flex-wrap items-center justify-between gap-3 tab-switcher">
          <div className="flex-1 sm:flex-initial grid grid-cols-2 sm:inline-flex p-1 bg-white rounded-2xl border border-[#EAE4DC] shadow-2xs gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('tracker')}
              className={`py-2 px-4 rounded-xl text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'tracker'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Flame className={`w-4 h-4 shrink-0 ${activeTab === 'tracker' ? 'text-[#FF6B3D]' : 'text-[#E85D04]'}`} />
              <span className="truncate">Live Track</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('receipt')}
              className={`py-2 px-4 rounded-xl text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'receipt'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <ReceiptText className={`w-4 h-4 shrink-0 ${activeTab === 'receipt' ? 'text-emerald-400' : 'text-[#3E5845]'}`} />
              <span className="truncate">{hasGstBifurcation ? 'Tax Invoice' : 'Bill'}</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-2 bg-white border border-[#EAE4DC] rounded-2xl px-3.5 py-1.5 shadow-2xs ml-auto sm:ml-0">
            <span className="hidden sm:inline text-xs font-semibold text-[#71717A]">
              Order Amount
            </span>
            <span className="px-2.5 py-0.5 rounded-xl bg-[#EFF7F2] border border-[#DCECE2] text-xs sm:text-sm font-black text-[#15803D] tabular-nums">
              ₹{grandTotal.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Main Content Container */}
      <main
        className={`${
          activeTab === 'tracker' ? 'max-w-6xl' : 'max-w-3xl'
        } mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 space-y-5 transition-all`}
      >

        {/* ========================================================================= */}
        {/* VIEW 1: FORMAL PROFESSIONAL TAX INVOICE (Proper Borderline Accounting UI) */}
        {/* ========================================================================= */}
        {activeTab === 'receipt' && (
          <div className="space-y-4 animate-fadeIn">

            {/* Quick Action Toolbar directly above bill */}
            <div className="bg-white p-3 rounded-xl border border-slate-300 shadow-xs flex flex-wrap items-center justify-between gap-3 no-print action-toolbar">
              <div className="flex items-center gap-2 text-xs text-slate-700 font-semibold">
                <ReceiptText className="w-4 h-4 text-slate-700" />
                <span>
                  {hasGstBifurcation
                    ? 'GST Tax Invoice (Section 31 CGST Act • Rule 46)'
                    : 'Retail Bill / Supply Receipt (Non-GST Registered)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenWhatsAppShare}
                  className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5 fill-current" />
                  <span>Send via WhatsApp</span>
                </button>
                <button
                  onClick={handlePrint}
                  className="py-2 px-3.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Download / Print PDF</span>
                </button>
              </div>
            </div>

            {/* ===================================================================== */}
            {/* THE FORMAL BILL FOLIO SHEET (Structured Corporate Restaurant Invoice) */}
            {/* ===================================================================== */}
            <div className="printable-invoice-sheet bg-white border-2 border-slate-400 rounded-xl shadow-lg p-6 sm:p-9 space-y-5">
              
              {/* Statutory Header Title Strip */}
              <div className="bg-slate-900 text-white px-4 py-2 rounded-t-md flex items-center justify-between text-[11px] font-bold uppercase tracking-wider -mx-6 sm:-mx-9 -mt-6 sm:-mt-9 mb-4">
                <span>
                  {hasGstBifurcation ? 'Tax Invoice' : 'Retail Bill / Cash Receipt'}
                </span>
                <span>Original for Recipient</span>
              </div>

              {/* Establishment Details Block */}
              <div className="text-center space-y-1 border-b-2 border-slate-800 pb-4">
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-900">
                  {activeOrderData.restaurantName || 'Restaurant'}
                </h2>
                
                {(activeOrderData.address || activeOrderData.city) && (
                  <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
                    {[activeOrderData.address, activeOrderData.city, activeOrderData.state].filter(Boolean).join(', ')}
                  </p>
                )}

                <div className="flex items-center justify-center gap-4 text-xs text-slate-700 pt-1 flex-wrap font-medium">
                  {cleanGst ? (
                    <span>GSTIN: <strong className="text-slate-900 font-bold">{cleanGst}</strong></span>
                  ) : null}
                  {(activeOrderData.fssaiNumber || activeOrderData.fssaiLicenseNumber || activeOrderData.fssaiLicNo || activeOrderData.fssai) ? (
                    <span>FSSAI Lic No: <strong className="text-slate-900 font-bold">{activeOrderData.fssaiNumber || activeOrderData.fssaiLicenseNumber || activeOrderData.fssaiLicNo || activeOrderData.fssai}</strong></span>
                  ) : null}
                  {(activeOrderData.placeOfSupplyStateCode || activeOrderData.stateCode) ? (
                    <span>State Code: <strong className="text-slate-900">{activeOrderData.placeOfSupplyStateCode || activeOrderData.stateCode}</strong></span>
                  ) : null}
                  {activeOrderData.contactPhone ? (
                    <span>Phone: <strong className="text-slate-900">{activeOrderData.contactPhone}</strong></span>
                  ) : null}
                </div>
              </div>

              {/* Meta Grid: 2x2 Structured Box */}
              <div className="border border-slate-300 rounded-lg overflow-hidden text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-300">
                  
                  {/* Left Column: Invoice Particulars */}
                  <div className="p-3.5 space-y-1.5 bg-white">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-1 mb-1">
                      Invoice Particulars
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 font-medium shrink-0">Billed By:</span>
                      <strong className="text-slate-900 font-bold text-right">{restaurantDisplayName}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Invoice Number:</span>
                      <strong className="text-slate-900 font-bold">{foodInvoiceNumber}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Date & Time of Supply:</span>
                      <span className="text-slate-800 font-semibold">{orderTimeFormatted}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">POS Order Ticket:</span>
                      <strong className="text-slate-900">ORD-{cleanOrderId || '1048'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Place of Supply:</span>
                      <span className="text-slate-800">
                        {activeOrderData.placeOfSupplyStateCode || activeOrderData.stateCode || activeOrderData.restaurantAddress || 'As per Restaurant State'}
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Customer & Dining Particulars */}
                  <div className="p-3.5 space-y-1.5 bg-white">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-1 mb-1">
                      Billed To / Guest Details
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Customer Name:</span>
                      <strong className="text-slate-900">{activeOrderData.customerName || 'Walk-in Guest'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Customer Mobile:</span>
                      <span className="text-slate-800">
                        {activeOrderData.customerPhone ||
                          activeOrderData.mobileNumber ||
                          activeOrderData.maskedMobileNumber ||
                          'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">
                        {isDineIn ? 'Table / Service Mode:' : 'Service Mode:'}
                      </span>
                      <strong className="text-slate-900">
                        {isHomeDelivery
                          ? 'Home Delivery'
                          : isSelfPickup
                          ? 'Self Pickup'
                          : activeOrderData.tableName || 'Dine-In Table'}
                      </strong>
                    </div>
                    {isHomeDelivery && deliveryAddress && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 font-medium shrink-0">Delivery Address:</span>
                        <span className="text-slate-800 text-right">{deliveryAddress}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Payment Settlement:</span>
                      <span className={`font-bold px-1.5 py-0.2 rounded text-[11px] ${
                        isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {isPaid ? 'PAID IN FULL (✓)' : 'PAYMENT PENDING'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Payment Mode:</span>
                      <strong className="text-slate-900 uppercase">
                        {paymentMode || (isPaid ? (isSelfPickup || isHomeDelivery ? 'ONLINE' : 'PAID') : 'PENDING')}
                      </strong>
                    </div>
                  </div>

                </div>
              </div>

              {/* Structured Itemized Table with Proper Borders and SAC code */}
              <div className="overflow-x-auto border-2 border-slate-300 rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b-2 border-slate-400 text-slate-800 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-center w-10 border-r border-slate-300">#</th>
                      <th className="py-2.5 px-3 border-r border-slate-300">Description of Food / Services</th>
                      {hasGstBifurcation && (
                        <th className="py-2.5 px-2.5 text-center w-20 border-r border-slate-300">HSN/SAC</th>
                      )}
                      <th className="py-2.5 px-3 text-center w-14 border-r border-slate-300">Qty</th>
                      <th className="py-2.5 px-3 text-right w-24 border-r border-slate-300">Rate (₹)</th>
                      <th className="py-2.5 px-3 text-right w-28">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {itemsList.map((item: OrderItem, idx: number) => {
                      const qty = Number(item.quantity || 1);
                      const rate = Number(item.amount ?? item.unitPrice ?? item.price ?? 0);
                      const rowTotal = Number(item.totalAmount ?? rate * qty);

                      return (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-center text-slate-500 border-r border-slate-200">{idx + 1}</td>
                          <td className="py-2.5 px-3 border-r border-slate-200">
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5"><VegBadge isVeg={item.isVeg} name={item.itemName || item.name} /></span>
                              <div>
                                <span className="font-bold text-slate-900 block">{item.itemName || item.name}</span>
                                {item.cookingInstruction && (
                                  <span className="text-[11px] text-slate-500 italic block mt-0.5">
                                    Note: {item.cookingInstruction}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          {hasGstBifurcation && (
                            <td className="py-2.5 px-2.5 text-center text-slate-600 border-r border-slate-200 font-semibold">996331</td>
                          )}
                          <td className="py-2.5 px-3 text-center font-bold text-slate-900 border-r border-slate-200 tabular-nums">{qty}</td>
                          <td className="py-2.5 px-3 text-right text-slate-800 border-r border-slate-200 font-semibold tabular-nums">₹{rate.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">₹{rowTotal.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Financial Calculation Summary (Bordered Box) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start pt-1">
                
                {/* Left Side: Disclaimers & Words */}
                <div className="sm:col-span-6 space-y-3 text-xs text-slate-600 border border-slate-200 p-3.5 rounded-lg bg-slate-50/60">
                  <div>
                    <span className="font-bold text-slate-700 block uppercase text-[10px] tracking-wider">Amount Chargeable (in words):</span>
                    <strong className="text-slate-900 italic font-serif text-xs sm:text-sm">
                      {numberToWordsINR(grandTotal)}
                    </strong>
                  </div>

                  {/* GST Tax Breakup Mini Box OR Non-GST Supply Notice */}
                  {hasGstBifurcation ? (
                    <div className="pt-2 border-t border-slate-200 text-[11px] space-y-2">
                      {hasFoodGst && (
                        <>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            GST Breakup Summary (SAC 996331 - {foodCgstPct + foodSgstPct}% GST):
                          </div>
                          <div className="grid grid-cols-3 gap-1 bg-white p-2 rounded border border-slate-200 text-center font-medium">
                            <div>
                              <span className="text-[10px] text-slate-400 block">Taxable Val</span>
                              <strong>₹{(subTotal - discount).toFixed(2)}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">CGST ({foodCgstPct}%)</span>
                              <strong>₹{cgst.toFixed(2)}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">SGST ({foodSgstPct}%)</span>
                              <strong>₹{sgst.toFixed(2)}</strong>
                            </div>
                          </div>
                        </>
                      )}
                      {deliveryFee > 0 && deliveryGstAmount > 0 && (
                        <div className="text-[10px] font-semibold text-slate-600">
                          Self-Delivery GST (SAC 996812 @ {deliveryGstPercentage}%): ₹{deliveryGstAmount.toFixed(2)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-200">
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Restaurant is not GST-registered — No GST charged.</span>
                      </div>
                    </div>
                  )}
                  
                  <div className="pt-2 border-t border-slate-200 text-[11px] space-y-0.5 text-slate-500">
                    <p>• Goods & food items once sold/served cannot be exchanged or returned.</p>
                    <p>
                      • Subject to{' '}
                      {activeOrderData.city ? `${activeOrderData.city} local ` : 'local municipal '}
                      jurisdiction.
                    </p>
                    <p className="font-medium text-slate-600">
                      {hasGstBifurcation
                        ? 'This is a certified computer-generated tax invoice under CGST Act, 2017.'
                        : 'This is a certified computer-generated bill.'}
                    </p>
                  </div>
                </div>

                {/* Right Side: Calculation Column (Food Supply Invoice) */}
                <div className="sm:col-span-6 space-y-1.5 text-xs text-slate-700 border-2 border-slate-300 p-3.5 rounded-lg bg-white">
                  <div className="flex justify-between py-0.5">
                    <span className="font-medium">Total Item Subtotal:</span>
                    <strong className="text-slate-900 tabular-nums font-bold">₹{subTotal.toFixed(2)}</strong>
                  </div>

                  {discount > 0 && (
                    <div className="flex justify-between py-0.5 text-emerald-700 font-bold">
                      <span>Special Restaurant Promo Discount:</span>
                      <span className="tabular-nums font-bold">-₹{discount.toFixed(2)}</span>
                    </div>
                  )}

                  {hasFoodGst ? (
                    <>
                      <div className="flex justify-between py-0.5 border-t border-slate-100">
                        <span className="font-medium">Net Taxable Value:</span>
                        <strong className="text-slate-900 tabular-nums font-semibold">₹{(subTotal - discount).toFixed(2)}</strong>
                      </div>

                      <div className="flex justify-between py-0.5">
                        <span className="font-medium">Food CGST @ {foodCgstPct}%:</span>
                        <strong className="text-slate-900 tabular-nums font-bold">₹{cgst.toFixed(2)}</strong>
                      </div>

                      <div className="flex justify-between py-0.5">
                        <span className="font-medium">Food SGST @ {foodSgstPct}%:</span>
                        <strong className="text-slate-900 tabular-nums font-bold">₹{sgst.toFixed(2)}</strong>
                      </div>
                    </>
                  ) : !hasGstBifurcation ? (
                    <div className="flex justify-between py-1.5 border-t border-slate-100 text-emerald-700 text-xs font-semibold">
                      <span>Taxes & Duties:</span>
                      <span>No GST charged (Non-GST Bill)</span>
                    </div>
                  ) : null}

                  {deliveryFee > 0 && (
                    <>
                      <div className="flex justify-between py-0.5 border-t border-slate-100">
                        <span className="font-medium">
                          {hasGstBifurcation ? 'Delivery Charge (SAC 996812):' : 'Delivery Charge:'}
                        </span>
                        <strong className="text-slate-900 tabular-nums font-bold">₹{deliveryFee.toFixed(2)}</strong>
                      </div>
                      {hasGstBifurcation && deliveryGstAmount > 0 && (
                        deliveryIgstAmount > 0 ? (
                          <div className="flex justify-between py-0.5">
                            <span className="font-medium">Delivery IGST @ {deliveryGstPercentage}%:</span>
                            <strong className="text-slate-900 tabular-nums font-bold">₹{deliveryIgstAmount.toFixed(2)}</strong>
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between py-0.5">
                              <span className="font-medium">Delivery CGST @ {deliveryGstPercentage / 2}%:</span>
                              <strong className="text-slate-900 tabular-nums font-bold">₹{deliveryCgstAmount.toFixed(2)}</strong>
                            </div>
                            <div className="flex justify-between py-0.5">
                              <span className="font-medium">Delivery SGST @ {deliveryGstPercentage / 2}%:</span>
                              <strong className="text-slate-900 tabular-nums font-bold">₹{deliverySgstAmount.toFixed(2)}</strong>
                            </div>
                          </>
                        )
                      )}
                    </>
                  )}

                  {platformFee > 0 && (
                    <>
                      <div className="flex justify-between py-0.5 border-t border-slate-100">
                        <span className="font-medium">Platform Fee:</span>
                        <strong className="text-slate-900 tabular-nums font-bold">₹{platformFee.toFixed(2)}</strong>
                      </div>
                      {platformFeeGstAmount > 0 && (
                        <div className="flex justify-between py-0.5">
                          <span className="font-medium">Platform Fee GST:</span>
                          <strong className="text-slate-900 tabular-nums font-bold">₹{platformFeeGstAmount.toFixed(2)}</strong>
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex justify-between py-0.5 border-t border-slate-200 text-slate-600">
                    <span>Round Off (+/-):</span>
                    <span className="tabular-nums font-semibold">{roundOffDisplay}</span>
                  </div>

                  {/* Invoice Total Double Border Line */}
                  <div className="border-t-2 border-b-4 border-double border-slate-900 py-2.5 mt-2 flex justify-between items-baseline">
                    <span className="font-black text-sm uppercase tracking-tight text-slate-900">
                      {hasGstBifurcation ? 'Net Invoice Amount:' : 'Net Payable Amount:'}
                    </span>
                    <span className="font-black text-xl sm:text-2xl text-slate-900 tabular-nums tracking-tight">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>

              </div>

              {/* Settlement & Verification Bar */}
              <div className="border-t-2 border-slate-800 pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
                
                {/* QR Code with Tax Verification */}
                <div className="flex items-center gap-3">
                  <div className="p-1.5 border border-slate-300 rounded bg-white shrink-0">
                    <QRCodeSVG value={billUrl} size={50} level="M" />
                  </div>
                  <div className="text-[11px] text-slate-600 leading-tight">
                    <strong className="text-slate-900 block font-bold">
                      {hasGstBifurcation ? 'GST Digital Verification' : 'Digital Order Verification'}
                    </strong>
                    <span>
                      {hasGstBifurcation
                        ? 'Scan with mobile camera to verify this tax invoice online.'
                        : 'Scan with mobile camera to verify this bill online.'}
                    </span>
                  </div>
                </div>

                {/* Settlement Badge */}
                <div className="border-2 border-slate-800 bg-slate-50 px-4 py-2 rounded-lg text-center sm:text-right space-y-0.5">
                  <div
                    className={`flex items-center justify-center sm:justify-end gap-1.5 font-black ${
                      isPaid ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>{isPaid ? 'SETTLED IN FULL' : 'PAYMENT PENDING'}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Payment Mode:{' '}
                    <strong className="text-slate-900 uppercase">
                      {paymentMode || (isPaid ? 'PAID' : 'PENDING')}
                    </strong>
                  </p>
                </div>

              </div>

              <div className="text-center text-[11px] text-slate-500 pt-2 border-t border-slate-200">
                <p>
                  {hasGstBifurcation && cleanGst
                    ? `Tax Invoice issued and GST collected directly by ${restaurantDisplayName} (GSTIN: ${cleanGst}).`
                    : `Bill issued directly by ${restaurantDisplayName}. Thank you for dining with us! 🙏`}
                </p>
              </div>

            </div>

            {/* Re-order Menu Banner */}
            {onExploreMenu && (
              <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-300 shadow-xs flex items-center justify-between gap-4 no-print menu-cta">
                <div className="space-y-0.5">
                  <h4 className="font-bold text-sm text-slate-900">
                    Need extra desserts, beverages, or breads?
                  </h4>
                  <p className="text-xs text-slate-500">
                    Add items directly to your order
                    {isDineIn && activeOrderData.tableName ? ` for ${activeOrderData.tableName}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => onExploreMenu(Number(activeOrderData.restaurantId), Number(activeOrderData.tableId || 0))}
                  className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Browse Menu</span>
                </button>
              </div>
            )}

          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: LIVE ORDER TRACKER (Warm Editorial Progress + Order Breakdown)    */}
        {/* ========================================================================= */}
        {activeTab === 'tracker' && (() => {
          const fulfillmentTitle = isHomeDelivery
            ? 'Home Delivery'
            : isSelfPickup
            ? 'Pickup Token'
            : activeOrderData.tableName
            ? 'Dine-In Table'
            : 'Order Ticket';
          const fulfillmentValue = isHomeDelivery
            ? `#${cleanOrderId || '1048'}`
            : isSelfPickup
            ? activeOrderData.pickupToken || `#${cleanOrderId || '1048'}`
            : activeOrderData.tableName || activeOrderData.pickupToken || `#${cleanOrderId || '1048'}`;

          const statusHeadline = isCancelled
            ? 'Order Cancelled'
            : isDeliveryFailed
            ? 'Delivery Attempt Failed'
            : isHomeDelivery
            ? currentStage === 5
              ? 'Order Delivered'
              : currentStage === 4
              ? 'Out for Delivery'
              : currentStage === 3
              ? 'Packed & Ready for Dispatch'
              : currentStage === 2
              ? 'Kitchen is Preparing Your Meal'
              : currentStage === 1
              ? 'Order Confirmed by Restaurant'
              : 'Order Placed · Waiting Confirmation'
            : isSelfPickup
            ? currentStage === 4
              ? 'Order Picked Up'
              : currentStage === 3
              ? 'Ready for Pickup at Counter!'
              : currentStage === 2
              ? 'Kitchen is Preparing Your Order'
              : currentStage === 1
              ? 'Order Confirmed by Restaurant'
              : 'Order Placed · Waiting Confirmation'
            : currentStage === 4
            ? 'Order Completed & Served'
            : currentStage === 3
            ? 'Dishes Ready to Serve'
            : currentStage === 2
            ? 'Chef is Preparing in Kitchen'
            : currentStage === 1
            ? 'Order Confirmed by Kitchen'
            : 'Order Placed with Cashier';

          const statusSubtitle = isCancelled
            ? 'This order was cancelled. Check payment details or browse restaurants to place a new order.'
            : isHomeDelivery
            ? isDeliveryFailed
              ? 'Delivery could not be completed. Please contact the restaurant to re-attempt delivery or request support.'
              : currentStage === 5
              ? 'Delivered to your doorstep. Thank you for ordering directly with Menza!'
              : currentStage === 4
              ? 'Your order is on the way! Keep your 4-digit delivery PIN ready.'
              : currentStage === 3
              ? 'Your order is packed and awaiting dispatch with the delivery partner.'
              : currentStage === 2
              ? 'Freshly cooking your order before packing it for dispatch.'
              : 'Restaurant kitchen has received your delivery order.'
            : isSelfPickup
            ? currentStage === 4
              ? 'Collected from the pickup counter. Enjoy your meal!'
              : currentStage === 3
              ? `Show ${fulfillmentValue} at the pickup counter to collect your order.`
              : currentStage === 2
              ? 'Your order is cooking and will be packed at the pickup counter soon.'
              : 'Restaurant kitchen has queued your pickup order.'
            : currentStage === 4
            ? 'Hope you enjoyed your meal! Visit us again soon.'
            : currentStage === 3
            ? `Staff is bringing your dishes to ${activeOrderData.tableName || 'your table'}.`
            : currentStage === 2
            ? `Fresh ingredients are cooking in the pans for ${activeOrderData.tableName || 'your table'}.`
            : 'Your ticket is queued in the kitchen system.';

          const otpChars = String(activeOrderData.handoverOtp || '').trim().split('');

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-fadeIn">
              {/* LEFT COLUMN: Live Progress Banner + Fulfillment & Verification Cards */}
              <div className="lg:col-span-7 space-y-4">
                {/* Green Active Status Hero Banner with Café / Scooter Vector */}
                <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-5 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                  <div
                    className={`rounded-2xl p-4 sm:p-6 flex items-end justify-between gap-3 relative overflow-hidden ${
                      isCancelled || isDeliveryFailed
                        ? 'bg-red-50 border border-red-200/80'
                        : 'bg-gradient-to-br from-[#ECFDF3] via-[#E5FAED] to-[#DCF6E6] border border-[#CBEBD7]'
                    }`}
                  >
                    <div className="space-y-2 min-w-0 flex-1 relative z-10">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {isCancelled ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-red-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Cancelled</span>
                          </span>
                        ) : isDeliveryFailed ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-red-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Delivery Failed</span>
                          </span>
                        ) : currentStage === finalStage ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#15803D]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>Completed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#15803D]">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] animate-pulse" />
                            <span>Live Progress</span>
                          </span>
                        )}
                        {refundStatusLabel && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border ${
                              payStatusUpper === 'REFUNDED'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                          >
                            <span>{refundStatusLabel}</span>
                          </span>
                        )}
                        <span className="text-[11px] font-semibold text-[#52525B]">
                          {orderTimeFormatted}
                        </span>
                      </div>

                      <h2 className="font-display text-lg sm:text-2xl font-black text-[#18181B] tracking-tight leading-snug">
                        {statusHeadline}
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#3F4A42] leading-relaxed max-w-md">
                        {statusSubtitle}
                      </p>
                      {refundStatusLabel && (
                        <p className="text-[11px] font-semibold text-[#52525B] bg-white/80 border border-[#E5E7EB] rounded-xl px-3 py-1.5 inline-block mt-1">
                          {payStatusUpper === 'REFUNDED'
                            ? 'Your full refund has been processed to the original payment source (5–7 business days to reflect).'
                            : payStatusUpper === 'PARTIALLY_REFUNDED' || payStatusUpper === 'PARTIALLYREFUNDED'
                            ? 'A partial refund has been processed to your original payment source (5–7 business days to reflect).'
                            : 'Your refund is being processed back to your original payment source (typically 5–7 business days).'}
                        </p>
                      )}
                      {currentStage === 0 && !isCancelled && String(cleanOrderId || '') !== '1048' && (
                        <div className="pt-1">
                          {!showCancelForm ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelPhone(
                                  String(activeOrderData.customerPhone || activeOrderData.mobileNumber || '')
                                );
                                setShowCancelForm(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white/90 hover:bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-700 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel Order</span>
                            </button>
                          ) : (
                            <div className="mt-1 rounded-2xl border border-red-200 bg-white/95 p-3 space-y-2 max-w-sm">
                              <div className="text-[11px] font-bold text-red-700">
                                Cancel before kitchen accepts?
                              </div>
                              <input
                                type="tel"
                                value={cancelPhone}
                                onChange={(e) => setCancelPhone(e.target.value)}
                                placeholder="Order mobile number"
                                className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#18181B]"
                              />
                              <input
                                type="text"
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="Reason (optional)"
                                className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#18181B]"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isCancelling}
                                  onClick={handleCancelOrder}
                                  className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-60"
                                >
                                  {isCancelling ? 'Cancelling...' : 'Confirm Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isCancelling}
                                  onClick={() => setShowCancelForm(false)}
                                  className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[11px] font-semibold text-[#52525B]"
                                >
                                  Keep Order
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Clean Vector Cafe & Rider Illustration */}
                    {!isCancelled && (
                      <div
                        aria-hidden="true"
                        className="w-24 sm:w-36 shrink-0 self-end pointer-events-none select-none -mr-1 -mb-1"
                      >
                        <svg viewBox="0 0 160 100" className="w-full h-auto">
                          <ellipse cx="88" cy="90" rx="64" ry="6" fill="#C9E9D5" />
                          {/* Restaurant Stall */}
                          <rect x="92" y="34" width="54" height="52" rx="4" fill="#FFF7F2" stroke="#E8CFC2" strokeWidth="1.5" />
                          <path d="M88 34h62l-5-14H93l-5 14Z" fill="#F28A63" />
                          <path d="M88 34h12.4v5a6.2 6.2 0 0 1-12.4 0v-5Zm12.4 0h12.4v5a6.2 6.2 0 0 1-12.4 0v-5Zm12.4 0h12.4v5a6.2 6.2 0 0 1-12.4 0v-5Zm12.4 0h12.4v5a6.2 6.2 0 0 1-12.4 0v-5Zm12.4 0H150v5a6.2 6.2 0 0 1-12.4 0v-5Z" fill="#E85D04" opacity="0.9" />
                          <rect x="100" y="50" width="16" height="16" rx="2" fill="#FFE6D8" />
                          <rect x="122" y="48" width="16" height="38" rx="2" fill="#E96D44" />
                          {/* Delivery Scooter & Rider (only for Delivery) or Fresh Bowl accent */}
                          {isHomeDelivery ? (
                            <>
                              <circle cx="30" cy="80" r="9" fill="#27272A" />
                              <circle cx="30" cy="80" r="4" fill="#E4E4E7" />
                              <circle cx="68" cy="80" r="9" fill="#27272A" />
                              <circle cx="68" cy="80" r="4" fill="#E4E4E7" />
                              <path d="M24 72c0-7 8-12 18-12h15l7 14H24v-2Z" fill="#E85D04" />
                              <rect x="16" y="46" width="20" height="17" rx="3" fill="#F59E0B" />
                              <path d="M56 60l-6-16 8-4 4 12" fill="#EA580C" />
                              <circle cx="48" cy="36" r="6" fill="#FBBF24" />
                              <path d="M42 36a6 6 0 0 1 12 0h-12Z" fill="#E85D04" />
                            </>
                          ) : (
                            <>
                              <path d="M26 68h44a22 22 0 0 1-44 0Z" fill="#E85D04" />
                              <path d="M36 52c0-4 3-7 3-10m11 10c0-4 3-7 3-10m11 10c0-4 3-7 3-10" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                            </>
                          )}
                        </svg>
                      </div>
                    )}
                  </div>
                </section>

                {/* Delivery / Fulfillment Mode Strip Card */}
                <section className="rounded-3xl bg-white border border-[#EAE4DC] p-4 sm:p-5 space-y-3.5 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                  <div className="rounded-2xl border border-[#EAE4DC] bg-[#FAF7F2]/40 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[#EFF7F2] border border-[#DCECE2] text-[#15803D] flex items-center justify-center shrink-0">
                        {isHomeDelivery ? (
                          <Bike className="w-5 h-5" />
                        ) : isSelfPickup ? (
                          <ShoppingBag className="w-5 h-5" />
                        ) : (
                          <UtensilsCrossed className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#71717A]">
                          {isHomeDelivery ? 'Delivery Mode' : isSelfPickup ? 'Pickup Mode' : 'Service Mode'}
                        </div>
                        <div className="text-sm font-black text-[#18181B] truncate">
                          {isHomeDelivery ? 'Home Delivery' : isSelfPickup ? 'Self Pickup' : activeOrderData.tableName || 'Dine-In'}
                        </div>
                      </div>
                    </div>

                    <span className="px-3 py-1 rounded-full bg-white border border-[#EAE4DC] text-xs font-extrabold text-[#18181B] shrink-0 shadow-2xs tabular-nums">
                      {fulfillmentValue}
                    </span>
                  </div>

                  {/* Restaurant-Managed Self-Delivery Card */}
                  {isHomeDelivery && !isCancelled && (
                    <div className="rounded-2xl border border-[#EAE4DC] bg-white p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#EFF7F2] border border-[#DCECE2] text-[#15803D] flex items-center justify-center shrink-0">
                          <Store className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                              Delivery Managed by Restaurant
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF7F2] border border-[#DCECE2] text-[#2F4B37] text-[10.5px] font-extrabold">
                              <Store className="w-3 h-3" />
                              <span>Restaurant-Managed</span>
                            </span>
                          </div>
                          <p className="text-xs text-[#52525B] leading-relaxed">
                            {currentStage === 5
                              ? `Delivered by ${restaurantDisplayName}'s delivery arrangement.`
                              : currentStage === 4
                              ? `${restaurantDisplayName}'s delivery partner is on the way to your address. Keep your 4-digit PIN ready on arrival.`
                              : currentStage === 3
                              ? `${restaurantDisplayName} has packed your order and is preparing dispatch. Keep your 4-digit PIN ready.`
                              : `Delivery is managed directly by ${restaurantDisplayName} using its own delivery rider or an external parcel courier arranged by the restaurant.`}
                          </p>
                          {(deliveryHouseFlatFloor || deliveryAddress || deliveryLandmark) && (
                            <div className="flex items-start gap-1.5 text-[11.5px] text-[#3F3F46] pt-0.5">
                              <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                              <span className="leading-snug">
                                {[deliveryHouseFlatFloor, deliveryAddress, deliveryLandmark ? `Near ${deliveryLandmark}` : '']
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {restaurantContactPhone && (
                        <div>
                          <a
                            href={`tel:${restaurantContactPhone}`}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#EFF7F2] hover:bg-[#E2F2E8] border border-[#CBE0D2] text-xs font-extrabold text-[#15803D] transition-colors no-underline"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call Restaurant</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Delivery / Pickup Verification PIN Card */}
                  {(isHomeDelivery || isSelfPickup) && !isCancelled && activeOrderData.handoverOtp && (
                    <div className="rounded-2xl bg-[#FDF6F1] border border-[#F2DFD3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
                            activeOrderData.isHandoverOtpVerified
                              ? 'bg-[#EFF7F2] border-[#DCECE2] text-[#15803D]'
                              : 'bg-white border-[#F5E4D9] text-[#E85D04]'
                          }`}
                        >
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                              {isHomeDelivery ? 'Delivery Verification PIN' : 'Pickup Verification PIN'}
                            </span>
                            {activeOrderData.isHandoverOtpVerified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-extrabold">
                                <Check className="w-3 h-3" />
                                <span>Verified</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] text-[#52525B] mt-0.5 leading-snug">
                            {activeOrderData.isHandoverOtpVerified
                              ? 'Your order handover was verified with this PIN.'
                              : isHomeDelivery
                              ? 'Share this 4-digit PIN with your delivery partner only after receiving your order.'
                              : 'Show this 4-digit PIN at the restaurant counter when collecting your takeaway order.'}
                          </p>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border border-[#EAE4DC] shadow-2xs shrink-0 self-start sm:self-center">
                        {otpChars.map((ch, cIdx) => (
                          <span key={cIdx} className="font-mono text-lg sm:text-xl font-black text-[#18181B]">
                            {ch}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* RIGHT COLUMN: Vertical Timeline Card + Items Ordered Card */}
              <div className="lg:col-span-5 space-y-4">
                {/* 5-Step Vertical Timeline Card */}
                {!isCancelled && (
                  <section className="rounded-3xl bg-white border border-[#EAE4DC] p-5 space-y-4 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                    <div className="space-y-0">
                      {timelineSteps.map((step, idx) => {
                        const isDone = currentStage > step.id;
                        const isCurrent = currentStage === step.id;
                        const isLast = idx === timelineSteps.length - 1;
                        const Icon = step.icon;

                        return (
                          <div key={step.id} className="flex items-stretch gap-3.5">
                            <div className="flex flex-col items-center">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                  isDone
                                    ? 'bg-[#2F4B37] text-white'
                                    : isCurrent
                                    ? 'bg-[#16A34A] text-white ring-4 ring-[#DCFCE7]'
                                    : 'bg-[#FAF7F2] border border-[#E0DDD8] text-[#9CA3AF]'
                                }`}
                              >
                                {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : <Icon className="w-4 h-4" />}
                              </div>
                              {!isLast && (
                                <div
                                  className={`w-0.5 flex-1 min-h-[20px] my-1 rounded-full ${
                                    isDone ? 'bg-[#2F4B37]' : 'bg-[#EAE4DC]'
                                  }`}
                                />
                              )}
                            </div>

                            <div className={`${isLast ? 'pb-0' : 'pb-4'} pt-1 min-w-0 flex-1 flex items-center justify-between gap-2`}>
                              <div>
                                <div
                                  className={`text-[13px] font-black ${
                                    isCurrent
                                      ? 'text-[#15803D]'
                                      : isDone
                                      ? 'text-[#18181B]'
                                      : 'text-[#9CA3AF]'
                                  }`}
                                >
                                  {step.title}
                                </div>
                                <div className="text-[11px] text-[#71717A]">{step.subtitle}</div>
                              </div>
                              {isCurrent && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] text-[10.5px] font-extrabold shrink-0">
                                  Current
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Meta Strip: Paid Status + Address Pin + Refresh */}
                    <div className="pt-3.5 border-t border-[#F2EEE8] space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-extrabold text-[11px] border ${
                            isPaid
                              ? 'bg-[#EFF7F2] text-[#2F4B37] border-[#DCECE2]'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span className="uppercase">
                            {isPaid ? 'Paid' : 'Pending'} · {paymentMode || (isPaid ? 'Online' : 'Counter')}
                          </span>
                        </span>
                      </div>

                      {isHomeDelivery && deliveryAddress && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2] border border-[#EAE4DC] text-[#52525B] text-[11px] font-medium">
                          <MapPin className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
                          <span className="truncate">{deliveryAddress}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => loadOrder(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#E85D04] hover:underline cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>{refreshing ? 'Updating...' : 'Refresh Status'}</span>
                      </button>
                    </div>
                  </section>
                )}

                {/* Customer Rating & Feedback Card (post-fulfillment) */}
                {!isCancelled &&
                  ['SERVED', 'PICKEDUP', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'SETTLED'].includes(
                    String(activeOrderData.orderStatus || '').trim().toUpperCase()
                  ) && (
                    <section className="rounded-3xl bg-white border border-[#EAE4DC] p-5 space-y-3 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                      {existingReview ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-sm font-black text-[#18181B]">
                              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                              <span>Your Rating: {existingReview.overallRating}/5</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewInitialStar(existingReview.overallRating);
                                setReviewModalOpen(true);
                              }}
                              className="text-xs font-extrabold text-[#E85D04] hover:underline cursor-pointer"
                            >
                              View / Edit
                            </button>
                          </div>
                          {existingReview.comment && (
                            <p className="text-xs text-[#52525B]">&ldquo;{existingReview.comment}&rdquo;</p>
                          )}
                          {existingReview.ownerReply && (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-start gap-2">
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                              <span>
                                <strong>Restaurant Reply:</strong> {existingReview.ownerReply}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <h3 className="text-sm font-black text-[#18181B]">Enjoyed your meal?</h3>
                            <p className="text-xs text-[#71717A]">Rate your order &amp; dishes to help us improve.</p>
                          </div>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                aria-label={`Rate ${star} stars`}
                                onClick={() => {
                                  setReviewInitialStar(star);
                                  setReviewModalOpen(true);
                                }}
                                className="cursor-pointer hover:scale-110 transition-transform p-0.5"
                              >
                                <Star className="w-6 h-6 text-amber-400 hover:fill-amber-400" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                {/* Items Ordered Card */}
                <section className="rounded-3xl bg-white border border-[#EAE4DC] p-5 space-y-4 shadow-[0_8px_28px_-16px_rgba(24,24,27,0.08)]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-[#18181B]">
                      Items Ordered ({itemsList.length})
                    </h3>
                    <span className="text-[11px] font-semibold text-[#71717A]">{fulfillmentTitle}</span>
                  </div>

                  <div className="space-y-2.5">
                    {itemsList.map((it: any, idx) => {
                      const qty = Number(it.quantity || 1);
                      const unitP = Number(it.amount ?? it.unitPrice ?? it.price ?? 0);
                      const rowAmt = Number(it.totalAmount ?? unitP * qty);
                      const thumbUrl =
                        it.imageUrl && it.imageUrl !== api.IMAGE_NOT_AVAILABLE ? it.imageUrl : '';
                      return (
                        <div
                          key={idx}
                          className="rounded-2xl border border-[#EAE4DC] bg-[#FAF7F2]/60 p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={it.itemName || it.name || 'Dish'}
                                className="w-11 h-11 rounded-xl object-cover border border-[#EAE4DC] shrink-0"
                              />
                            ) : (
                              <VegBadge isVeg={it.isVeg} name={it.itemName || it.name} />
                            )}
                            <div className="min-w-0">
                              <div className="font-extrabold text-[#18181B] truncate flex items-center gap-1.5">
                                {thumbUrl && <VegBadge isVeg={it.isVeg} name={it.itemName || it.name} />}
                                <span className="truncate">
                                  {qty} × {it.itemName || it.name}
                                </span>
                              </div>
                              {it.cookingInstruction && (
                                <div className="text-[11px] text-[#71717A] italic truncate mt-0.5">
                                  &ldquo;{it.cookingInstruction}&rdquo;
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="font-black text-[#18181B] tabular-nums shrink-0 text-sm">
                            ₹{rowAmt.toFixed(0)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-baseline justify-between pt-2 border-t border-dashed border-[#E4DDD3]">
                    <span className="text-xs font-semibold text-[#71717A]">Order Total</span>
                    <strong className="text-lg font-black text-[#18181B] tabular-nums">
                      ₹{grandTotal.toFixed(2)}
                    </strong>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {onExploreMenu && (
                      <button
                        type="button"
                        onClick={() =>
                          onExploreMenu(
                            Number(activeOrderData.restaurantId),
                            Number(activeOrderData.tableId || 0)
                          )
                        }
                        className="flex-1 h-11 px-3 rounded-2xl border border-[#EAE4DC] bg-white hover:bg-[#FAF7F2] text-xs font-extrabold text-[#18181B] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#E85D04]" />
                        <span>View Menu</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveTab('receipt')}
                      className="flex-1 h-11 px-3 bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white text-xs font-extrabold rounded-2xl transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-[0_10px_22px_-8px_rgba(234,76,8,0.5)]"
                    >
                      <ReceiptText className="w-3.5 h-3.5" />
                      <span>{hasGstBifurcation ? 'View Tax Invoice' : 'View Bill'}</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>
          );
        })()}

      </main>

      {/* ========================================================================= */}
      {/* 4. MOBILE BILL ACTION DOCK (Shown only on Bill/Invoice tab)               */}
      {/* ========================================================================= */}
      {activeTab === 'receipt' && (
        <div className="fixed bottom-[76px] left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EAE5DC] p-3 shadow-lg no-print sm:hidden floating-dock">
          <div className="flex items-center gap-2 max-w-md mx-auto">
            <button
              onClick={handleOpenWhatsAppShare}
              className="flex-1 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 fill-current" />
              <span>WhatsApp Bill</span>
            </button>
            
            <button
              onClick={handlePrint}
              className="flex-1 py-3 px-3 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. INTERACTIVE WHATSAPP DISPATCH MODAL                                     */}
      {/* ========================================================================= */}
      {whatsappModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 no-print animate-fadeIn">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-300 relative">
            <button
              onClick={() => setWhatsappModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-600 fill-current" />
                <span>Send Bill to WhatsApp</span>
              </h3>
              <p className="text-xs text-slate-600">
                Enter the customer's 10-digit mobile number to deliver this restaurant bill / invoice link.
              </p>
            </div>

            <form onSubmit={handleConfirmWhatsAppModal} className="space-y-3.5 pt-1">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Recipient Mobile Number
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg px-3 py-2 bg-slate-50 focus-within:border-slate-800 focus-within:bg-white transition">
                  <span className="text-xs font-bold text-slate-600 mr-2 shrink-0">🇮🇳 +91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="98765 43210"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    autoFocus
                    className="w-full bg-transparent text-xs font-bold text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWhatsappModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Bill</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <OrderReviewModal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        order={{ ...activeOrderData, id: cleanOrderId, items: itemsList }}
        initialStar={reviewInitialStar}
        existingReview={existingReview}
        customerPhone={activeOrderData.customerPhone || activeOrderData.mobileNumber}
        customerName={activeOrderData.customerName}
        onSubmitted={(saved) => {
          setExistingReview(saved);
          showToast('Thank you for your feedback!');
        }}
      />
    </div>
  );
}
