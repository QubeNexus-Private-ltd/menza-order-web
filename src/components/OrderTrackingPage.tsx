import React, { useEffect, useState, useCallback, useMemo } from 'react';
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

// Stage progress normalizer
function getStepperStage(orderStatus?: string | null, kitchenStatus?: string | null): number {
  const os = String(orderStatus || '').toUpperCase().trim();
  const ks = String(kitchenStatus || '').toUpperCase().trim();

  if (os === 'CANCELLED' || os === 'CANCELED' || os === 'REJECTED') {
    return -1;
  }

  if (
    os === 'SETTLED' ||
    os === 'COMPLETED' ||
    os === 'SERVED' ||
    os === 'DELIVERED' ||
    os === 'PICKED_UP' ||
    ks === 'SERVED' ||
    ks === 'COMPLETED'
  ) {
    return 4;
  }

  if (
    os === 'READY' ||
    os === 'OUT_FOR_DELIVERY' ||
    os === 'DISPATCHED' ||
    ks === 'READY'
  ) {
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

// 5-Step timeline tailored by order mode
function getTimelineSteps(isHomeDelivery: boolean, isSelfPickup: boolean) {
  if (isHomeDelivery) {
    return [
      { id: 0, title: 'Placed', subtitle: 'Order received', icon: Clock },
      { id: 1, title: 'Confirmed', subtitle: 'Kitchen accepted', icon: CheckCircle2 },
      { id: 2, title: 'Preparing', subtitle: 'Chef cooking', icon: Flame },
      { id: 3, title: 'Ready / Dispatch', subtitle: 'Packed for delivery', icon: Bike },
      { id: 4, title: 'Delivered', subtitle: 'Delivered to door', icon: Check },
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
  const [loading, setLoading] = useState<boolean>(!initialOrder && !isExplicitDemo);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [signalRConnected, setSignalRConnected] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // WhatsApp Interactive Modal
  const [whatsappModalOpen, setWhatsappModalOpen] = useState<boolean>(false);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Fetch Order Data
  const loadOrder = useCallback(
    async (isManualRefresh = false) => {
      if (!cleanOrderId || isExplicitDemo) return;
      if (isManualRefresh) setRefreshing(true);
      try {
        const data = await api.getOrder(cleanOrderId);
        if (data && (data.orderId || data.id)) {
          setOrder(data);
          setError(null);
        } else if (!order) {
          setError('Order details could not be found. You can preview the sample professional bill below.');
        }
      } catch (err: any) {
        if (!order) {
          setError('Unable to load order details. You can preview the sample professional bill below.');
        }
      } finally {
        setLoading(false);
        if (isManualRefresh) setRefreshing(false);
      }
    },
    [cleanOrderId, isExplicitDemo, order]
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
  const isPlatformBilledOrder = Boolean(
    isHomeDelivery ||
      isSelfPickup ||
      Boolean(activeOrderData.isEcoSection95) ||
      Number(activeOrderData.platformFee || 0) > 0
  );
  const deliveryAddress = String(activeOrderData.deliveryAddress || '').trim();

  const subTotal = Number(activeOrderData.itemTotal || activeOrderData.subTotal || activeOrderData.orderAmount || 0);
  const cgst = Number(activeOrderData.cgstAmount || activeOrderData.cgst || 0);
  const sgst = Number(activeOrderData.sgstAmount || activeOrderData.sgst || 0);
  const deliveryFee = isHomeDelivery ? Number(activeOrderData.deliveryFee || 0) : 0;
  const deliveryGstAmount = isHomeDelivery ? Number(activeOrderData.deliveryGstAmount || 0) : 0;
  const deliveryIgstAmount = isHomeDelivery ? Number(activeOrderData.deliveryIgstAmount || 0) : 0;
  const rawDelCgst = isHomeDelivery ? Number(activeOrderData.deliveryCgstAmount || 0) : 0;
  const rawDelSgst = isHomeDelivery ? Number(activeOrderData.deliverySgstAmount || 0) : 0;
  const deliveryCgstAmount =
    isHomeDelivery && deliveryIgstAmount === 0 && rawDelCgst === 0 && rawDelSgst === 0 && deliveryGstAmount > 0
      ? Number((deliveryGstAmount / 2).toFixed(2))
      : rawDelCgst;
  const deliverySgstAmount =
    isHomeDelivery && deliveryIgstAmount === 0 && rawDelCgst === 0 && rawDelSgst === 0 && deliveryGstAmount > 0
      ? Number((deliveryGstAmount - deliveryCgstAmount).toFixed(2))
      : rawDelSgst;
  const deliveryGstPercentage = isHomeDelivery
    ? Number(activeOrderData.deliveryGstPercentage || (deliveryGstAmount > 0 ? 18 : 0))
    : 0;
  const platformFee = isPlatformBilledOrder ? Number(activeOrderData.platformFee || 0) : 0;
  const platformFeeGstAmount = isPlatformBilledOrder ? Number(activeOrderData.platformFeeGstAmount || 0) : 0;
  const platformFeeIgstAmount = isPlatformBilledOrder ? Number(activeOrderData.platformFeeIgstAmount || 0) : 0;
  const rawPfCgst = isPlatformBilledOrder ? Number(activeOrderData.platformFeeCgstAmount || 0) : 0;
  const rawPfSgst = isPlatformBilledOrder ? Number(activeOrderData.platformFeeSgstAmount || 0) : 0;
  const platformFeeCgstAmount =
    isPlatformBilledOrder && platformFeeIgstAmount === 0 && rawPfCgst === 0 && rawPfSgst === 0 && platformFeeGstAmount > 0
      ? Number((platformFeeGstAmount / 2).toFixed(2))
      : rawPfCgst;
  const platformFeeSgstAmount =
    isPlatformBilledOrder && platformFeeIgstAmount === 0 && rawPfCgst === 0 && rawPfSgst === 0 && platformFeeGstAmount > 0
      ? Number((platformFeeGstAmount - platformFeeCgstAmount).toFixed(2))
      : rawPfSgst;
  const platformFeeGstPercentage = isPlatformBilledOrder
    ? Number(activeOrderData.platformFeeGstPercentage || (platformFeeGstAmount > 0 ? 18 : 0))
    : 0;
  const tax = Number(activeOrderData.taxAmount || (cgst + sgst));
  const discount = Number(activeOrderData.discountAmount || 0);
  const foodNetTotal = Math.max(0, Number((subTotal - discount + tax).toFixed(2)));
  const platformServiceSubtotal = Number((deliveryFee + platformFee).toFixed(2));
  const platformServiceGstTotal = Number((deliveryGstAmount + platformFeeGstAmount).toFixed(2));
  const platformServiceNetTotal = Number((platformServiceSubtotal + platformServiceGstTotal).toFixed(2));
  const hasPlatformInvoice = Boolean(
    isPlatformBilledOrder &&
      (deliveryFee > 0 || platformFee > 0 || deliveryGstAmount > 0 || platformFeeGstAmount > 0)
  );
  const grandTotal = Number(
    activeOrderData.totalAmount || (foodNetTotal + platformServiceNetTotal)
  );
  const isPaid = String(activeOrderData.paymentStatus || '').toUpperCase() === 'PAID' ||
    (Boolean(activeOrderData.isSettled) && String(activeOrderData.paymentMode || '').toUpperCase() !== 'DIRECT_UPI');

  // Payment Mode Resolution: accurately extract paymentMode from the API response
  const paymentMode = (
    activeOrderData.paymentMode ||
    activeOrderData.PaymentMode ||
    activeOrderData.paymentMethod ||
    activeOrderData.PaymentMethod ||
    activeOrderData.paymentType ||
    activeOrderData.PaymentType ||
    ''
  ).toString().trim();

  // Statutory Tax & GST Bifurcation Rule:
  // Dine-In/Direct follows strictly restaurant's own GSTIN.
  // Home Delivery follows ECO Sec 9(5) when configured (registered or unregistered ECO GST) + Qubenexus 18% service invoice.
  const rawGst = activeOrderData.gstNumber;
  const cleanGst = typeof rawGst === 'string' && rawGst.trim().length > 0 ? rawGst.trim() : null;
  const isEcoSection95 = Boolean(
    activeOrderData.isEcoSection95 ?? (isPlatformBilledOrder && (Boolean(cleanGst) || cgst > 0 || sgst > 0))
  );
  const hasGstBifurcation = Boolean(
    (cleanGst || (isPlatformBilledOrder && isEcoSection95)) && (cgst > 0 || sgst > 0)
  );
  const platformLegalName = activeOrderData.platformLegalName || ENV.PLATFORM_LEGAL_NAME;
  const platformGstin = activeOrderData.platformGstin || activeOrderData.ecoGstNumber || ENV.PLATFORM_GSTIN;
  const platformStateCode = activeOrderData.platformStateCode || ENV.PLATFORM_STATE_CODE;
  const platformStateName = activeOrderData.platformStateName || ENV.PLATFORM_STATE_NAME;
  const platformAddress = activeOrderData.platformAddress || ENV.PLATFORM_ADDRESS;
  const foodInvoiceNumber =
    activeOrderData.foodInvoiceNumber ||
    activeOrderData.invoiceNumber ||
    `INV-${cleanOrderId || '1048'}`;
  const platformInvoiceNumber = activeOrderData.platformInvoiceNumber || `INV-PF-${cleanOrderId || '1048'}`;
  const foodCgstPct = Number(activeOrderData.cgstPercentage ?? (hasGstBifurcation ? 2.5 : 0));
  const foodSgstPct = Number(activeOrderData.sgstPercentage ?? (hasGstBifurcation ? 2.5 : 0));

  const orderTimeFormatted = activeOrderData.createdDateUtc || activeOrderData.createdAt
    ? new Date(activeOrderData.createdDateUtc || activeOrderData.createdAt!).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : 'Just now';

  const billUrl = typeof window !== 'undefined'
    ? window.location.href
    : `https://menzaorder.co.in/bill/${cleanOrderId || '1048'}`;

  const currentStage = getStepperStage(activeOrderData.orderStatus, activeOrderData.kitchenStatus);
  const isCancelled = currentStage === -1;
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

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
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
        platformFee,
        platformFeeGstAmount,
        platformFeeCgstAmount,
        platformFeeSgstAmount,
        platformFeeIgstAmount,
        platformFeeGstPercentage,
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
        paymentMode: paymentMode || activeOrderData.paymentMode || (isPaid ? 'CASH' : 'Pending'),
        paymentStatus: activeOrderData.paymentStatus || (isPaid ? 'PAID' : 'Pending'),
        billUrl,
        gstNumber: cleanGst || undefined,
        isEcoSection95,
        ecoGstNumber: platformGstin,
        invoiceNumber: activeOrderData.invoiceNumber || foodInvoiceNumber,
        foodInvoiceNumber,
        platformInvoiceNumber,
        platformLegalName,
        platformGstin,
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
          <div className="w-11 h-11 border-3 border-[#F2EEE8] border-t-[#D33401] rounded-full animate-spin mx-auto" />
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
              className="w-full py-3 bg-[#D33401] hover:bg-[#b82d01] text-white font-extrabold rounded-xl transition text-xs cursor-pointer flex items-center justify-center gap-2"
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

      {/* 1. Compact Inline Order Header (avoids double sticky header below MarketplaceNavbar) */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 no-print space-y-3">
        <div className="bg-white border border-[#EAE5DC] rounded-2xl px-4 py-3.5 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/orders"
              className="w-9 h-9 rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] hover:border-[#D33401] hover:text-[#D33401] text-[#18181B] flex items-center justify-center transition shrink-0 no-underline"
              title="Back to My Orders"
              aria-label="Back to My Orders"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="min-w-0">
              <h1 className="font-black text-sm sm:text-base text-[#18181B] truncate">
                {activeOrderData.restaurantName || 'Menza Restaurant'}
              </h1>
              <p className="text-xs text-[#747878] font-medium truncate flex items-center gap-1.5 mt-0.5">
                <span>Order #{cleanOrderId || '1048'}</span>
                <span>•</span>
                <span className="font-semibold text-[#3F3F46]">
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
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                signalRConnected
                  ? 'bg-[#E7F0EA] text-[#2F4B37] border-[#CBE0D2]'
                  : 'bg-[#FAF7F2] text-[#747878] border-[#EAE5DC]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${signalRConnected ? 'bg-emerald-600' : 'bg-stone-400'}`} />
              <span>{signalRConnected ? 'Live' : 'Offline'}</span>
            </span>

            <button
              type="button"
              onClick={() => loadOrder(true)}
              disabled={refreshing}
              className="w-9 h-9 border border-[#EAE5DC] bg-[#FAF7F2] rounded-xl hover:bg-white text-[#18181B] flex items-center justify-center transition cursor-pointer"
              title="Refresh Status"
              aria-label="Refresh Order Status"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#D33401]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="w-9 h-9 border border-[#EAE5DC] bg-[#FAF7F2] rounded-xl hover:bg-white text-[#18181B] flex items-center justify-center transition cursor-pointer"
              title="Share Order Link"
              aria-label="Share Order Link"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. Clean Responsive Segmented Switcher */}
        <div className="grid grid-cols-2 p-1 bg-[#EAE5DC]/70 rounded-2xl border border-[#EAE5DC] tab-switcher">
          <button
            type="button"
            onClick={() => setActiveTab('tracker')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              activeTab === 'tracker'
                ? 'bg-[#18181B] text-white shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Flame className={`w-4 h-4 shrink-0 ${activeTab === 'tracker' ? 'text-[#FF6B3D]' : 'text-[#D33401]'}`} />
            <span className="truncate">Live Track</span>
            <span className={`hidden sm:inline text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
              activeTab === 'tracker' ? 'bg-white/15 text-amber-200' : 'bg-white text-[#52525B]'
            }`}>
              {isCancelled ? 'Cancelled' : timelineSteps[Math.max(0, currentStage)]?.title || 'Active'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('receipt')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              activeTab === 'receipt'
                ? 'bg-[#18181B] text-white shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <IndianRupee className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="truncate">{hasGstBifurcation ? 'Tax Invoice' : 'Bill'}</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
              activeTab === 'receipt' ? 'bg-white/15 text-amber-200' : 'bg-white text-[#18181B]'
            }`}>
              ₹{grandTotal.toFixed(0)}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Main Content Container */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">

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
                    : 'Retail Bill / Receipt (Net total is inclusive of all taxes)'}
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
                  {isPlatformBilledOrder
                    ? (hasGstBifurcation ? 'Invoice 1 · Restaurant Food Tax Invoice (u/s 9(5))' : 'Invoice 1 · Restaurant Food Supply Bill')
                    : (hasGstBifurcation ? 'Tax Invoice / Retail Bill' : 'Retail Bill / Cash Receipt')}
                </span>
                <span>Original for Recipient</span>
              </div>

              {/* Establishment Details Block */}
              <div className="text-center space-y-1 border-b-2 border-slate-800 pb-4">
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-900">
                  {activeOrderData.restaurantName || 'Menza Restaurant'}
                </h2>
                
                {(activeOrderData.address || activeOrderData.city) && (
                  <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
                    {[activeOrderData.address, activeOrderData.city, activeOrderData.state].filter(Boolean).join(', ')}
                  </p>
                )}

                <div className="flex items-center justify-center gap-4 text-xs text-slate-700 pt-1 flex-wrap font-medium">
                  {cleanGst ? (
                    <span>Restaurant GSTIN: <strong className="text-slate-900 font-bold">{cleanGst}</strong></span>
                  ) : isPlatformBilledOrder && hasGstBifurcation ? (
                    <span>Supplier Status: <strong className="text-slate-900 font-bold">Unregistered (Tax Discharged by ECO u/s 9(5))</strong></span>
                  ) : null}
                  {isPlatformBilledOrder && isEcoSection95 && platformGstin ? (
                    <span>ECO GSTIN ({platformLegalName}): <strong className="text-slate-900 font-bold">{platformGstin}</strong></span>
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
                        {paymentMode || (isPaid ? 'CASH' : 'PENDING')}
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

                  {/* GST Tax Breakup Mini Box OR Inclusive of all taxes Notice */}
                  {hasGstBifurcation ? (
                    <div className="pt-2 border-t border-slate-200 text-[11px] space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        GST Breakup Summary (SAC 996331 - {Number(activeOrderData.cgstPercentage ?? 2.5) + Number(activeOrderData.sgstPercentage ?? 2.5)}% GST):
                      </div>
                      <div className="grid grid-cols-3 gap-1 bg-white p-2 rounded border border-slate-200 text-center font-medium">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Taxable Val</span>
                          <strong>₹{(subTotal - discount).toFixed(2)}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">CGST ({activeOrderData.cgstPercentage ?? 2.5}%)</span>
                          <strong>₹{cgst.toFixed(2)}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">SGST ({activeOrderData.sgstPercentage ?? 2.5}%)</span>
                          <strong>₹{sgst.toFixed(2)}</strong>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-200">
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Net total is inclusive of all taxes.</span>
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

                  {hasGstBifurcation ? (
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
                  ) : (
                    <div className="flex justify-between py-1.5 border-t border-slate-100 text-emerald-700 text-xs font-semibold">
                      <span>Taxes & Duties:</span>
                      <span>Net total is inclusive of all taxes</span>
                    </div>
                  )}

                  <div className="flex justify-between py-0.5 border-t border-slate-200 text-slate-500">
                    <span>Round Off (+/-):</span>
                    <span className="tabular-nums font-medium">₹0.00</span>
                  </div>

                  {/* Invoice 1 Total Double Border Line */}
                  <div className="border-t-2 border-b-4 border-double border-slate-900 py-2.5 mt-2 flex justify-between items-baseline">
                    <span className="font-black text-sm uppercase tracking-tight text-slate-900">
                      {hasPlatformInvoice
                        ? 'Food Invoice Total:'
                        : (hasGstBifurcation ? 'Net Invoice Amount:' : 'Net Payable Amount:')}
                    </span>
                    <span className="font-black text-xl sm:text-2xl text-slate-900 tabular-nums tracking-tight">
                      ₹{(hasPlatformInvoice ? foodNetTotal : grandTotal).toFixed(2)}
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
                  {isPlatformBilledOrder && isEcoSection95 && hasGstBifurcation
                    ? `Tax collected and payable by ${platformLegalName} (ECO) u/s 9(5) of CGST Act, 2017.`
                    : 'Thank you for dining with us! Please visit again. 🙏'}
                </p>
              </div>

            </div>

            {/* ===================================================================== */}
            {/* INVOICE 2: QUBENEXUS DELIVERY & PLATFORM FEE TAX INVOICE (DELIVERY)  */}
            {/* ===================================================================== */}
            {hasPlatformInvoice && (
              <div className="printable-invoice-sheet bg-white border-2 border-slate-400 rounded-xl shadow-lg p-6 sm:p-9 space-y-5 mt-4">
                <div className="bg-slate-800 text-white px-4 py-2 rounded-t-md flex items-center justify-between text-[11px] font-bold uppercase tracking-wider -mx-6 sm:-mx-9 -mt-6 sm:-mt-9 mb-4">
                  <span>
                    {isHomeDelivery
                      ? 'Invoice 2 · Tax Invoice · Delivery & Platform Services'
                      : 'Invoice 2 · Tax Invoice · Platform Convenience Services'}
                  </span>
                  <span>Original for Recipient</span>
                </div>

                <div className="text-center space-y-1 border-b-2 border-slate-800 pb-4">
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-slate-900">
                    {platformLegalName}
                  </h2>
                  {platformAddress && (
                    <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
                      {platformAddress}
                    </p>
                  )}
                  <div className="flex items-center justify-center gap-4 text-xs text-slate-700 pt-1 flex-wrap font-medium">
                    <span>GSTIN: <strong className="text-slate-900 font-bold">{platformGstin}</strong></span>
                    <span>State: <strong className="text-slate-900">{platformStateName} ({platformStateCode})</strong></span>
                    <span>Invoice No: <strong className="text-slate-900">{platformInvoiceNumber}</strong></span>
                  </div>
                </div>

                <div className="overflow-x-auto border-2 border-slate-300 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b-2 border-slate-400 text-slate-800 font-bold uppercase tracking-wider">
                        <th className="py-2.5 px-3 border-r border-slate-300">Service Description</th>
                        <th className="py-2.5 px-2.5 text-center w-24 border-r border-slate-300">SAC</th>
                        <th className="py-2.5 px-3 text-right w-24 border-r border-slate-300">Taxable (₹)</th>
                        <th className="py-2.5 px-3 text-right w-28 border-r border-slate-300">GST (18%)</th>
                        <th className="py-2.5 px-3 text-right w-28">Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(deliveryFee > 0 || deliveryGstAmount > 0) && (
                        <tr>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-900">
                            Home Delivery &amp; Logistics Service
                          </td>
                          <td className="py-2.5 px-2.5 text-center border-r border-slate-200 font-semibold text-slate-600">
                            996812
                          </td>
                          <td className="py-2.5 px-3 text-right border-r border-slate-200 tabular-nums">
                            ₹{deliveryFee.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right border-r border-slate-200 tabular-nums">
                            ₹{deliveryGstAmount.toFixed(2)} ({deliveryGstPercentage}% {deliveryIgstAmount > 0 ? 'IGST' : 'CGST+SGST'})
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                            ₹{(deliveryFee + deliveryGstAmount).toFixed(2)}
                          </td>
                        </tr>
                      )}
                      {platformFee > 0 && (
                        <tr>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-900">
                            Platform Convenience &amp; Technology Fee
                          </td>
                          <td className="py-2.5 px-2.5 text-center border-r border-slate-200 font-semibold text-slate-600">
                            998599
                          </td>
                          <td className="py-2.5 px-3 text-right border-r border-slate-200 tabular-nums">
                            ₹{platformFee.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right border-r border-slate-200 tabular-nums">
                            ₹{platformFeeGstAmount.toFixed(2)} ({platformFeeGstPercentage}% {platformFeeIgstAmount > 0 ? 'IGST' : 'CGST+SGST'})
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                            ₹{(platformFee + platformFeeGstAmount).toFixed(2)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start pt-1">
                  <div className="sm:col-span-6 space-y-2 text-xs text-slate-600 border border-slate-200 p-3.5 rounded-lg bg-slate-50/60">
                    <div>
                      <span className="font-bold text-slate-700 block uppercase text-[10px] tracking-wider">
                        Platform Service Invoice Amount (in words):
                      </span>
                      <strong className="text-slate-900 italic font-serif text-xs sm:text-sm">
                        {numberToWordsINR(platformServiceNetTotal)}
                      </strong>
                    </div>
                    <div className="pt-2 border-t border-slate-200 text-[11px] space-y-0.5 text-slate-500">
                      <p>• Linked Order Ticket: ORD-{cleanOrderId || '1048'}</p>
                      <p>• Place of Supply State Code: {activeOrderData.placeOfSupplyStateCode || platformStateCode}</p>
                      <p className="font-medium text-slate-600">
                        Certified computer-generated tax invoice issued by {platformLegalName} u/s 31 of CGST Act, 2017.
                      </p>
                    </div>
                  </div>

                  <div className="sm:col-span-6 space-y-1.5 text-xs text-slate-700 border-2 border-slate-300 p-3.5 rounded-lg bg-white">
                    <div className="flex justify-between py-0.5">
                      <span className="font-medium">Platform Taxable Value:</span>
                      <strong className="text-slate-900 tabular-nums font-bold">₹{platformServiceSubtotal.toFixed(2)}</strong>
                    </div>
                    {(deliveryIgstAmount + platformFeeIgstAmount) > 0 ? (
                      <div className="flex justify-between py-0.5">
                        <span className="font-medium">IGST @ 18%:</span>
                        <strong className="text-slate-900 tabular-nums font-bold">
                          ₹{(deliveryIgstAmount + platformFeeIgstAmount).toFixed(2)}
                        </strong>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between py-0.5">
                          <span className="font-medium">CGST @ 9%:</span>
                          <strong className="text-slate-900 tabular-nums font-bold">
                            ₹{(deliveryCgstAmount + platformFeeCgstAmount).toFixed(2)}
                          </strong>
                        </div>
                        <div className="flex justify-between py-0.5">
                          <span className="font-medium">SGST @ 9%:</span>
                          <strong className="text-slate-900 tabular-nums font-bold">
                            ₹{(deliverySgstAmount + platformFeeSgstAmount).toFixed(2)}
                          </strong>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between py-1 border-t border-slate-200 font-bold text-slate-900">
                      <span>Platform Service Invoice Total:</span>
                      <span className="tabular-nums">₹{platformServiceNetTotal.toFixed(2)}</span>
                    </div>
                    <div className="border-t-2 border-b-4 border-double border-slate-900 py-2.5 mt-2 flex justify-between items-baseline">
                      <span className="font-black text-sm uppercase tracking-tight text-slate-900">
                        Total Combined Payment (Inv 1 + 2):
                      </span>
                      <span className="font-black text-xl sm:text-2xl text-slate-900 tabular-nums tracking-tight">
                        ₹{grandTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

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
            : isHomeDelivery
            ? currentStage === 4
              ? 'Order Delivered'
              : currentStage === 3
              ? 'Packed & Out for Delivery'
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
            ? currentStage === 4
              ? 'Delivered to your doorstep. Thank you for ordering directly with Menza!'
              : currentStage === 3
              ? 'Your order has been packed and dispatched for delivery.'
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

          const progressPct = isCancelled
            ? 0
            : Math.min(100, Math.max(0, (currentStage / (timelineSteps.length - 1)) * 100));

          return (
            <div className="space-y-4 animate-fadeIn">
              {/* Card 1: Live Status Hero + Responsive Stepper */}
              <section className="bg-white border border-[#EAE5DC] rounded-3xl overflow-hidden shadow-2xs">
                {/* Warm Status Header Banner */}
                <div
                  className={`p-5 sm:p-7 border-b border-[#F2EEE8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCancelled
                      ? 'bg-red-50/70'
                      : currentStage === 4
                      ? 'bg-[#E7F0EA]/60'
                      : 'bg-[#FFF7F4]/80'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isCancelled ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10.5px] font-extrabold uppercase tracking-wider">
                          <AlertCircle className="w-3 h-3" />
                          Cancelled
                        </span>
                      ) : currentStage === 4 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E7F0EA] border border-[#CBE0D2] text-[#2F4B37] text-[10.5px] font-extrabold uppercase tracking-wider">
                          <CheckCircle2 className="w-3 h-3 text-[#3E5845]" />
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-[#FFDCD0] text-[#D33401] text-[10.5px] font-extrabold uppercase tracking-wider shadow-2xs">
                          <span className="w-2 h-2 rounded-full bg-[#D33401] animate-pulse" />
                          Live Progress
                        </span>
                      )}

                      <span className="text-[11px] font-bold text-[#747878]">
                        {orderTimeFormatted}
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-tight">
                      {statusHeadline}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed max-w-xl">
                      {statusSubtitle}
                    </p>
                  </div>

                  {/* Clean Fulfillment Token / Table Pill */}
                  <div className="rounded-2xl bg-white border border-[#EAE5DC] px-4 py-3 text-left sm:text-right shrink-0 shadow-2xs">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#747878] block">
                      {fulfillmentTitle}
                    </span>
                    <strong className="text-base sm:text-lg font-black text-[#18181B] block font-mono mt-0.5">
                      {fulfillmentValue}
                    </strong>
                  </div>
                </div>

                {/* Stepper Section */}
                {!isCancelled && (
                  <div className="p-5 sm:p-7 space-y-6">
                    {/* Desktop / Tablet Horizontal 5-Step Progress Rail */}
                    <div className="hidden sm:block py-2">
                      <div className="relative">
                        <div className="absolute top-5 left-[10%] right-[10%] h-1.5 bg-[#EAE5DC] rounded-full" />
                        <div
                          className="absolute top-5 left-[10%] h-1.5 bg-[#3E5845] rounded-full transition-all duration-500"
                          style={{ width: `${(progressPct / 100) * 80}%` }}
                        />

                        <div className="grid grid-cols-5 gap-2 relative z-10">
                          {timelineSteps.map((step) => {
                            const isDone = currentStage > step.id;
                            const isCurrent = currentStage === step.id;
                            const Icon = step.icon;

                            const circleClass = isDone
                              ? 'bg-[#3E5845] text-white border-2 border-[#3E5845]'
                              : isCurrent
                              ? 'bg-[#D33401] text-white ring-4 ring-[#FFF1EC] border-2 border-[#D33401] scale-110 shadow-sm'
                              : 'bg-white text-[#9CA3AF] border-2 border-[#E0DDD8]';

                            return (
                              <div key={step.id} className="flex flex-col items-center text-center">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${circleClass}`}>
                                  {isDone ? <Check className="w-4.5 h-4.5 stroke-[3]" /> : <Icon className="w-4 h-4" />}
                                </div>
                                <span
                                  className={`text-xs mt-2.5 font-extrabold ${
                                    isCurrent
                                      ? 'text-[#D33401]'
                                      : isDone
                                      ? 'text-[#18181B]'
                                      : 'text-[#9CA3AF]'
                                  }`}
                                >
                                  {step.title}
                                </span>
                                <span className="text-[10.5px] text-[#747878] mt-0.5 leading-tight">
                                  {step.subtitle}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Mobile Vertical Timeline (Clean & Spacious on Small Screens) */}
                    <div className="sm:hidden space-y-0">
                      {timelineSteps.map((step, idx) => {
                        const isDone = currentStage > step.id;
                        const isCurrent = currentStage === step.id;
                        const isLast = idx === timelineSteps.length - 1;
                        const Icon = step.icon;

                        return (
                          <div key={step.id} className="flex items-stretch gap-3.5">
                            <div className="flex flex-col items-center">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                  isDone
                                    ? 'bg-[#3E5845] text-white'
                                    : isCurrent
                                    ? 'bg-[#D33401] text-white ring-4 ring-[#FFF1EC]'
                                    : 'bg-[#FAF7F2] border border-[#E0DDD8] text-[#9CA3AF]'
                                }`}
                              >
                                {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : <Icon className="w-3.5 h-3.5" />}
                              </div>
                              {!isLast && (
                                <div
                                  className={`w-0.5 flex-1 my-1 rounded-full ${
                                    isDone ? 'bg-[#3E5845]' : 'bg-[#EAE5DC]'
                                  }`}
                                />
                              )}
                            </div>

                            <div className={`${isLast ? 'pb-0' : 'pb-4'} pt-1 min-w-0 flex-1 flex items-center justify-between gap-2`}>
                              <div>
                                <div
                                  className={`text-xs font-extrabold ${
                                    isCurrent
                                      ? 'text-[#D33401]'
                                      : isDone
                                      ? 'text-[#18181B]'
                                      : 'text-[#9CA3AF]'
                                  }`}
                                >
                                  {step.title}
                                </div>
                                <div className="text-[11px] text-[#747878]">{step.subtitle}</div>
                              </div>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FFF1EC] text-[#D33401] text-[10px] font-extrabold shrink-0">
                                  Current
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Meta Strip: Payment + Delivery Pin / Live Connection */}
                    <div className="pt-4 border-t border-[#F2EEE8] flex flex-wrap items-center justify-between gap-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-extrabold text-[11px] border ${
                            isPaid
                              ? 'bg-[#E7F0EA] text-[#2F4B37] border-[#CBE0D2]'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {isPaid ? 'Paid' : 'Pending'} · {paymentMode || (isPaid ? 'Online' : 'Counter')}
                          </span>
                        </span>

                        {isHomeDelivery && deliveryAddress && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF7F2] border border-[#EAE5DC] text-[#52525B] text-[11px] font-semibold max-w-full sm:max-w-xs truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
                            <span className="truncate">{deliveryAddress}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => loadOrder(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#D33401] hover:underline cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>{refreshing ? 'Updating...' : 'Refresh Status'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Card 2: Ordered Dishes & Actions */}
              <section className="bg-white border border-[#EAE5DC] rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xs">
                <h3 className="text-sm font-black text-[#18181B]">
                  Items Ordered ({itemsList.length})
                </h3>

                <div className="divide-y divide-[#F2EEE8] rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2]/50">
                  {itemsList.map((it, idx) => {
                    const qty = Number(it.quantity || 1);
                    const unitP = Number(it.amount ?? it.unitPrice ?? it.price ?? 0);
                    const rowAmt = Number(it.totalAmount ?? unitP * qty);
                    return (
                      <div key={idx} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="mt-0.5">
                            <VegBadge isVeg={it.isVeg} name={it.itemName || it.name} />
                          </span>
                          <div className="min-w-0">
                            <div className="font-extrabold text-[#18181B] truncate">
                              {qty}× {it.itemName || it.name}
                            </div>
                            {it.cookingInstruction && (
                              <div className="text-[11px] text-[#747878] italic truncate mt-0.5">
                                “{it.cookingInstruction}”
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-black text-[#18181B] tabular-nums shrink-0">
                          ₹{rowAmt.toFixed(0)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs">
                    <span className="text-[#747878]">Order Total </span>
                    <strong className="text-base font-black text-[#18181B] tabular-nums ml-1">
                      ₹{grandTotal.toFixed(2)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {onExploreMenu && (
                      <button
                        type="button"
                        onClick={() =>
                          onExploreMenu(
                            Number(activeOrderData.restaurantId),
                            Number(activeOrderData.tableId || 0)
                          )
                        }
                        className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl border border-[#E0DDD8] bg-white hover:bg-[#FAF7F2] text-xs font-extrabold text-[#18181B] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#D33401]" />
                        <span>View Menu</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveTab('receipt')}
                      className="flex-1 sm:flex-initial py-2.5 px-4 bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold rounded-xl transition cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <ReceiptText className="w-3.5 h-3.5" />
                      <span>{hasGstBifurcation ? 'View Tax Invoice' : 'View Bill'}</span>
                    </button>
                  </div>
                </div>
              </section>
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
                Enter the customer's 10-digit mobile number to deliver this official tax invoice & PDF link.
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

    </div>
  );
}
