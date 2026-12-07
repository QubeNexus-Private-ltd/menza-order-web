import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import DishDetailModal from '../components/DishDetailModal';
import { cleanImageUrl } from '../components/RestaurantCard';
import { MenuItem } from '../types';
import * as api from '../services/api';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';

type DietaryFilter = 'all' | 'veg' | 'nonveg';
type SortOption = 'recommended' | 'price_asc' | 'price_desc' | 'prep_asc';

export default function StorefrontPage() {
  const navigate = useNavigate();
  const { encRestId: paramEncId, encTableId: paramTableId } = useParams();
  const [searchParams] = useSearchParams();

  const effectiveEncId =
    paramEncId || searchParams.get('r') || searchParams.get('encRestId') || '';
  const effectiveTableId =
    paramTableId || searchParams.get('tableId') || searchParams.get('t') || null;

  const {
    catalog,
    storeOperatingStatus,
    activeTable,
    activeTableId,
    catalogLoading,
    catalogError,
    loadRestaurantCatalog,
    cartItems,
    requestAddToCart,
    updateCartItemQuantity,
    preferredOrderMode,
    setPreferredOrderMode,
    setCartDrawerOpen,
  } = useMarketplace();

  const [activeStoreTab, setActiveStoreTab] = useState<'menu' | 'info'>('menu');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietary, setDietary] = useState<DietaryFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const catScrollRef = useRef<HTMLDivElement | null>(null);

  // Load restaurant catalog when route params change
  useEffect(() => {
    if (!effectiveEncId) return;
    const sameStore =
      catalog &&
      (catalog.encryptedRestaurantId === effectiveEncId ||
        String(catalog.restaurantId) === effectiveEncId);
    if (!sameStore || String(activeTableId || '') !== String(effectiveTableId || '')) {
      void loadRestaurantCatalog(effectiveEncId, effectiveTableId);
    }
  }, [effectiveEncId, effectiveTableId]);

  // Reset local filters cleanly when switching to a different restaurant
  useEffect(() => {
    setSelectedCategory('ALL');
    setSearchQuery('');
    setDietary('all');
    setSortBy('recommended');
  }, [catalog?.restaurantId]);

  const categories = useMemo(() => {
    const rawCats = Array.isArray(catalog?.categories) ? catalog.categories : [];
    const items = Array.isArray(catalog?.items) ? catalog.items : [];
    return rawCats.map((cat: any) => {
      const catId = String(cat.categoryId ?? cat.id ?? cat.categoryName ?? cat.name);
      const count = items.filter(
        (it: any) =>
          String(it.categoryId ?? it.categoryName ?? '') === catId ||
          String(it.categoryName || '').toLowerCase() === String(cat.categoryName || cat.name || '').toLowerCase()
      ).length;
      return {
        id: catId,
        name: cat.categoryName || cat.name || 'Category',
        count,
      };
    });
  }, [catalog]);

  const filteredItems = useMemo(() => {
    const raw = Array.isArray(catalog?.items) ? [...catalog.items] : [];
    const q = searchQuery.trim().toLowerCase();

    const matched = raw.filter((item: any) => {
      const itemIsVeg = api.normalizeItemVegFlag(item);
      // Dietary filter
      if (dietary === 'veg' && !itemIsVeg) return false;
      if (dietary === 'nonveg' && itemIsVeg) return false;

      // Searching searches ACROSS ALL categories; category pill applies when search is empty
      if (q) {
        const name = String(item.itemName || item.name || '').toLowerCase();
        const desc = String(item.description || '').toLowerCase();
        const cat = String(item.categoryName || '').toLowerCase();
        return name.includes(q) || desc.includes(q) || cat.includes(q);
      }

      if (selectedCategory !== 'ALL') {
        const itemCatId = String(item.categoryId ?? item.categoryName ?? '');
        const itemCatName = String(item.categoryName || '').toLowerCase();
        const selectedObj = categories.find((c: any) => c.id === selectedCategory);
        const targetName = String(selectedObj?.name || '').toLowerCase();
        if (itemCatId !== selectedCategory && itemCatName !== targetName) return false;
      }

      return true;
    });

    if (sortBy === 'price_asc') {
      matched.sort((a: any, b: any) => Number(a.price ?? a.amount ?? 0) - Number(b.price ?? b.amount ?? 0));
    } else if (sortBy === 'price_desc') {
      matched.sort((a: any, b: any) => Number(b.price ?? b.amount ?? 0) - Number(a.price ?? a.amount ?? 0));
    } else if (sortBy === 'prep_asc') {
      matched.sort(
        (a: any, b: any) =>
          Number(a.preparationTimeMinutes || 99) - Number(b.preparationTimeMinutes || 99)
      );
    }
    return matched;
  }, [catalog?.items, dietary, searchQuery, selectedCategory, categories, sortBy]);

  const isTableOrder = Boolean(activeTableId);
  const effectiveOrderTypeId = isTableOrder
    ? 1
    : preferredOrderMode === 'delivery'
    ? 3
    : 2;

  const cartSummary = useMemo(
    () => calculateCartPricingSummary(cartItems, catalog, effectiveOrderTypeId, isTableOrder),
    [cartItems, catalog, effectiveOrderTypeId, isTableOrder]
  );

  const getSimpleItemCartInfo = (item: MenuItem) => {
    const id = Number(item.itemId || item.id || 0);
    const matching = cartItems.filter((ci: any) => Number(ci.itemId || ci.id) === id);
    const totalQty = matching.reduce((s: number, ci: any) => s + Number(ci.quantity || 0), 0);
    return { totalQty, firstLine: matching[0] || null };
  };

  const handleQuickAdd = async (item: MenuItem) => {
    const hasCustomizations =
      (Array.isArray(item.variants) && item.variants.length > 0) ||
      (Array.isArray(item.modifiers) && item.modifiers.length > 0);
    if (hasCustomizations) {
      setSelectedDish(item);
      return;
    }
    await requestAddToCart(item, { quantity: 1 });
  };

  if (catalogLoading && !catalog) {
    return (
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-8 space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-[#EAE5DC] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="hidden lg:block lg:col-span-3 h-72 rounded-2xl bg-white border border-[#EAE5DC] animate-pulse" />
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 rounded-2xl bg-white border border-[#EAE5DC] animate-pulse" />
            ))}
          </div>
          <div className="hidden lg:block lg:col-span-3 h-72 rounded-2xl bg-white border border-[#EAE5DC] animate-pulse" />
        </div>
      </div>
    );
  }

  if (catalogError && !catalog) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 mx-auto flex items-center justify-center text-red-600">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-[#18181B]">
          {catalogError === 'network'
            ? 'Network Error Loading Menu'
            : 'Restaurant Link Expired or Unavailable'}
        </h1>
        <p className="text-sm text-[#747878]">
          {catalogError === 'network'
            ? 'Please check your internet connection and tap Retry.'
            : 'Please scan a fresh QR code or pick an open restaurant from our marketplace.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadRestaurantCatalog(effectiveEncId, effectiveTableId)}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
          <Link
            to="/"
            className="px-5 py-2.5 rounded-xl bg-[#D33401] text-white text-xs font-extrabold"
          >
            Explore All Restaurants
          </Link>
        </div>
      </div>
    );
  }

  if (!catalog) {
    return null;
  }

  const isStoreOpen = storeOperatingStatus?.isCurrentlyOpen !== false;
  const isDeliveryAllowed = !isTableOrder;
  const isDineInAllowed = catalog.isDineInEnabled !== false;
  const isPickupAllowed = catalog.isSelfPickupEnabled !== false;
  const recommendedDishes = useMemo(() => {
    const raw = Array.isArray(catalog.items) ? catalog.items : [];
    const flagged = raw.filter((it: any) => it.isPopular || it.isRecommended || it.isBestSeller);
    return (flagged.length >= 2 ? flagged : raw).slice(0, 6);
  }, [catalog.items]);
  const cuisinesList = Array.isArray(catalog.cuisines) ? catalog.cuisines : [];
  const tableBlockedMessage = activeTable?.isCleaning
    ? `Table ${activeTable.tableNumber || ''} is currently being prepared.`
    : activeTable?.occupiedByOther
    ? `Table ${activeTable.tableNumber || ''} already has an active dining session.`
    : null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 pb-40 lg:pb-10 space-y-5">
      {/* Restaurant Banner / Hero Metadata Card */}
      <section className="rounded-3xl bg-white border border-[#EAE5DC] shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#FFF1EC] border border-[#FFDCD0] overflow-hidden flex items-center justify-center shrink-0">
              {(() => {
                const avatarSrc =
                  (!failedImages['store-logo'] && cleanImageUrl(catalog.logoUrl)) ||
                  (!failedImages['store-banner'] &&
                    (cleanImageUrl(catalog.bannerImageUrl) || cleanImageUrl(catalog.imageUrl))) ||
                  '';
                if (!avatarSrc) {
                  return <Store className="w-8 h-8 text-[#D33401]" />;
                }
                const errKey =
                  avatarSrc === cleanImageUrl(catalog.logoUrl) ? 'store-logo' : 'store-banner';
                return (
                  <img
                    src={avatarSrc}
                    alt={catalog.restaurantName}
                    onError={() => setFailedImages((p) => ({ ...p, [errKey]: true }))}
                    className="w-full h-full object-cover"
                  />
                );
              })()}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-tight">
                  {catalog.restaurantName}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    isStoreOpen
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {isStoreOpen ? 'Open Now' : 'Currently Closed'}
                </span>
                {catalog.ratingAvg > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-extrabold text-amber-800">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    {Number(catalog.ratingAvg).toFixed(1)}
                  </span>
                )}
              </div>

              {cuisinesList.length > 0 && (
                <p className="text-xs font-semibold text-[#52525B] truncate">
                  {cuisinesList.join(' • ')}
                </p>
              )}

              <p className="text-xs text-[#747878] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
                <span className="truncate">
                  {[catalog.address, catalog.city, catalog.state].filter(Boolean).join(', ') ||
                    'Verified Menza Partner'}
                </span>
              </p>
            </div>
          </div>

          {/* Service Metrics Pills */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {catalog.avgPrepTimeMinutes > 0 && (
              <div className="rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] px-3 py-2 text-xs">
                <div className="text-[10px] font-bold text-[#747878] uppercase">Prep Time</div>
                <div className="font-black text-[#18181B]">~{catalog.avgPrepTimeMinutes} mins</div>
              </div>
            )}
            {catalog.isDeliveryEnabled && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
                <div className="text-[10px] font-bold text-blue-600 uppercase">Self-Delivery</div>
                <div className="font-black text-blue-950">
                  {Number(catalog.deliveryFee || 0) === 0
                    ? 'FREE Delivery'
                    : `₹${Number(catalog.deliveryFee).toFixed(0)}${
                        catalog.freeDeliveryAbove > 0
                          ? ` (Free ≥ ₹${Number(catalog.freeDeliveryAbove).toFixed(0)})`
                          : ''
                      }`}
                </div>
              </div>
            )}
            {Number(catalog.minDeliveryOrderAmount || 0) > 0 && (
              <div className="rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] px-3 py-2 text-xs">
                <div className="text-[10px] font-bold text-[#747878] uppercase">Min Delivery</div>
                <div className="font-black text-[#18181B]">
                  ₹{Number(catalog.minDeliveryOrderAmount).toFixed(0)}
                </div>
              </div>
            )}
          </div>
        </div>

        {tableBlockedMessage && (
          <div className="px-5 py-3 bg-amber-50 border-t border-amber-200 text-xs font-bold text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{tableBlockedMessage}</span>
          </div>
        )}

        {/* Inline Collage Order Mode Switcher + Menu/Info Tabs */}
        <div className="px-4 sm:px-6 py-3 bg-[#FAF7F2]/70 border-t border-[#F2EEE8] flex flex-wrap items-center justify-between gap-3">
          {/* Dine-In / Takeaway / Conditional Delivery Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {isTableOrder ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF1EC] border border-[#FFDCD0] px-3 py-1.5 text-xs font-extrabold text-[#D33401]">
                <Utensils className="w-3.5 h-3.5" />
                <span>Dine-In • Table {activeTable?.tableNumber || activeTableId}</span>
              </span>
            ) : (
              <>
                {isDineInAllowed && (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('dinein')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                      preferredOrderMode === 'dinein'
                        ? 'bg-[#D33401] text-white border-[#D33401]'
                        : 'bg-white text-[#3F3F46] border-[#E0DDD8] hover:border-[#D33401]/50'
                    }`}
                  >
                    <Utensils className="w-3.5 h-3.5" />
                    <span>Dine-In</span>
                  </button>
                )}
                {isPickupAllowed && (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('takeaway')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                      preferredOrderMode === 'takeaway'
                        ? 'bg-[#D33401] text-white border-[#D33401]'
                        : 'bg-white text-[#3F3F46] border-[#E0DDD8] hover:border-[#D33401]/50'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Takeaway</span>
                  </button>
                )}
                {isDeliveryAllowed ? (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('delivery')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                      preferredOrderMode === 'delivery'
                        ? 'bg-[#D33401] text-white border-[#D33401]'
                        : 'bg-white text-[#3F3F46] border-[#E0DDD8] hover:border-[#D33401]/50'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Delivery</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-zinc-100 border border-zinc-200 text-[11px] font-bold text-zinc-600">
                    Dine-In &amp; Pickup Only
                  </span>
                )}
              </>
            )}
          </div>

          {/* Menu | Store Info Underline Tabs */}
          <div className="flex items-center gap-4 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setActiveStoreTab('menu')}
              className={`pb-1 border-b-2 transition-colors cursor-pointer ${
                activeStoreTab === 'menu'
                  ? 'border-[#D33401] text-[#D33401]'
                  : 'border-transparent text-[#747878] hover:text-[#18181B]'
              }`}
            >
              Menu ({Array.isArray(catalog.items) ? catalog.items.length : 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveStoreTab('info')}
              className={`pb-1 border-b-2 transition-colors inline-flex items-center gap-1 cursor-pointer ${
                activeStoreTab === 'info'
                  ? 'border-[#D33401] text-[#D33401]'
                  : 'border-transparent text-[#747878] hover:text-[#18181B]'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Store Info</span>
            </button>
          </div>
        </div>
      </section>

      {activeStoreTab === 'info' ? (
        <div className="space-y-4">
          {/* Quick Service Modes Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 flex items-start gap-3 shadow-2xs">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isDineInAllowed
                    ? 'bg-[#FFF1EC] text-[#D33401]'
                    : 'bg-zinc-100 text-zinc-400'
                }`}
              >
                <Utensils className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-[#18181B]">Dine-In QR</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isDineInAllowed
                        ? 'bg-[#E7F0EA] text-[#2F4B37]'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {isDineInAllowed ? 'Available' : 'Unavailable'}
                  </span>
                </div>
                <p className="text-[11px] text-[#747878] mt-1 leading-snug">
                  Order from your table &amp; pay at counter
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 flex items-start gap-3 shadow-2xs">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isPickupAllowed
                    ? 'bg-[#E7F0EA] text-[#2F4B37]'
                    : 'bg-zinc-100 text-zinc-400'
                }`}
              >
                <ShoppingBag className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-[#18181B]">Self Pickup</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isPickupAllowed
                        ? 'bg-[#E7F0EA] text-[#2F4B37]'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {isPickupAllowed ? 'Available' : 'Unavailable'}
                  </span>
                </div>
                <p className="text-[11px] text-[#747878] mt-1 leading-snug">
                  Prepaid online · No delivery fee
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 flex items-start gap-3 shadow-2xs">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isDeliveryAllowed && catalog.isDeliveryEnabled
                    ? 'bg-blue-50 text-blue-600'
                    : 'bg-zinc-100 text-zinc-400'
                }`}
              >
                <Truck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-[#18181B]">Home Delivery</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isDeliveryAllowed && catalog.isDeliveryEnabled
                        ? 'bg-[#E7F0EA] text-[#2F4B37]'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {isDeliveryAllowed && catalog.isDeliveryEnabled ? 'Available' : 'Unavailable'}
                  </span>
                </div>
                <p className="text-[11px] text-[#747878] mt-1 leading-snug">
                  {isDeliveryAllowed && catalog.isDeliveryEnabled
                    ? [
                        catalog.deliveryRadiusKm ? `Up to ${catalog.deliveryRadiusKm} km` : '',
                        Number(catalog.minDeliveryOrderAmount || 0) > 0
                          ? `Min ₹${Number(catalog.minDeliveryOrderAmount).toFixed(0)}`
                          : '',
                        Number(catalog.freeDeliveryAbove || 0) > 0
                          ? `Free ≥ ₹${Number(catalog.freeDeliveryAbove).toFixed(0)}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Direct doorstep delivery'
                    : 'Switch from table QR to order delivery'}
                </p>
              </div>
            </div>
          </div>

          {/* Location & Kitchen Trust Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Address & Contact Card */}
            <section className="rounded-3xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFF1EC] text-[#D33401] flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">Outlet Location &amp; Contact</h2>
                  <p className="text-[11px] text-[#747878]">Address, timings &amp; outlet support</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] p-4 space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-[#18181B] leading-relaxed">
                  {[catalog.address, catalog.city, catalog.state, catalog.pincode]
                    .filter(Boolean)
                    .join(', ') || 'Direct partner restaurant on Menza.'}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {(Boolean(catalog.latitude && catalog.longitude) ||
                    Boolean(catalog.address || catalog.city)) && (
                    <a
                      href={
                        catalog.latitude && catalog.longitude
                          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${catalog.latitude},${catalog.longitude}`
                            )}`
                          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              [catalog.restaurantName, catalog.address, catalog.city]
                                .filter(Boolean)
                                .join(', ')
                            )}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E0DDD8] hover:border-[#D33401] text-xs font-extrabold text-[#18181B] hover:text-[#D33401] transition-colors no-underline"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#D33401]" />
                      <span>Open in Maps</span>
                    </a>
                  )}

                  {catalog.contactNumber && (
                    <a
                      href={`tel:${String(catalog.contactNumber).replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E0DDD8] hover:border-[#D33401] text-xs font-extrabold text-[#18181B] hover:text-[#D33401] transition-colors no-underline"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#3E5845]" />
                      <span>{catalog.contactNumber}</span>
                    </a>
                  )}
                </div>
              </div>

              {catalog.avgPrepTimeMinutes > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-[#FAF7F2]/70 border border-[#EAE5DC] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#52525B]">
                    <Clock className="w-3.5 h-3.5 text-[#D33401]" />
                    Average Preparation Time
                  </span>
                  <span className="font-black text-[#18181B]">~{catalog.avgPrepTimeMinutes} mins</span>
                </div>
              )}
            </section>

            {/* Credentials & Billing Details Card */}
            <section className="rounded-3xl bg-white border border-[#EAE5DC] p-5 sm:p-6 space-y-4 shadow-2xs flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E7F0EA] text-[#2F4B37] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-[#18181B]">Pricing &amp; Credentials</h2>
                    <p className="text-[11px] text-[#747878]">Verified kitchen &amp; GST billing</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-3">
                    <CheckCircle2 className="w-4 h-4 text-[#3E5845] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-extrabold text-[#18181B]">Direct Menu Prices</div>
                      <p className="text-[11px] text-[#747878] mt-0.5">
                        Zero middleman markups — menu rates match outlet pricing.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE5DC] px-3.5 py-3">
                    <ReceiptText className="w-4 h-4 text-[#D33401] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-extrabold text-[#18181B]">Tax &amp; Food Safety</div>
                      {catalog.gstNumber ? (
                        <div className="text-[11px] font-semibold text-[#52525B] font-mono">
                          GSTIN: {catalog.gstNumber}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#747878]">
                          Digital receipt &amp; itemized GST invoice generated per order.
                        </div>
                      )}
                      {catalog.fssaiNumber && (
                        <div className="text-[11px] font-semibold text-[#52525B] font-mono">
                          FSSAI Lic: {catalog.fssaiNumber}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveStoreTab('menu')}
                className="w-full h-11 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
              >
                <span>Back to Menu ({Array.isArray(catalog.items) ? catalog.items.length : 0} dishes)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </section>
          </div>
        </div>
      ) : (
      /* 3-Zone Amazon/Flipkart Desktop Layout */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT SIDEBAR: Categories & Dietary Facets (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-28">
          <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#18181B] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#D33401]" />
                <span>Menu Filters</span>
              </h2>
              {(selectedCategory !== 'ALL' || dietary !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    setDietary('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-bold text-[#D33401] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Diet Pills */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#747878] uppercase">Diet</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'veg', label: 'Pure Veg' },
                    { id: 'nonveg', label: 'Non-Veg' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDietary(opt.id)}
                    className={`py-1.5 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      dietary === opt.id
                        ? 'bg-[#D33401] text-white border-[#D33401]'
                        : 'bg-[#FAF7F2] text-[#3F3F46] border-[#E0DDD8] hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Categories Tree */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#747878] uppercase">Categories</div>
              <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    if (searchQuery) setSearchQuery('');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    selectedCategory === 'ALL' && !searchQuery
                      ? 'bg-[#FFF1EC] text-[#D33401]'
                      : 'text-[#3F3F46] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <span>All Dishes</span>
                  <span className="text-[11px] opacity-75">
                    {Array.isArray(catalog.items) ? catalog.items.length : 0}
                  </span>
                </button>
                {categories.map((cat: any) => {
                  const active = selectedCategory === cat.id && !searchQuery;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        if (searchQuery) setSearchQuery('');
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FFF1EC] text-[#D33401]'
                          : 'text-[#3F3F46] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <span className="truncate">{cat.name}</span>
                      <span className="text-[11px] opacity-75">{cat.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER MENU GRID */}
        <main className="lg:col-span-6 space-y-4">
          {/* Search + Sort + Mobile Category Bar */}
          <div className="rounded-2xl bg-white border border-[#EAE5DC] p-3 space-y-3 shadow-2xs sticky top-[102px] z-20">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#747878] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes in this menu..."
                  aria-label="Search dishes in menu"
                  className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-9 py-2 text-base sm:text-xs font-medium text-[#18181B] placeholder:text-[#747878] focus:border-[#D33401] focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear menu search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#747878] hover:text-[#18181B] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort dishes"
                className="rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#18181B] focus:border-[#D33401] focus:outline-none cursor-pointer"
              >
                <option value="recommended">Recommended</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="prep_asc">Fastest Prep</option>
              </select>
            </div>

            {/* Mobile Diet + Category Chips */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All Diet' },
                  { id: 'veg', label: 'Pure Veg' },
                  { id: 'nonveg', label: 'Non-Veg' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDietary(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer border ${
                    dietary === opt.id
                      ? 'bg-[#D33401] text-white border-[#D33401]'
                      : 'bg-[#FAF7F2] text-[#3F3F46] border-[#E0DDD8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {categories.length > 0 && (
              <div className="flex lg:hidden items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => catScrollRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
                  aria-label="Scroll categories left"
                  className="p-1.5 rounded-lg bg-[#FAF7F2] border border-[#E0DDD8] text-[#52525B]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div
                  ref={catScrollRef}
                  className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('ALL');
                      if (searchQuery) setSearchQuery('');
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === 'ALL' && !searchQuery
                        ? 'bg-[#18181B] text-white'
                        : 'bg-[#FAF7F2] text-[#3F3F46]'
                    }`}
                  >
                    All ({catalog.items?.length || 0})
                  </button>
                  {categories.map((cat: any) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        if (searchQuery) setSearchQuery('');
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === cat.id && !searchQuery
                          ? 'bg-[#18181B] text-white'
                          : 'bg-[#FAF7F2] text-[#3F3F46]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => catScrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
                  aria-label="Scroll categories right"
                  className="p-1.5 rounded-lg bg-[#FAF7F2] border border-[#E0DDD8] text-[#52525B]"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Recommended for You Horizontal Strip (Collage-Inspired) */}
          {recommendedDishes.length > 0 && !searchQuery && selectedCategory === 'ALL' && (
            <div className="space-y-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#52525B] px-0.5">
                Recommended for You
              </h2>
              <div className="flex items-stretch gap-3 overflow-x-auto pb-1 no-scrollbar">
                {recommendedDishes.map((rec: MenuItem, rIdx: number) => {
                  const recId = Number(rec.itemId || rec.id || rIdx);
                  const recImg = rec.imageUrl && rec.imageUrl !== api.IMAGE_NOT_AVAILABLE ? rec.imageUrl : '';
                  const recKey = `rec_${recId}_${rIdx}`;
                  return (
                    <div
                      key={recKey}
                      className="min-w-[175px] max-w-[185px] rounded-2xl bg-white border border-[#EAE5DC] overflow-hidden shrink-0 flex flex-col justify-between shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedDish(rec)}
                        className="text-left cursor-pointer"
                      >
                        <div className="h-24 w-full bg-[#FFF3EE] flex items-center justify-center overflow-hidden">
                          {recImg && !failedImages[recKey] ? (
                            <img
                              src={recImg}
                              alt={rec.itemName || rec.name}
                              onError={() => setFailedImages((p) => ({ ...p, [recKey]: true }))}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Utensils className="w-5 h-5 text-[#D33401]/60" />
                          )}
                        </div>
                        <div className="p-2.5 pb-1">
                          <div className="text-xs font-extrabold text-[#18181B] line-clamp-1">
                            {rec.itemName || rec.name}
                          </div>
                        </div>
                      </button>
                      <div className="px-2.5 pb-2.5 flex items-center justify-between">
                        <span className="text-xs font-black text-[#18181B]">
                          ₹{Number(rec.price ?? rec.amount ?? 0).toFixed(0)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleQuickAdd(rec)}
                          className="w-8 h-8 rounded-lg bg-[#D33401] hover:bg-[#b82d01] text-white flex items-center justify-center cursor-pointer"
                          aria-label={`Add ${rec.itemName || rec.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section Title */}
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-black text-[#18181B]">
              {searchQuery
                ? `Search results (${filteredItems.length})`
                : selectedCategory === 'ALL'
                ? `Full Menu (${filteredItems.length})`
                : `${categories.find((c: any) => c.id === selectedCategory)?.name || 'Category'} (${
                    filteredItems.length
                  })`}
            </h2>
          </div>

          {/* Uniform 2-Column Fixed CSS Grid (No orphan stretch, no nested buttons) */}
          {filteredItems.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EAE5DC] p-10 text-center space-y-3">
              <Utensils className="w-8 h-8 text-[#D33401] mx-auto" />
              <h3 className="text-base font-extrabold text-[#18181B]">No matching dishes found</h3>
              <p className="text-xs text-[#747878]">
                Try clearing your search or switching back to All Dishes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSearchQuery('');
                  setDietary('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#D33401] text-white text-xs font-extrabold cursor-pointer"
              >
                Show All Dishes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredItems.map((item: MenuItem, idx: number) => {
                const id = Number(item.itemId || item.id || idx);
                const imgKey = `${id}_${idx}`;
                const rawImg = item.imageUrl && item.imageUrl !== api.IMAGE_NOT_AVAILABLE ? item.imageUrl : '';
                const hasImg = Boolean(rawImg) && !failedImages[imgKey];
                const { totalQty, firstLine } = getSimpleItemCartInfo(item);
                const price = Number(item.price ?? item.amount ?? 0);
                const isAvail = item.isAvailable !== false;
                const prepTime = String(item.preparationTime || '').trim();
                const isCustomisable =
                  (Array.isArray(item.variants) && item.variants.length > 0) ||
                  (Array.isArray(item.modifiers) && item.modifiers.length > 0);

                return (
                  <article
                    key={imgKey}
                    className={`rounded-2xl bg-white border border-[#EAE5DC] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-[#D33401]/40 transition-all ${
                      !isAvail ? 'opacity-60' : ''
                    }`}
                  >
                    {/* Clickable Dish Body (separate from +/- buttons, zero nested interactive buttons) */}
                    <button
                      type="button"
                      onClick={() => setSelectedDish(item)}
                      className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D33401] cursor-pointer"
                    >
                      <div className="relative h-36 w-full bg-gradient-to-br from-[#FFF3EE] to-[#FAF7F2] overflow-hidden flex items-center justify-center">
                        {hasImg ? (
                          <img
                            src={rawImg}
                            alt={item.itemName || item.name || 'Dish image'}
                            onError={() => setFailedImages((p) => ({ ...p, [imgKey]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-[#D33401]/50 gap-1">
                            <Utensils className="w-7 h-7" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#747878]">
                              {item.categoryName || 'Chef Special'}
                            </span>
                          </div>
                        )}

                        <span
                          className={`absolute top-2.5 left-2.5 w-4 h-4 rounded-[4px] bg-white/95 border flex items-center justify-center shadow-2xs ${
                            !api.normalizeItemVegFlag(item) ? 'border-red-600' : 'border-emerald-600'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              !api.normalizeItemVegFlag(item) ? 'bg-red-600' : 'bg-emerald-600'
                            }`}
                          />
                        </span>

                        {prepTime && (
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#18181B] shadow-xs">
                            <Clock className="w-3 h-3 text-[#D33401]" />
                            {prepTime}
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 pb-2 space-y-1">
                        <h3 className="text-sm font-extrabold text-[#18181B] line-clamp-1">
                          {item.itemName || item.name}
                        </h3>
                        {item.description && (
                          <p className="text-[11.5px] text-[#747878] line-clamp-2 leading-snug">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </button>

                    {/* Card Action Row */}
                    <div className="px-3.5 pb-3.5 pt-1 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-[#18181B]">
                          ₹{price.toFixed(0)}
                        </div>
                        {isCustomisable && (
                          <div className="text-[10px] font-bold text-[#D33401] flex items-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Customisable</span>
                          </div>
                        )}
                      </div>

                      {!isAvail ? (
                        <span className="px-3 py-2 rounded-xl bg-zinc-100 text-[11px] font-bold text-zinc-500">
                          Sold Out
                        </span>
                      ) : totalQty === 0 ? (
                        <button
                          type="button"
                          onClick={() => void handleQuickAdd(item)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#FFF1EC] hover:bg-[#D33401] text-[#D33401] hover:text-white border border-[#FFDCD0] text-xs font-extrabold transition-colors cursor-pointer"
                        >
                          + Add
                        </button>
                      ) : isCustomisable ? (
                        <button
                          type="button"
                          onClick={() => setSelectedDish(item)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#D33401] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>In Cart ({totalQty})</span>
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="inline-flex items-center rounded-xl bg-[#D33401] text-white overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              void updateCartItemQuantity(
                                id,
                                totalQty - 1,
                                firstLine ? getCartLineKey(firstLine) : undefined
                              )
                            }
                            aria-label={`Remove one ${item.itemName || item.name}`}
                            className="w-10 h-10 flex items-center justify-center hover:bg-[#b82d01] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-black">{totalQty}</span>
                          <button
                            type="button"
                            onClick={() => void requestAddToCart(item, { quantity: 1 })}
                            aria-label={`Add one more ${item.itemName || item.name}`}
                            className="w-10 h-10 flex items-center justify-center hover:bg-[#b82d01] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        {/* RIGHT STICKY MINI-CART / BUY BOX (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-28">
          <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-[#18181B] flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#D33401]" />
                <span>Your Order</span>
              </h2>
              {cartSummary.itemCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFF1EC] text-[11px] font-extrabold text-[#D33401]">
                  {cartSummary.itemCount}
                </span>
              )}
            </div>

            {cartItems.length === 0 ? (
              <p className="text-xs text-[#747878] leading-relaxed py-6 text-center">
                Tap <strong>+ Add</strong> on any dish to build your order. Tap any card to choose
                sizes, add-ons, or kitchen instructions.
              </p>
            ) : (
              <>
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1 divide-y divide-[#F2EEE8]">
                  {cartItems.map((ci: any, i: number) => {
                    const cid = Number(ci.itemId || ci.id || 0);
                    const qty = Number(ci.quantity || 1);
                    const unitP = getItemEffectiveUnitPrice(ci);
                    return (
                      <div key={`${getCartLineKey(ci)}_${i}`} className="pt-2 first:pt-0 space-y-1">
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span className="font-bold text-[#18181B] line-clamp-1">
                            {ci.itemName || ci.name}
                          </span>
                          <span className="font-black text-[#18181B] shrink-0">
                            ₹{(unitP * qty).toFixed(0)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#747878]">
                          <span className="truncate">{ci.variantName || 'Standard'}</span>
                          <div className="inline-flex items-center border border-[#E0DDD8] rounded-lg bg-[#FAF7F2]">
                            <button
                              type="button"
                              onClick={() => void updateCartItemQuantity(cid, qty - 1)}
                              aria-label="Decrease"
                              className="w-7 h-7 flex items-center justify-center text-[#D33401] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 font-black text-[#18181B]">{qty}</span>
                            <button
                              type="button"
                              onClick={() => void updateCartItemQuantity(cid, qty + 1)}
                              aria-label="Increase"
                              className="w-7 h-7 flex items-center justify-center text-[#D33401] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#F2EEE8] pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-sm font-black text-[#18181B]">
                    <span>Items Total ({cartSummary.itemCount})</span>
                    <span>₹{cartSummary.subTotal.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(activeTableId ? '/checkout' : '/delivery')}
                  className="w-full py-3 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </>
            )}
          </div>
        </aside>
      </div>
      )}

      {/* Mobile Floating Cart Bar (clears raised center QR FAB cleanly above MobileBottomDock) */}
      {cartSummary.itemCount > 0 && (
        <div
          className="lg:hidden fixed bottom-[80px] md:bottom-4 left-0 right-0 z-30 px-3 pt-2 pointer-events-none"
        >
          <div className="pointer-events-auto rounded-2xl bg-[#18181B] text-white px-4 py-3 shadow-xl flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="text-left flex-1 min-w-0 cursor-pointer"
            >
              <div className="text-xs font-extrabold">
                {cartSummary.itemCount} {cartSummary.itemCount === 1 ? 'item' : 'items'} • ₹
                {cartSummary.subTotal.toFixed(0)}
              </div>
              <div className="text-[10.5px] text-zinc-300 truncate">Tap to review cart</div>
            </button>
            <button
              type="button"
              onClick={() => navigate(activeTableId ? '/checkout' : '/delivery')}
              className="px-4 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span>Checkout</span>
              <ArrowRight className="w-3.5 h-3.5 text-white" />
            </button>
          </div>
        </div>
      )}

      {/* Dish Customization & Instruction Sheet */}
      <DishDetailModal
        item={selectedDish}
        onClose={() => setSelectedDish(null)}
        onAdd={async (payload) => {
          await requestAddToCart(payload.item, {
            quantity: payload.quantity,
            variant: payload.variant,
            modifiers: payload.modifiers,
            cookingInstruction: payload.cookingInstruction,
          });
        }}
      />
    </div>
  );
}
