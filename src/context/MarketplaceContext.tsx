import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as api from '../services/api';
import { ENV } from '../config/env';
import * as signalrService from '../services/signalr';
import { logger } from '../services/logger';
import { Order, MenuItem } from '../types';
import {
  getEffectiveOrderStatus,
  isTerminalOrderStatus,
  shouldAcceptOrderStatusUpdate,
} from '@shared/orderStatus';
import { checkCartStoreConflict } from '@shared/cartUtils';
import {
  getStoreClosedMessage,
  isStoreAcceptingOrders,
  normalizeStoreOperatingStatus,
} from '@shared/storeStatusUtils';
import {
  isCashfreeStatusFailed,
  isCashfreeStatusPaid,
  normalizeGatewayStatus,
} from '@shared/paymentUtils';

export type OrderModeIntent = 'dinein' | 'delivery' | 'takeaway';

export interface CustomerLocationState {
  lat: number;
  lng: number;
  label: string;
  city?: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface PendingCartAddition {
  item: MenuItem;
  quantity: number;
  variant?: any;
  modifiers?: any[];
  cookingInstruction?: string;
  targetRestaurantId: number;
  targetEncryptedRestaurantId: string;
  targetRestaurantName: string;
}

export interface ReplaceCartConflictState {
  existingRestaurantId: number;
  existingRestaurantName: string;
  pendingAddition: PendingCartAddition;
}

interface MarketplaceContextValue {
  // Navigation & intent
  preferredOrderMode: OrderModeIntent;
  setPreferredOrderMode: (mode: OrderModeIntent) => void;

  // Location & Customer Auth
  customerLocation: CustomerLocationState | null;
  setCustomerLocation: (loc: CustomerLocationState | null, persist?: boolean) => void;
  selectedDeliveryAddress: any | null;
  setSelectedDeliveryAddress: (addr: any | null) => void;
  savedCustomer: any;
  setSavedCustomerState: (cust: any) => void;
  logoutCustomer: () => void;

  // Active Restaurant Catalog & Table
  catalog: any;
  storeOperatingStatus: any;
  storeStatusRefreshing: boolean;
  refreshStoreOperatingStatus: (
    restaurantIdOverride?: number,
    options?: { silent?: boolean }
  ) => Promise<any>;
  activeTable: any;
  activeEncRestId: string;
  activeTableId: string | number | null;
  catalogLoading: boolean;
  catalogError: 'network' | 'invalid' | null;
  menuSearchQuery: string;
  setMenuSearchQuery: (q: string) => void;
  loadRestaurantCatalog: (
    encId: string,
    tableId?: string | number | null,
    options?: { navigateToStore?: boolean; silent?: boolean }
  ) => Promise<any>;
  clearActiveStore: () => void;

  // Cart (Single-Store Active Cart)
  cart: any;
  cartItems: any[];
  requestAddToCart: (
    item: MenuItem,
    opts?: {
      quantity?: number;
      variant?: any;
      modifiers?: any[];
      cookingInstruction?: string;
      overrideCatalog?: any;
    }
  ) => Promise<boolean>;
  confirmReplaceCart: () => Promise<void>;
  dismissReplaceCart: () => void;
  replaceCartConflict: ReplaceCartConflictState | null;
  updateCartItemQuantity: (itemId: number, quantity: number, lineKey?: string, cookingInstruction?: string) => Promise<void>;
  clearCart: () => Promise<void>;
  reorderItems: (order: Order) => Promise<void>;

  // Live Tracking & Orders
  activeOrder: Order | null;
  setActiveOrderState: (order: Order | null) => void;
  localOrders: Order[];
  refreshOrderById: (orderId: string | number, silent?: boolean) => Promise<Order | null>;
  refreshOrdersList: () => Promise<void>;

