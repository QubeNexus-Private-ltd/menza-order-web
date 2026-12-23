import { useEffect, useMemo, useState } from 'react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';
import {
  calculateCartPricingSummary,
  resolveIndianStateCode,
} from '@shared/cartUtils';

export function getAddressLabelType(label?: string): 'home' | 'work' | 'pin' {
  const lower = String(label || '').toLowerCase();
  if (lower.includes('home')) return 'home';
  if (lower.includes('work') || lower.includes('office')) return 'work';
  return 'pin';
}

export function formatDeliveryAddressLine(addr: any): string {
  if (!addr) return '';
  if (addr.formattedAddress) {
    return [
      addr.houseFlatFloor,
      addr.landmark,
      addr.formattedAddress,
      addr.city,
      addr.pincode,
    ]
      .filter(Boolean)
      .join(', ');
  }
  return (
    addr.fullAddress ||
    [addr.houseFlatFloor, addr.landmark, addr.city, addr.state, addr.pincode]
      .filter(Boolean)
      .join(', ')
  );
}

/**
 * Shared delivery state hook powering DeliveryPage and CheckoutPage:
 * keeps saved addresses, active selection, GPS/area coordinates, live API serviceability,
 * and GST/km-based cart pricing synchronized without duplicating logic across pages.
 */