  // Global UI State & Modals
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  scannerOpen: boolean;
  setScannerOpen: (open: boolean) => void;
  waiterOpen: boolean;
  setWaiterOpen: (open: boolean) => void;
  locationModalOpen: boolean;
  setLocationModalOpen: (open: boolean) => void;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  handleCallWaiter: (note?: string, type?: string) => Promise<void>;
  handleRequestBill: (note?: string) => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [preferredOrderMode, setPreferredOrderModeState] = useState<OrderModeIntent>(() => {
    try {
      const raw = sessionStorage.getItem('menza_preferred_order_mode');
      if (raw === 'dinein' || raw === 'delivery' || raw === 'takeaway') return raw;
    } catch {}
    return 'delivery';
  });
  const setPreferredOrderMode = useCallback((mode: OrderModeIntent) => {
    setPreferredOrderModeState(mode);
    try {
      sessionStorage.setItem('menza_preferred_order_mode', mode);
    } catch {}
  }, []);
  const [customerLocation, setCustomerLocationState] = useState<CustomerLocationState | null>(() =>
    api.getLastCustomerLocation()
  );
  const [selectedDeliveryAddress, setSelectedDeliveryAddressState] = useState<any | null>(() => {
    try {
      const raw = sessionStorage.getItem('menza_selected_delivery_address');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [savedCustomer, setSavedCustomerState] = useState<any>(() => api.getSavedCustomer());

  // Storefront state
  const [catalog, setCatalog] = useState<any>(null);
  const [storeOperatingStatus, setStoreOperatingStatus] = useState<any>(null);
  const [storeStatusRefreshing, setStoreStatusRefreshing] = useState<boolean>(false);
  const [activeTable, setActiveTable] = useState<any>(null);
  const [activeEncRestId, setActiveEncRestId] = useState<string>('');
  const [activeTableId, setActiveTableId] = useState<string | number | null>(null);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<'network' | 'invalid' | null>(null);
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');

  // Cart state
  const [cart, setCart] = useState<any>(null);
  const [cartItems, setCartItems] = useState<any[]>([]);
  const [replaceCartConflict, setReplaceCartConflict] = useState<ReplaceCartConflictState | null>(null);

  // Orders & SignalR state
  const [activeOrder, setActiveOrder] = useState<Order | null>(() => api.getSavedActiveOrder());
  const [localOrders, setLocalOrders] = useState<Order[]>(() => api.getLocalOrders());

  // Global UI modals & toasts
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [waiterOpen, setWaiterOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeOrderRef = useRef<Order | null>(activeOrder);
  const catalogRef = useRef<any>(catalog);
  const catalogRequestIdRef = useRef<number>(0);

  useEffect(() => {
    activeOrderRef.current = activeOrder;
  }, [activeOrder]);

  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const setCustomerLocation = useCallback(
    (loc: CustomerLocationState | null, persist = true) => {
      setCustomerLocationState(loc);
      if (persist) {
        if (loc) api.saveLastCustomerLocation(loc);
        else api.clearLastCustomerLocation();
      }
    },
    []
  );

  const setSelectedDeliveryAddress = useCallback((addr: any | null) => {
    setSelectedDeliveryAddressState(addr);
    try {
      if (addr) {
        sessionStorage.setItem('menza_selected_delivery_address', JSON.stringify(addr));
      } else {
        sessionStorage.removeItem('menza_selected_delivery_address');
      }
    } catch {}
  }, []);

  const logoutCustomer = useCallback(() => {
    api.clearCustomerAuth();
    setSavedCustomerState(null);
    setSelectedDeliveryAddress(null);
    showToast('Signed out from your account.', 'info');
  }, [showToast, setSelectedDeliveryAddress]);

  const syncCartState = useCallback((updatedCart: any) => {
    if (!updatedCart) {
      setCart(null);
      setCartItems([]);
      return;
    }
    setCart(updatedCart);
    setCartItems(Array.isArray(updatedCart.items) ? updatedCart.items : []);
  }, []);

  // Load initial cart & recover Razorpay/Cashfree pending orders once on mount
  useEffect(() => {
    let mounted = true;
    const mountRequestId = catalogRequestIdRef.current;
    (async () => {
      try {
        const loaded = await api.getCart();
        // Avoid overwriting a cart reset triggered by a QR/store load that fired concurrently on mount
        if (mounted && loaded && mountRequestId === catalogRequestIdRef.current) {
          syncCartState(loaded);
        }
      } catch {}
    })();

    // Recover orphaned Razorpay transactions that timed out before order creation
    if (typeof localStorage !== 'undefined') {
      (async () => {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('pending_rzp_order_')) continue;
            const raw = localStorage.getItem(k);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            const rzpOrderId = parsed?.razorpayOrderId || k.replace('pending_rzp_order_', '');
            if (!rzpOrderId) continue;

            const statusRes = await api.getRazorpayPaymentStatus(rzpOrderId).catch(() => null);
            const isPaid =
              statusRes &&
              (isCashfreeStatusPaid(statusRes) ||
                String(statusRes?.status || '').toLowerCase() === 'paid' ||
                statusRes?.captured === true);

            if (isPaid && parsed?.orderPayload) {
              const placed = await api.placeOrder({
                ...parsed.orderPayload,
                paymentMode: 'RAZORPAY',
                paymentStatus: 'Paid',
                orderStatus: 'Confirmed',
                paymentOrderId: rzpOrderId,
                razorpayOrderId: rzpOrderId,
              });
              const newId = placed?.id || placed?.orderId || placed?.data?.id;
              if (newId) {
                localStorage.removeItem(k);
                setActiveOrder(placed?.data || placed);
                showToast(`Recovered your paid Order #${newId}!`, 'success');
              }
            } else if (isCashfreeStatusFailed(statusRes)) {
              localStorage.removeItem(k);
            }
          }
        } catch {}
      })();
    }

    return () => {
      mounted = false;
    };
  }, [syncCartState, showToast]);

  // Load store catalog cleanly without silently falling back to Restaurant #1
  const loadRestaurantCatalog = useCallback(
    async (
      encId: string,
      tableId: string | number | null = null,
      options: { navigateToStore?: boolean; silent?: boolean } = {}
    ) => {
      const cleanEnc = (encId || '').trim();
      if (!cleanEnc) return null;

      const requestId = ++catalogRequestIdRef.current;
      setCatalogLoading(true);
      setCatalogError(null);

      try {
        const data = await api.getMenuCatalogByEncryptedId(cleanEnc, tableId);
        // Ignore superseded responses from rapid restaurant switching / repeated QR scans
        if (requestId !== catalogRequestIdRef.current) return null;

        if (!data || !Array.isArray(data.items) || data.items.length === 0) {
          setCatalogError('invalid');
          if (!options.silent) {
            showToast('Restaurant menu not found or link expired.', 'error');
          }
          return null;
        }

        // Enforce strict single-restaurant-per-cart rule centrally before exposing the new storefront
        const cartSwitch = await api.ensureCartForRestaurant(
          data.restaurantId,
          data.restaurantName || ''
        );
        if (requestId !== catalogRequestIdRef.current) return null;
        syncCartState(cartSwitch.cart);
        if (cartSwitch.wasCleared) {
          setReplaceCartConflict(null);
          setCartDrawerOpen(false);
          if (!options.silent) {
            showToast(
              cartSwitch.previousRestaurantName
                ? `Your cart from ${cartSwitch.previousRestaurantName} was cleared for ${data.restaurantName}.`
                : `Started a fresh cart for ${data.restaurantName}.`,
              'info'
            );
          }
        }

        setCatalog(data);
        setActiveEncRestId(data.encryptedRestaurantId || cleanEnc);
        setActiveTableId(tableId ?? null);
        if (tableId) {
          setPreferredOrderMode('dinein');
          try {
            localStorage.setItem('menza_last_table_id', String(tableId));
          } catch {}
        } else {
          try {
            localStorage.removeItem('menza_last_table_id');
          } catch {}
        }

        api.saveRecentRestaurant(data);

        // Fetch store profile (including activeTable) & authoritative operating status in parallel
        try {
          const [prof, op] = await Promise.all([
            api.getStoreProfile(
              data.encryptedRestaurantId || cleanEnc,
              data.restaurantId,
              tableId ? String(tableId) : null,
              tableId ? String(tableId) : null
            ),
            api.getStoreOperatingStatus(data.restaurantId),
          ]);
          if (requestId !== catalogRequestIdRef.current) return null;
          const mergedStatus = normalizeStoreOperatingStatus(op || prof, prof || null);
          setStoreOperatingStatus(mergedStatus);
          setActiveTable(prof?.activeTable || data.activeTable || null);
        } catch {
          if (requestId !== catalogRequestIdRef.current) return null;
          setActiveTable(data.activeTable || null);
        }

        if (options.navigateToStore) {
          const baseStorePath =
            !ENV.ENABLE_MARKETPLACE_LANDING && data.storeSlug
              ? `/${encodeURIComponent(data.storeSlug)}`
              : `/store/${encodeURIComponent(data.encryptedRestaurantId || cleanEnc)}`;
          const targetPath = tableId
            ? `${baseStorePath}/table/${encodeURIComponent(String(tableId))}`
            : baseStorePath;
          navigate(targetPath);
        }

        return data;
      } catch (err: any) {
        if (requestId !== catalogRequestIdRef.current) return null;
        const isNet = !navigator.onLine || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED' || err?.response?.status >= 500;
        setCatalogError(isNet ? 'network' : 'invalid');
        if (!options.silent) {
          showToast(
            isNet
              ? 'Network error loading restaurant menu. Please check your connection and retry.'
              : 'Menu link expired or unavailable.',
            'error'
          );
        }
        return null;
      } finally {
        if (requestId === catalogRequestIdRef.current) {
          setCatalogLoading(false);
        }
      }
    },
    [navigate, showToast, syncCartState]
  );

  const refreshStoreOperatingStatus = useCallback(
    async (restaurantIdOverride?: number, options: { silent?: boolean } = {}) => {
      const rId = Number(
        restaurantIdOverride ||
          catalogRef.current?.restaurantId ||
          activeOrderRef.current?.restaurantId ||
          0
      );
      if (!rId) return null;
      if (!options.silent) setStoreStatusRefreshing(true);
      try {
        const op = await api.getStoreOperatingStatus(rId);
        if (op) {
          let normalized: any = null;
          setStoreOperatingStatus((prev: any) => {
            normalized = normalizeStoreOperatingStatus(op, prev);
            return normalized;
          });
          if (!options.silent) {
            const open = isStoreAcceptingOrders(op);
            showToast(
              open ? 'Restaurant is open and accepting orders.' : getStoreClosedMessage(op),
              open ? 'success' : 'warning'
            );
          }
          return normalized || op;
        }
        if (!options.silent) {
          showToast('Unable to refresh restaurant status right now.', 'error');
        }
        return null;
      } catch {
        if (!options.silent) {
          showToast('Unable to refresh restaurant status right now.', 'error');
        }
        return null;
      } finally {
        if (!options.silent) setStoreStatusRefreshing(false);
      }
    },
    [showToast]
  );

  const clearActiveStore = useCallback(() => {
    setCatalog(null);
    setStoreOperatingStatus(null);
    setActiveTable(null);
    setActiveTableId(null);
    setActiveEncRestId('');
    setCatalogError(null);
  }, []);

  const executeAddToCart = useCallback(
    async (payload: PendingCartAddition) => {
      const enrichedItem = {
        ...payload.item,
        restaurantId: payload.targetRestaurantId,
        encryptedRestaurantId: payload.targetEncryptedRestaurantId,
        restaurantName: payload.targetRestaurantName,
        variantId: payload.variant?.id ?? payload.variant?.variantId,
        variantName: payload.variant?.name ?? payload.variant?.variantName,
        variantPrice:
          payload.variant?.price !== undefined
            ? Number(payload.variant.price)
            : Number(payload.item.price ?? payload.item.amount ?? 0),
        price:
          payload.variant?.price !== undefined
            ? Number(payload.variant.price)
            : Number(payload.item.price ?? payload.item.amount ?? 0),
        modifiers: payload.modifiers || [],
        cookingInstruction: payload.cookingInstruction || undefined,
      };
      const itemId = Number(payload.item.itemId || payload.item.id || 0);
      const updated = await api.addToCart(
        payload.targetRestaurantId || 1,
        itemId,
        payload.quantity,
        {
          item: enrichedItem,
          restaurantName: payload.targetRestaurantName,
          variantId: enrichedItem.variantId,
          variantName: enrichedItem.variantName,
          modifiers: enrichedItem.modifiers,
          cookingInstruction: enrichedItem.cookingInstruction,
        }
      );
      syncCartState(updated);
    },
    [syncCartState]
  );

  const requestAddToCart = useCallback(
    async (
      item: MenuItem,
      opts: {
        quantity?: number;
        variant?: any;
        modifiers?: any[];
        cookingInstruction?: string;
        overrideCatalog?: any;
      } = {}
    ): Promise<boolean> => {
      const store = opts.overrideCatalog || catalogRef.current;
      const targetRestId = Number(item.restaurantId || store?.restaurantId || 0);
      const targetEncId = String(store?.encryptedRestaurantId || activeEncRestId || '');
      const targetRestName = String(store?.restaurantName || 'this restaurant');

      const activeCatalogRestId = Number(catalogRef.current?.restaurantId || 0);
      if (
        (!targetRestId || targetRestId === activeCatalogRestId) &&
        !isStoreAcceptingOrders(storeOperatingStatus)
      ) {
        showToast(getStoreClosedMessage(storeOperatingStatus), 'warning');
        return false;
      }

      const pending: PendingCartAddition = {
        item,
        quantity: opts.quantity || 1,
        variant: opts.variant,
        modifiers: opts.modifiers,
        cookingInstruction: opts.cookingInstruction,
        targetRestaurantId: targetRestId,
        targetEncryptedRestaurantId: targetEncId,
        targetRestaurantName: targetRestName,
      };

      const conflict = checkCartStoreConflict(cartItems, targetRestId);
      if (conflict.hasConflict && conflict.existingRestaurantId) {
        setReplaceCartConflict({
          existingRestaurantId: conflict.existingRestaurantId,
          existingRestaurantName: conflict.existingRestaurantName || 'previous restaurant',
          pendingAddition: pending,
        });
        return false;
      }

      await executeAddToCart(pending);
      return true;
    },
    [cartItems, activeEncRestId, storeOperatingStatus, executeAddToCart, showToast]
  );

  const confirmReplaceCart = useCallback(async () => {
    if (!replaceCartConflict) return;
    const pending = replaceCartConflict.pendingAddition;
    setReplaceCartConflict(null);
    await api.clearCart({
      restaurantId: pending.targetRestaurantId,
      restaurantName: pending.targetRestaurantName,
    });
    await executeAddToCart(pending);
    showToast(`Started a fresh cart from ${pending.targetRestaurantName}.`, 'info');
  }, [replaceCartConflict, executeAddToCart, showToast]);

  const dismissReplaceCart = useCallback(() => {
    setReplaceCartConflict(null);
  }, []);

  const updateCartItemQuantity = useCallback(
    async (itemId: number, quantity: number, _lineKey?: string, cookingInstruction?: string) => {
      const updated = await api.updateCartQuantity(
        itemId,
        quantity,
        cookingInstruction !== undefined ? { cookingInstruction } : {}
      );
      syncCartState(updated);
    },
    [syncCartState]
  );

  const clearCart = useCallback(async () => {
    const currentCatalog = catalogRef.current;
    const cleared = await api.clearCart({
      restaurantId: currentCatalog?.restaurantId ?? null,
      restaurantName: currentCatalog?.restaurantName ?? '',
    });
    syncCartState(cleared);
  }, [syncCartState]);

  const reorderItems = useCallback(
    async (order: Order) => {
      const itemsToAdd = Array.isArray(order.items) ? order.items : [];
      if (itemsToAdd.length === 0) {
        showToast('No items found to reorder from this order.', 'warning');
        return;
      }
      const encId = String(order.encryptedRestaurantId || api.encryptRestaurantId(order.restaurantId || 1));
      const storeCatalog = await loadRestaurantCatalog(encId, null, { silent: true });
      const targetRestId = Number(order.restaurantId || storeCatalog?.restaurantId || 1);
      const targetRestName = String(order.restaurantName || storeCatalog?.restaurantName || '');
      await api.clearCart({
        restaurantId: targetRestId,
        restaurantName: targetRestName,
      });
      for (const it of itemsToAdd) {
        const itemId = Number(it.itemId || it.id || 0);
        if (!itemId) continue;
        await api.addToCart(
          targetRestId,
          itemId,
          Number(it.quantity || 1),
          {
            item: {
              ...it,
              restaurantId: targetRestId,
              restaurantName: targetRestName,
            },
            restaurantName: targetRestName,
            variantId: it.variantId,
            variantName: it.variantName,
            modifiers: it.modifiers,
            cookingInstruction: it.cookingInstruction,
          }
        );
      }
      const latestCart = await api.getCart();
      syncCartState(latestCart);
      showToast('Previous items added to your cart!', 'success');
      navigate('/checkout');
    },
    [loadRestaurantCatalog, syncCartState, showToast, navigate]
  );

  const mergeOrderPreserveTotals = useCallback((existing: any, incoming: any) => {
    if (!existing) return incoming;
    if (!incoming) return existing;
    const pickPositive = (incVal: any, prevVal: any) => {
      const incNum = Number(incVal ?? 0);
      if (Number.isFinite(incNum) && incNum > 0) return incNum;
      const prevNum = Number(prevVal ?? 0);
      return Number.isFinite(prevNum) && prevNum > 0 ? prevNum : (incVal ?? prevVal ?? 0);
    };
    const mergedItems =
      Array.isArray(incoming.items) && incoming.items.length > 0
        ? incoming.items
        : Array.isArray(existing.items)
        ? existing.items
        : [];
    return {
      ...existing,
      ...incoming,
      items: mergedItems,
      totalAmount: pickPositive(incoming.totalAmount ?? incoming.TotalAmount, existing.totalAmount ?? existing.TotalAmount),
      orderAmount: pickPositive(incoming.orderAmount ?? incoming.OrderAmount, existing.orderAmount ?? existing.OrderAmount),
      subTotal: pickPositive(incoming.subTotal ?? incoming.SubTotal, existing.subTotal ?? existing.SubTotal),
      itemTotal: pickPositive(incoming.itemTotal ?? incoming.ItemTotal, existing.itemTotal ?? existing.ItemTotal),
      cgstAmount: pickPositive(incoming.cgstAmount ?? incoming.cgst, existing.cgstAmount ?? existing.cgst),
      sgstAmount: pickPositive(incoming.sgstAmount ?? incoming.sgst, existing.sgstAmount ?? existing.sgst),
      taxAmount: pickPositive(incoming.taxAmount ?? incoming.TaxAmount, existing.taxAmount ?? existing.TaxAmount),
      deliveryFee: pickPositive(incoming.deliveryFee ?? incoming.DeliveryFee, existing.deliveryFee ?? existing.DeliveryFee),
      deliveryGstAmount: pickPositive(
        incoming.deliveryGstAmount ?? incoming.DeliveryGstAmount,
        existing.deliveryGstAmount ?? existing.DeliveryGstAmount
      ),
      restaurantName: incoming.restaurantName || existing.restaurantName,
      paymentMode: incoming.paymentMode || existing.paymentMode,
      paymentStatus: incoming.paymentStatus || existing.paymentStatus,
    };
  }, []);

  const refreshOrdersList = useCallback(async () => {
    try {
      const phone = api.sanitizeIndianMobile(
        savedCustomer?.mobileNumber || savedCustomer?.mobile || ''
      );
      const serverOrders = phone
        ? await api.getRestaurantOrders(catalogRef.current?.restaurantId || null, phone)
        : await api.getMyOrders();
      const local = api.getLocalOrders();
      const byId = new Map<number, Order>();
      [...(Array.isArray(local) ? local : []), ...(Array.isArray(serverOrders) ? serverOrders : [])].forEach(
        (ord: any) => {
          const oid = Number(ord?.id || ord?.orderId || 0);
          if (!oid) return;
          const existing = byId.get(oid);
          if (!existing) {
            byId.set(oid, ord);
          } else {
            const incomingSt = getEffectiveOrderStatus(ord);
            const prevSt = getEffectiveOrderStatus(existing);
            byId.set(
              oid,
              shouldAcceptOrderStatusUpdate(prevSt, incomingSt)
                ? mergeOrderPreserveTotals(existing, ord)
                : mergeOrderPreserveTotals(ord, existing)
            );
          }
        }
      );

      // Hydrate orders missing totals or still active directly from the authoritative /track/{id} endpoint
      const sortedInitial = Array.from(byId.values()).sort(
        (a: any, b: any) => Number(b.id || b.orderId || 0) - Number(a.id || a.orderId || 0)
      );
      setLocalOrders(sortedInitial);
      api.saveLocalOrders(sortedInitial);

      const toHydrate = sortedInitial
        .filter((ord: any) => {
          const oid = Number(ord?.id || ord?.orderId || 0);
          if (!oid) return false;
          const total = Number(ord?.totalAmount || ord?.orderAmount || 0);
          const st = getEffectiveOrderStatus(ord);
          const hasItems = Array.isArray(ord?.items) && ord.items.length > 0;
          return total <= 0 || !hasItems || !isTerminalOrderStatus(st);
        })
        .slice(0, 15);

      if (toHydrate.length > 0) {
        const fetched = await Promise.all(
          toHydrate.map(async (ord: any) => {
            const oid = Number(ord?.id || ord?.orderId || 0);
            try {
              const fresh = await api.getOrder(oid, phone || '');
              return fresh ? { oid, fresh } : null;
            } catch {
              return null;
            }
          })
        );
        let changed = false;
        fetched.forEach((entry) => {
          if (!entry) return;
          const existing = byId.get(entry.oid);
          if (!existing) return;
          byId.set(entry.oid, mergeOrderPreserveTotals(existing, entry.fresh));
          changed = true;
        });
        if (changed) {
          const hydrated = Array.from(byId.values()).sort(
            (a: any, b: any) => Number(b.id || b.orderId || 0) - Number(a.id || a.orderId || 0)
          );
          setLocalOrders(hydrated);
          api.saveLocalOrders(hydrated);
        }
      }
    } catch {
      setLocalOrders(api.getLocalOrders());
    }
  }, [savedCustomer?.mobileNumber, savedCustomer?.mobile, mergeOrderPreserveTotals]);

  useEffect(() => {
    if (savedCustomer?.mobileNumber || savedCustomer?.mobile) {
      void refreshOrdersList();
    }
  }, [savedCustomer?.mobileNumber, savedCustomer?.mobile, refreshOrdersList]);

  const setActiveOrderState = useCallback((order: Order | null) => {
    setActiveOrder(order);
    if (order) {
      const oid = Number(order.id || order.orderId || 0);
      if (oid) {
        try {
          localStorage.setItem('menza_active_order', JSON.stringify(order));
        } catch {}
        const existing = api.getLocalOrders();
        const filtered = existing.filter((o: any) => Number(o.id || o.orderId) !== oid);
        const nextList = [order, ...filtered].slice(0, 30);
        api.saveLocalOrders(nextList);
        setLocalOrders(nextList);
      }
    }
  }, []);

  const refreshOrderById = useCallback(
    async (orderId: string | number, silent = false): Promise<Order | null> => {
      if (!orderId) return null;
      try {
        const fresh = await api.getOrder(orderId, savedCustomer?.mobileNumber || '');
        if (!fresh) return null;
        const current = activeOrderRef.current;
        const currId = Number(current?.id || current?.orderId || 0);
        const freshId = Number(fresh.id || fresh.orderId || orderId);

        if (!currId || currId === freshId) {
          const prevStatus = getEffectiveOrderStatus(current);
          const nextStatus = getEffectiveOrderStatus(fresh);
          if (!current || shouldAcceptOrderStatusUpdate(prevStatus, nextStatus)) {
            setActiveOrderState(mergeOrderPreserveTotals(current, fresh));
          }
        } else {
          // Keep cached orders in Your Orders in sync even if not the active order
          const existingList = api.getLocalOrders();
          const idx = existingList.findIndex((o: any) => Number(o.id || o.orderId) === freshId);
          if (idx >= 0) {
            const updatedList = [...existingList];
            updatedList[idx] = mergeOrderPreserveTotals(existingList[idx], fresh);
            api.saveLocalOrders(updatedList);
            setLocalOrders(updatedList);
          }
        }
        return fresh;
      } catch {
        if (!silent) showToast('Could not refresh live order status.', 'warning');
        return null;
      }
    },
    [savedCustomer?.mobileNumber, setActiveOrderState, showToast]
  );

  // Payment deep-link & redirect return handlers (Cashfree & Direct UPI)
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const cfOrderId = sp.get('cf_order_id') || sp.get('order_id') || sp.get('cf_id');
    const isUpiReturn =
      location.pathname.toLowerCase().includes('/upi-callback') ||
      sp.get('upi_return') === 'true' ||
      Boolean(sp.get('Status') || sp.get('responseCode') || sp.get('ApprovalRefNo'));

    if (isUpiReturn) {
      (async () => {
        const upiStatus = (sp.get('Status') || sp.get('status') || '').toUpperCase();
        const upiCode = (sp.get('responseCode') || '').toUpperCase();
        const upiRef = sp.get('ApprovalRefNo') || sp.get('approvalRefNo') || '';
        const upiTxnRef = sp.get('txnRef') || sp.get('txnId') || '';

        const isFailure =
          upiStatus === 'FAILURE' ||
          upiStatus === 'FAILED' ||
          upiCode === 'U30' ||
          upiCode === 'ZM' ||
          upiCode === 'ZA';

        const isSuccess =
          !isFailure && (upiStatus === 'SUCCESS' || upiCode === '00' || Boolean(upiRef));

        if (isFailure) {
          showToast('UPI payment was cancelled or declined. You can retry checkout.', 'error');
          navigate('/checkout', { replace: true });
          return;
        }

        if (isSuccess) {
          let orderId = sp.get('order_id') || sp.get('orderId') || '';
          if (!orderId && upiTxnRef) {
            const parts = String(upiTxnRef).split('_');
            orderId = parts.length > 2 ? parts[2] : parts[parts.length - 1].replace(/\D/g, '');
          }
          if (orderId) {
            const confirmed = await api.confirmDirectUpiOrder(orderId, upiRef || 'VERIFIED_NPCI', 'Paid');
            if (confirmed) setActiveOrderState(confirmed);
            await clearCart();
            showToast(`UPI payment verified for Order #${orderId}!`, 'success');
            navigate(`/track/${orderId}`, { replace: true });
          }
        }
      })();
      return;
    }

    if (cfOrderId && !sp.get('tracked')) {
      (async () => {
        try {
          logger.payment('PAYMENT_RETURN_RECEIVED', `Checking Cashfree status for ${cfOrderId}`);
          const statusRes = await api.verifyCashfreePayment(cfOrderId).catch(() => null);
          const cfStatus = normalizeGatewayStatus(statusRes);

          // Strict paid check: NEVER treat empty/error/pending as Paid
          if (!statusRes || isCashfreeStatusFailed(cfStatus) || !isCashfreeStatusPaid(cfStatus)) {
            showToast(
              cfStatus
                ? `Payment ${cfStatus.toLowerCase()}. Your order was not placed—please retry payment.`
                : 'Could not verify payment status. Please retry checkout.',
              'error'
            );
            navigate('/checkout', { replace: true });
            return;
          }

          let pendingPayload: any = null;
          try {
            const raw =
              sessionStorage.getItem('pending_cf_order_' + cfOrderId) ||
              localStorage.getItem('pending_cf_order_' + cfOrderId) ||
              localStorage.getItem('pending_cf_order_latest');
            if (raw) pendingPayload = JSON.parse(raw);
          } catch {}

          if (pendingPayload) {
            const finalOrder = await api.placeOrder({
              ...pendingPayload,
              paymentMode: 'CASHFREE',
              paymentStatus: 'Paid',
              orderStatus: 'Confirmed',
              paymentOrderId: cfOrderId,
              cashfreeOrderId: cfOrderId,
            });
            const placedId = finalOrder?.id || finalOrder?.orderId || finalOrder?.data?.id || cfOrderId;
            try {
              sessionStorage.removeItem('pending_cf_order_' + cfOrderId);
              localStorage.removeItem('pending_cf_order_' + cfOrderId);
              localStorage.removeItem('pending_cf_order_latest');
            } catch {}
            setActiveOrderState(finalOrder?.data || finalOrder);
            await clearCart();
            showToast(`Payment confirmed! Order #${placedId} is now with the kitchen.`, 'success');
            navigate(`/track/${placedId}?tracked=1`, { replace: true });
          } else {
            navigate('/orders', { replace: true });
          }
        } catch {
          showToast('Payment verification error. Please check your Orders.', 'error');
          navigate('/checkout', { replace: true });
        }
      })();
    }
  }, [location.pathname, location.search, clearCart, navigate, setActiveOrderState, showToast]);

  // Stable SignalR connection (keyed ONLY on restaurantId and activeOrder id, never mutable status!)
  const trackedOrderIdForSocket = Number(activeOrder?.id || activeOrder?.orderId || 0) || null;
  const restaurantIdForSocket = Number(catalog?.restaurantId || activeOrder?.restaurantId || 0) || null;

  useEffect(() => {
    if (!restaurantIdForSocket && !trackedOrderIdForSocket) return;

    let active = true;
    signalrService.startSignalRConnection(restaurantIdForSocket, trackedOrderIdForSocket);

    const unsubStatus = signalrService.onOrderStatusChanged((evt: any) => {
      if (!active || !evt) return;
      const evtOrderId = Number(evt.orderId || evt.id || 0);
      const curr = activeOrderRef.current;
      const currId = Number(curr?.id || curr?.orderId || 0);
      const incomingStatus = getEffectiveOrderStatus(evt);

      if (currId && evtOrderId === currId) {
        const prevStatus = getEffectiveOrderStatus(curr);
        if (shouldAcceptOrderStatusUpdate(prevStatus, incomingStatus)) {
          const merged = mergeOrderPreserveTotals(curr, {
            ...evt,
            orderStatus: incomingStatus,
            status: incomingStatus,
          });
          setActiveOrderState(merged);
          if (incomingStatus === 'Cancelled') {
            showToast(`Order #${currId} was cancelled by the restaurant.`, 'error');
          } else if (incomingStatus !== prevStatus) {
            showToast(`Order #${currId} update: ${incomingStatus}`, 'success');
          }
        }
      }
      void refreshOrdersList();
    });

    const unsubStoreOp = signalrService.onStoreOperatingStatusChanged((evt: any) => {
      if (!active || !evt) return;
      const evtRestId = Number(evt.restaurantId ?? evt.RestaurantId ?? 0);
      const currentRestId = Number(catalogRef.current?.restaurantId || restaurantIdForSocket || 0);
      if (evtRestId && currentRestId && evtRestId !== currentRestId) return;

      setStoreOperatingStatus((prev: any) => {
        const next = normalizeStoreOperatingStatus(evt, prev);
        const wasOpen = isStoreAcceptingOrders(prev);
        const isNowOpen = isStoreAcceptingOrders(next);
        if (prev && wasOpen !== isNowOpen) {
          showToast(
            isNowOpen
              ? 'Restaurant is now open for ordering!'
              : getStoreClosedMessage(next),
            isNowOpen ? 'success' : 'warning'
          );
        }
        return next;
      });
    });

    const unsubReconnect = signalrService.onReconnected(() => {
      if (!active || !restaurantIdForSocket) return;
      void refreshStoreOperatingStatus(restaurantIdForSocket, { silent: true });
    });

    const unsubMenuAvail = signalrService.onMenuItemAvailabilityChanged((evt: any) => {
      if (!active || !evt?.itemId) return;
      setCatalog((prev: any) => {
        if (!prev?.items) return prev;
        return {
          ...prev,
          items: prev.items.map((it: any) =>
            Number(it.itemId || it.id) === Number(evt.itemId)
              ? { ...it, isAvailable: evt.isAvailable ?? it.isAvailable }
              : it
          ),
        };
      });
    });

    return () => {
      active = false;
      unsubStatus();
      unsubStoreOp();
      unsubReconnect();
      unsubMenuAvail();
    };
  }, [restaurantIdForSocket, trackedOrderIdForSocket, refreshOrdersList, refreshStoreOperatingStatus, setActiveOrderState, showToast]);