export function useDeliveryState(
  orderTypeId: number,
  customerPhone: string,
  discountAmount = 0
) {
  const {
    catalog,
    activeTableId,
    cartItems,
    savedCustomer,
    customerLocation,
    setCustomerLocation,
    selectedDeliveryAddress,
    setSelectedDeliveryAddress,
    showToast,
  } = useMarketplace();

  const isTableOrder = Boolean(activeTableId);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [deliveryState, setDeliveryState] = useState<string>(
    selectedDeliveryAddress?.state ||
      (customerLocation as { state?: string } | null)?.state ||
      catalog?.stateName ||
      ''
  );
  const [deliveryLat, setDeliveryLat] = useState<number>(
    Number(selectedDeliveryAddress?.latitude) ||
      customerLocation?.lat ||
      Number(catalog?.latitude || 12.9716)
  );
  const [deliveryLng, setDeliveryLng] = useState<number>(
    Number(selectedDeliveryAddress?.longitude) ||
      customerLocation?.lng ||
      Number(catalog?.longitude || 77.5946)
  );
  const [serviceability, setServiceability] = useState<any>(null);
  const [checkingServiceability, setCheckingServiceability] = useState(false);

  // Load saved addresses whenever delivery mode or customer phone changes
  useEffect(() => {
    if (orderTypeId !== 3) return;
    let active = true;
    const cleanPhone = api.sanitizeIndianMobile(savedCustomer?.mobileNumber || customerPhone);
    setLoadingAddresses(true);
    api
      .getCustomerDeliveryAddresses(cleanPhone)
      .then((list) => {
        if (!active) return;
        if (Array.isArray(list) && list.length > 0) {
          setSavedAddresses(list);
          if (!selectedDeliveryAddress) {
            const def = list.find((a: any) => a.isDefault) || list[0];
            if (def) setSelectedDeliveryAddress(def);
          } else {
            const matched = list.find(
              (a: any) => Number(a.id) === Number(selectedDeliveryAddress.id)
            );
            if (matched) {
              setSelectedDeliveryAddress({ ...matched, ...selectedDeliveryAddress });
            }
          }
        } else {
          setSavedAddresses([]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAddresses(false);
      });
    return () => {
      active = false;
    };
  }, [orderTypeId, savedCustomer?.mobileNumber, customerPhone]);

  const activeAddress = useMemo(() => {
    if (selectedDeliveryAddress) {
      const matched = savedAddresses.find(
        (a: any) => Number(a.id) === Number(selectedDeliveryAddress.id)
      );
      return matched ? { ...matched, ...selectedDeliveryAddress } : selectedDeliveryAddress;
    }
    if (savedAddresses.length > 0) {
      return savedAddresses.find((a: any) => a.isDefault) || savedAddresses[0];
    }
    return null;
  }, [selectedDeliveryAddress, savedAddresses]);

  useEffect(() => {
    if (!activeAddress) return;
    const latNum = Number(activeAddress.latitude);
    const lngNum = Number(activeAddress.longitude);
    if (Number.isFinite(latNum) && Number.isFinite(lngNum) && latNum !== 0 && lngNum !== 0) {
      setDeliveryLat(latNum);
      setDeliveryLng(lngNum);
    }
    if (activeAddress.state) {
      setDeliveryState(activeAddress.state);
    }
  }, [activeAddress]);

  const selectSavedAddress = (addr: any) => {
    setSelectedDeliveryAddress(addr);
    const latNum = Number(addr.latitude);
    const lngNum = Number(addr.longitude);
    if (Number.isFinite(latNum) && Number.isFinite(lngNum) && latNum !== 0 && lngNum !== 0) {
      setDeliveryLat(latNum);
      setDeliveryLng(lngNum);
      setCustomerLocation(
        {
          lat: latNum,
          lng: lngNum,
          label: addr.formattedAddress || addr.fullAddress || addr.city || addr.label || 'Saved Address',
          city: addr.city || undefined,
        },
        true
      );
    }
    if (addr.state) setDeliveryState(addr.state);
  };

  const deleteSavedAddress = async (id: number) => {
    await api.deleteCustomerDeliveryAddress(
      id,
      api.sanitizeIndianMobile(savedCustomer?.mobileNumber || customerPhone)
    );
    setSavedAddresses((prev) => prev.filter((a) => Number(a.id) !== Number(id)));
    if (Number(selectedDeliveryAddress?.id) === Number(id)) {
      setSelectedDeliveryAddress(null);
    }
    showToast('Saved address removed.', 'info');
  };

  const pricing = useMemo(
    () =>
      calculateCartPricingSummary(
        cartItems,
        catalog,
        orderTypeId,
        isTableOrder,
        discountAmount,
        serviceability?.deliveryFee,
        {
          serviceability,
          useApiDeliveryFeeOnly: true,
          customerState: deliveryState,
          envConfig: ENV,
        }
      ),
    [cartItems, catalog, orderTypeId, isTableOrder, discountAmount, serviceability, deliveryState]
  );

  const restId = catalog?.restaurantId || cartItems[0]?.restaurantId || null;
  const encRestId = catalog?.encryptedRestaurantId || cartItems[0]?.encryptedRestaurantId || '';

  useEffect(() => {
    if (
      orderTypeId !== 3 ||
      (!restId && !encRestId) ||
      !Number.isFinite(deliveryLat) ||
      !activeAddress
    ) {
      setServiceability(null);
      return;
    }
    let active = true;
    setCheckingServiceability(true);
    const resolvedStateCode = resolveIndianStateCode(deliveryState);
    api
      .checkDeliveryServiceability({
        encryptedRestaurantId: encRestId,
        restaurantId: restId,
        customerLat: deliveryLat,
        customerLng: deliveryLng,
        orderSubTotal: pricing.subTotal,
        customerState: deliveryState || null,
        customerStateCode: resolvedStateCode || null,
      })
      .then((res) => {
        if (active) setServiceability(res);
      })
      .catch(() => {
        if (active) setServiceability(null);
      })
      .finally(() => {
        if (active) setCheckingServiceability(false);
      });
    return () => {
      active = false;
    };
  }, [orderTypeId, restId, encRestId, deliveryLat, deliveryLng, pricing.subTotal, deliveryState, activeAddress?.id]);

  return {
    isTableOrder,
    savedAddresses,
    loadingAddresses,
    activeAddress,
    addressList: useMemo(() => {
      if (!activeAddress) return savedAddresses;
      const exists = savedAddresses.some(
        (a: any) => Number(a.id) === Number(activeAddress.id)
      );
      return exists
        ? savedAddresses.map((a: any) =>
            Number(a.id) === Number(activeAddress.id) ? activeAddress : a
          )
        : [activeAddress, ...savedAddresses];
    }, [activeAddress, savedAddresses]),
    selectSavedAddress,
    deleteSavedAddress,
    deliveryLat,
    deliveryLng,
    deliveryState,
    serviceability,
    checkingServiceability,
    pricing,
  };
}