  // Background polling resilience when activeOrder is non-terminal
  useEffect(() => {
    const orderId = Number(activeOrder?.id || activeOrder?.orderId || 0);
    if (!orderId) return;
    const status = getEffectiveOrderStatus(activeOrder);
    if (isTerminalOrderStatus(status)) return;

    const timer = setInterval(() => {
      void refreshOrderById(orderId, true);
    }, 20000);
    return () => clearInterval(timer);
  }, [activeOrder?.id, activeOrder?.orderId, activeOrder?.orderStatus, refreshOrderById]);

  const handleCallWaiter = useCallback(
    async (note = '', requestType = 'CALL_WAITER') => {
      const restId = Number(catalogRef.current?.restaurantId || activeOrderRef.current?.restaurantId || 0);
      const tId = activeTableId || activeOrderRef.current?.tableId;
      if (!restId || !tId) {
        showToast('Table context required to call a waiter.', 'warning');
        return;
      }
      await api.callWaiter(restId, tId, requestType, note);
      showToast('Your table request has been sent to the staff!', 'success');
    },
    [activeTableId, showToast]
  );

  const handleRequestBill = useCallback(
    async (note = '') => {
      const restId = Number(catalogRef.current?.restaurantId || activeOrderRef.current?.restaurantId || 0);
      const tId = activeTableId || activeOrderRef.current?.tableId;
      if (!restId || !tId) {
        showToast('Table context required to request your bill.', 'warning');
        return;
      }
      await api.requestBill(restId, tId, note);
      showToast('Bill request sent! Your server is bringing the check.', 'success');
    },
    [activeTableId, showToast]
  );

  return (
    <MarketplaceContext.Provider
      value={{
        preferredOrderMode,
        setPreferredOrderMode,
        customerLocation,
        setCustomerLocation,
        selectedDeliveryAddress,
        setSelectedDeliveryAddress,
        savedCustomer,
        setSavedCustomerState,
        logoutCustomer,
        catalog,
        storeOperatingStatus,
        storeStatusRefreshing,
        refreshStoreOperatingStatus,
        activeTable,
        activeEncRestId,
        activeTableId,
        catalogLoading,
        catalogError,
        menuSearchQuery,
        setMenuSearchQuery,
        loadRestaurantCatalog,
        clearActiveStore,
        cart,
        cartItems,
        requestAddToCart,
        confirmReplaceCart,
        dismissReplaceCart,
        replaceCartConflict,
        updateCartItemQuantity,
        clearCart,
        reorderItems,
        activeOrder,
        setActiveOrderState,
        localOrders,
        refreshOrderById,
        refreshOrdersList,
        toast,
        showToast,
        dismissToast,
        scannerOpen,
        setScannerOpen,
        waiterOpen,
        setWaiterOpen,
        locationModalOpen,
        setLocationModalOpen,
        cartDrawerOpen,
        setCartDrawerOpen,
        handleCallWaiter,
        handleRequestBill,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used within MarketplaceProvider');
  return ctx;
}
