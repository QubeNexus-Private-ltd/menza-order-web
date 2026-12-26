import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Clock,
  Coffee,
  Cookie,
  Flame,
  Heart,
  LayoutGrid,
  MapPin,
  Minus,
  Phone,
  Pizza,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Utensils,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';
import DishDetailModal from '../components/DishDetailModal';
import { cleanImageUrl } from '../components/RestaurantCard';
import { MenuItem } from '../types';
import * as api from '../services/api';
import {
  calculateCartPricingSummary,
  getCartLineKey,
  getItemEffectiveUnitPrice,
} from '@shared/cartUtils';
import {
  getStoreClosedMessage,
  getStoreStatusLabel,
  isStoreAcceptingOrders,
} from '@shared/storeStatusUtils';

type DietaryFilter = 'all' | 'veg' | 'nonveg';

function getCategoryIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes('pizza') || n.includes('italian') || n.includes('pasta')) return Pizza;
  if (n.includes('drink') || n.includes('bev') || n.includes('tea') || n.includes('coffee') || n.includes('shake')) return Coffee;
  if (n.includes('dessert') || n.includes('sweet') || n.includes('cake') || n.includes('ice')) return Cookie;
  if (n.includes('starter') || n.includes('tandoor') || n.includes('grill') || n.includes('chicken') || n.includes('spicy')) return Flame;
  if (n.includes('special') || n.includes('chef') || n.includes('combo')) return Sparkles;
  return Utensils;
}

export default function StorefrontPage() {
  const navigate = useNavigate();
  const { encRestId: paramEncId, restaurantSlug: paramSlug, encTableId: paramTableId } = useParams();
  const [searchParams] = useSearchParams();

  const effectiveEncId =
    paramSlug ||
    paramEncId ||
    searchParams.get('r') ||
    searchParams.get('encRestId') ||
    searchParams.get('slug') ||
    searchParams.get('restId') ||
    '';
  const effectiveTableId =
    paramTableId || searchParams.get('tableId') || searchParams.get('t') || null;

  const {
    catalog,
    storeOperatingStatus,
    storeStatusRefreshing,
    refreshStoreOperatingStatus,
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
    menuSearchQuery: searchQuery,
    setMenuSearchQuery: setSearchQuery,
    showToast,
  } = useMarketplace();

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietary, setDietary] = useState<DietaryFilter>('all');
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});

  // Load restaurant catalog when route params change
  useEffect(() => {
    if (!effectiveEncId) return;
    const normParam = effectiveEncId.trim().toLowerCase();
    const sameStore =
      catalog &&
      (catalog.encryptedRestaurantId === effectiveEncId ||
        String(catalog.restaurantId) === effectiveEncId ||
        (catalog.storeSlug && String(catalog.storeSlug).toLowerCase() === normParam));
    if (!sameStore || String(activeTableId || '') !== String(effectiveTableId || '')) {
      void loadRestaurantCatalog(effectiveEncId, effectiveTableId);
    }
  }, [effectiveEncId, effectiveTableId]);

  // Reset local filters cleanly when switching to a different restaurant
  useEffect(() => {
    setSelectedCategory('ALL');
    setSearchQuery('');
    setDietary('all');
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

    return matched;
  }, [catalog?.items, dietary, searchQuery, selectedCategory, categories]);

  const isTableOrder = Boolean(activeTableId);
  const effectiveOrderTypeId = isTableOrder
    ? 1
    : preferredOrderMode === 'delivery'
    ? 3
    : preferredOrderMode === 'dinein'
    ? 1
    : 2;

  const cartSummary = useMemo(
    () => calculateCartPricingSummary(cartItems, catalog, effectiveOrderTypeId, isTableOrder),
    [cartItems, catalog, effectiveOrderTypeId, isTableOrder]
  );

  // Group items by category when browsing "All Dishes" with no search query active
  const groupedSections = useMemo(() => {
    if (searchQuery.trim() || selectedCategory !== 'ALL') {
      return null;
    }
    const groups: Array<{ id: string; name: string; items: MenuItem[] }> = [];
    const placedIndices = new Set<number>();

    for (const cat of categories) {
      const matched: MenuItem[] = [];
      filteredItems.forEach((item: any, idx: number) => {
        if (placedIndices.has(idx)) return;
        const itemCatId = String(item.categoryId ?? item.categoryName ?? '');
        const itemCatName = String(item.categoryName || '').toLowerCase();
        const catNameLower = String(cat.name || '').toLowerCase();
        if (itemCatId === cat.id || (catNameLower && itemCatName === catNameLower)) {
          matched.push(item);
          placedIndices.add(idx);
        }
      });
      if (matched.length > 0) {
        groups.push({ id: cat.id, name: cat.name, items: matched });
      }
    }

    const uncategorized = filteredItems.filter((_: any, idx: number) => !placedIndices.has(idx));
    if (uncategorized.length > 0) {
      groups.push({ id: '__other__', name: groups.length > 0 ? 'More Dishes' : 'Full Menu', items: uncategorized });
    }
    return groups;
  }, [categories, filteredItems, searchQuery, selectedCategory]);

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

  if ((catalogLoading || !catalog) && !catalogError) {
    return (
      <div className="max-w-7xl min-[1600px]:max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="h-52 rounded-3xl bg-white border border-[#EAE5DC] animate-pulse" />
        <div className="grid grid-cols-1 min-[769px]:grid-cols-12 gap-5">
          <div className="hidden min-[769px]:block min-[769px]:col-span-3 xl:col-span-2 h-80 rounded-2xl bg-white border border-[#EAE5DC] animate-pulse" />
          <div className="min-[769px]:col-span-9 xl:col-span-10 grid grid-cols-1 min-[481px]:grid-cols-2 min-[1025px]:grid-cols-3 min-[1600px]:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-60 rounded-2xl bg-white border border-[#EAE5DC] animate-pulse" />
            ))}
          </div>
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
            : ENV.ENABLE_MARKETPLACE_LANDING
            ? 'Please scan a fresh QR code or pick an open restaurant from our marketplace.'
            : 'Please check the store URL or scan a fresh table/counter QR code at the restaurant.'}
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
            className="px-5 py-2.5 rounded-xl bg-[#E85D04] text-white text-xs font-extrabold"
          >
            {ENV.ENABLE_MARKETPLACE_LANDING ? 'Explore All Restaurants' : 'Scan Store QR'}
          </Link>
        </div>
      </div>
    );
  }

  if (!catalog) {
    return null;
  }

  const isStoreOpen = isStoreAcceptingOrders(storeOperatingStatus);
  const storeStatusLabel = getStoreStatusLabel(storeOperatingStatus, false);
  const storeStatusCompactLabel = getStoreStatusLabel(storeOperatingStatus, true);
  const storeClosedMessage = getStoreClosedMessage(storeOperatingStatus);
  const isDeliveryAllowed = !isTableOrder && catalog.isDeliveryEnabled !== false;
  const isDineInAllowed = catalog.isDineInEnabled !== false;
  const isPickupAllowed = catalog.isSelfPickupEnabled !== false;
  const cuisinesList = Array.isArray(catalog.cuisines) ? catalog.cuisines : [];
  const tableBlockedMessage = activeTable?.isCleaning
    ? `Table ${activeTable.tableNumber || ''} is currently being prepared.`
    : activeTable?.occupiedByOther
    ? `Table ${activeTable.tableNumber || ''} already has an active dining session.`
    : null;

  const bannerSrc =
    !failedImages['store-banner'] &&
    (cleanImageUrl(catalog.bannerImageUrl) || cleanImageUrl(catalog.imageUrl));
  const logoSrc =
    (!failedImages['store-logo'] && cleanImageUrl(catalog.logoUrl)) || bannerSrc || '';

  const toggleFavorite = (key: string) => {
    setFavorites((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleShareStore = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: catalog.restaurantName,
          text: `Order direct from ${catalog.restaurantName}`,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Restaurant link copied to clipboard', 'success');
    } catch {
      showToast('Unable to share link right now', 'info');
    }
  };

  const renderDietaryMark = (isVeg: boolean) => (
    <span
      className={`inline-flex items-center justify-center w-4 h-4 rounded-[4px] bg-white border shrink-0 shadow-2xs ${
        !isVeg ? 'border-red-600' : 'border-emerald-600'
      }`}
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      <span className={`w-2 h-2 rounded-full ${!isVeg ? 'bg-red-600' : 'bg-emerald-600'}`} />
    </span>
  );

  const renderCartControl = (item: MenuItem, compact = false) => {
    const id = Number(item.itemId || item.id || 0);
    const { totalQty, firstLine } = getSimpleItemCartInfo(item);
    const isAvail = item.isAvailable !== false;
    const isCustomisable =
      (Array.isArray(item.variants) && item.variants.length > 0) ||
      (Array.isArray(item.modifiers) && item.modifiers.length > 0);

    if (!isAvail) {
      return (
        <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-full bg-zinc-100 border border-zinc-200 text-[11px] font-bold text-zinc-500">
          Sold Out
        </span>
      );
    }

    if (totalQty === 0) {
      if (!isStoreOpen) {
        return (
          <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-full bg-zinc-100 border border-zinc-200 text-[11px] font-bold text-zinc-500">
            {storeStatusCompactLabel}
          </span>
        );
      }
      return (
        <button
          type="button"
          onClick={() => void handleQuickAdd(item)}
          aria-label={`Add ${item.itemName || item.name}`}
          className={`${
            compact ? 'h-8 px-3.5 text-xs' : 'h-9 px-4 text-xs'
          } rounded-full bg-[#FFF8F3] hover:bg-gradient-to-r hover:from-[#FF7A1A] hover:to-[#EA4C08] text-[#E85D04] hover:text-white border border-[#F2A679] hover:border-[#E85D04] font-extrabold tracking-tight shadow-2xs transition-all cursor-pointer inline-flex items-center justify-center gap-1 shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      );
    }

    if (isCustomisable) {
      return (
        <button
          type="button"
          disabled={!isStoreOpen}
          onClick={() => setSelectedDish(item)}
          className={`${
            compact ? 'h-8 px-3 text-[11px]' : 'h-9 px-3.5 text-xs'
          } rounded-full bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0`}
        >
          <span>In Cart ({totalQty})</span>
          <Plus className="w-3 h-3" />
        </button>
      );
    }

    return (
      <div
        className={`inline-flex items-center rounded-full bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] text-white shadow-xs overflow-hidden shrink-0 ${
          compact ? 'h-8' : 'h-9'
        }`}
      >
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
          className={`${compact ? 'w-7 h-8' : 'w-8 h-9'} flex items-center justify-center hover:bg-[#D94E04] transition-colors cursor-pointer`}
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="w-5 text-center text-xs font-black tabular-nums">{totalQty}</span>
        <button
          type="button"
          disabled={!isStoreOpen}
          onClick={() => void requestAddToCart(item, { quantity: 1 })}
          aria-label={`Add one more ${item.itemName || item.name}`}
          className={`${compact ? 'w-7 h-8' : 'w-8 h-9'} flex items-center justify-center hover:bg-[#D94E04] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const renderMenuItemCard = (item: MenuItem, imgKey: string) => {
    const rawImg = item.imageUrl && item.imageUrl !== api.IMAGE_NOT_AVAILABLE ? item.imageUrl : '';
    const hasImg = Boolean(rawImg) && !failedImages[imgKey];
    const price = Number(item.price ?? item.amount ?? 0);
    const isAvail = item.isAvailable !== false;
    const isVeg = api.normalizeItemVegFlag(item);
    const prepTime = String(item.preparationTime || '').trim();
    const unitLabel = api.formatServingUnitLabel(item);
    const isPopular = Boolean((item as any).isPopular || (item as any).isRecommended || (item as any).isBestSeller);
    const dishRating = Number((item as any).ratingAvg ?? (item as any).rating ?? 0);
    const isCustomisable =
      (Array.isArray(item.variants) && item.variants.length > 0) ||
      (Array.isArray(item.modifiers) && item.modifiers.length > 0);
    const itemFavKey = `dish_${Number(item.itemId || item.id || 0)}`;
    const isFav = Boolean(favorites[itemFavKey]);

    return (
      <article
        key={imgKey}
        className={`group rounded-2xl bg-white border border-[#EAE4DC] hover:border-[#E85D04]/40 overflow-hidden shadow-[0_2px_10px_-4px_rgba(24,24,27,0.06)] hover:shadow-[0_12px_26px_-10px_rgba(232,93,4,0.16)] transition-all duration-200 flex flex-row min-[481px]:flex-col justify-between ${
          !isAvail ? 'opacity-60' : ''
        }`}
      >
        {/* Tablet/Desktop/LED Top Dish Photo Banner (hidden on <481px compact row) */}
        <div className="hidden min-[481px]:block relative h-36 xl:h-40 w-full overflow-hidden bg-[#FAF7F2]">
          <button
            type="button"
            onClick={() => setSelectedDish(item)}
            aria-label={`View ${item.itemName || item.name}`}
            className="w-full h-full block cursor-pointer"
          >
            {hasImg ? (
              <>
                <img
                  src={rawImg}
                  alt={item.itemName || item.name || 'Dish'}
                  onError={() => setFailedImages((p) => ({ ...p, [imgKey]: true }))}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#FFF5EE] via-[#FDF8F4] to-[#F6ECE4] flex flex-col items-center justify-center p-4 text-center">
                <Utensils className="w-7 h-7 text-[#E85D04]/50 mb-1" />
                <span className="text-[11px] font-bold text-[#71717A] line-clamp-1">
                  {item.itemName || item.name}
                </span>
              </div>
            )}
          </button>

          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
            {renderDietaryMark(isVeg)}
            <button
              type="button"
              onClick={() => toggleFavorite(itemFavKey)}
              aria-label={`Favorite ${item.itemName || item.name}`}
              className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 border border-[#EAE4DC] flex items-center justify-center text-[#71717A] hover:text-[#E85D04] shadow-xs cursor-pointer transition-colors"
            >
              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
          </div>

          {prepTime && (
            <span className="pointer-events-none absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[10px] font-bold text-white">
              <Clock className="w-2.5 h-2.5 text-amber-300" />
              <span>{prepTime}</span>
            </span>
          )}
        </div>

        {/* Mobile (<481px) Left Square Thumbnail + Text | Tablet+ Card Body */}
        <div className="flex-1 min-w-0 p-3 min-[481px]:p-3.5 flex flex-row min-[481px]:flex-col items-center min-[481px]:items-stretch justify-between gap-3">
          {/* Mobile-only compact photo */}
          {hasImg && (
            <button
              type="button"
              onClick={() => setSelectedDish(item)}
              className="min-[481px]:hidden relative w-16 h-16 rounded-xl overflow-hidden bg-[#FAF7F2] border border-[#EAE4DC] shrink-0 cursor-pointer"
              aria-label={`View ${item.itemName || item.name}`}
            >
              <img
                src={rawImg}
                alt={item.itemName || item.name || 'Dish'}
                onError={() => setFailedImages((p) => ({ ...p, [imgKey]: true }))}
                className="w-full h-full object-cover"
              />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSelectedDish(item)}
            className="flex-1 min-w-0 text-left space-y-1 cursor-pointer focus:outline-none"
          >
            <div className="flex items-center gap-1.5">
              <span className="min-[481px]:hidden">{renderDietaryMark(isVeg)}</span>
              <h3 className="text-[14px] min-[481px]:text-[15px] font-extrabold text-[#18181B] leading-snug line-clamp-1 group-hover:text-[#E85D04] transition-colors">
                {item.itemName || item.name}
              </h3>
            </div>

            {item.description && (
              <p className="hidden min-[481px]:block text-[11.5px] text-[#71717A] line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            )}

            <div className="flex items-baseline flex-wrap gap-1.5">
              <span className="text-sm min-[481px]:text-[15px] font-black text-[#18181B] tabular-nums">
                ₹{price.toFixed(0)}
              </span>
              {unitLabel && (
                <span className="text-[11px] font-medium text-[#71717A]">/ {unitLabel}</span>
              )}
              {isCustomisable && (
                <span className="text-[10.5px] font-bold text-[#E85D04]">· Customisable</span>
              )}
            </div>
          </button>

          {/* Card Footer: Rating/Badge + Add Button */}
          <div className="shrink-0 min-[481px]:w-full min-[481px]:pt-2 min-[481px]:border-t min-[481px]:border-dashed min-[481px]:border-[#EFEAE1] flex items-center justify-between gap-2">
            <div className="hidden min-[481px]:flex items-center gap-1.5 text-[11px] font-bold text-[#52525B] min-w-0 truncate">
              {dishRating > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                  <span className="text-[#18181B] font-extrabold tabular-nums">
                    {dishRating.toFixed(1)}
                  </span>
                </span>
              ) : isPopular ? (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                  <span>Bestseller</span>
                </span>
              ) : (
                <span className="text-[10.5px] font-medium text-[#71717A] truncate">
                  {prepTime ? `Prep ${prepTime}` : 'Freshly made'}
                </span>
              )}
            </div>
            {renderCartControl(item, true)}
          </div>
        </div>
      </article>
    );
  };

  const fullAddress = [catalog.address, catalog.city, catalog.state].filter(Boolean).join(', ');

  return (
    <div
      className={`max-w-7xl min-[1600px]:max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-5 ${
        cartSummary.itemCount > 0 ? 'pb-36 md:pb-24' : 'pb-28 md:pb-12'
      }`}
    >
      {/* 1. Large Restaurant Header Card (Desktop Overlays + Mobile Clean Stack) */}
      <section className="rounded-3xl bg-white border border-[#EAE4DC] shadow-[0_8px_28px_-16px_rgba(24,24,27,0.09)] overflow-hidden">
        {/* Banner Cover Image */}
        <div className="relative h-32 sm:h-48 lg:h-52 w-full bg-gradient-to-br from-[#23120B] via-[#4A1F14] to-[#B83209] overflow-hidden">
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={`${catalog.restaurantName} cover`}
              onError={() => setFailedImages((p) => ({ ...p, 'store-banner': true }))}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 35%, rgba(255, 196, 140, 0.45), transparent 50%), radial-gradient(circle at 82% 25%, rgba(255, 120, 75, 0.4), transparent 45%)',
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/15" />

          {/* Mobile Banner Corner Badges */}
          <div className="sm:hidden absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold text-white shadow-xs ${
                  isStoreOpen ? 'bg-[#16A34A]' : 'bg-red-600'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full bg-white ${isStoreOpen ? 'animate-pulse' : ''}`} />
                {storeStatusLabel}
              </span>
              <button
                type="button"
                onClick={() => void refreshStoreOperatingStatus()}
                disabled={storeStatusRefreshing}
                aria-label="Refresh restaurant open status"
                title="Refresh open/closed status"
                className="w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${storeStatusRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {catalog.ratingAvg > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-extrabold text-white">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {Number(catalog.ratingAvg).toFixed(1)}
              </span>
            )}
          </div>

          {/* Desktop/Tablet Overlay Identity inside Banner */}
          <div className="hidden sm:flex absolute inset-x-0 bottom-8 px-6 lg:px-7 items-center gap-4 z-10">
            <div className="w-20 h-20 lg:w-22 lg:h-22 rounded-2xl bg-white ring-2 ring-white/30 overflow-hidden flex items-center justify-center shrink-0 shadow-xl">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt={catalog.restaurantName}
                  onError={() => setFailedImages((p) => ({ ...p, 'store-logo': true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-[#FFF4EC] flex items-center justify-center">
                  <Store className="w-8 h-8 text-[#E85D04]" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1.5 text-white">
              <h1 className="font-display text-2xl lg:text-3xl font-black tracking-tight leading-tight truncate drop-shadow-xs">
                {catalog.restaurantName}
              </h1>
              <p className="text-xs lg:text-sm text-white/90 flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#FF8C66] shrink-0" />
                <span className="truncate">
                  {fullAddress || (cuisinesList.length > 0 ? cuisinesList.join(' · ') : 'Direct Outlet Storefront')}
                </span>
              </p>
              <div className="flex items-center flex-wrap gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold text-white shadow-xs ${
                    isStoreOpen ? 'bg-[#16A34A]' : 'bg-red-600'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full bg-white ${isStoreOpen ? 'animate-pulse' : ''}`} />
                  {storeStatusLabel}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshStoreOperatingStatus()}
                  disabled={storeStatusRefreshing}
                  aria-label="Refresh restaurant open status"
                  title="Refresh open/closed status"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${storeStatusRefreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden lg:inline">Refresh</span>
                </button>

                {catalog.ratingAvg > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-extrabold text-white">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{Number(catalog.ratingAvg).toFixed(1)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Identity Block (shown below banner on small phones) */}
        <div className="sm:hidden px-4 pt-3.5 pb-2 flex items-center gap-3">
          <div className="w-13 h-13 rounded-2xl bg-white border border-[#EAE4DC] overflow-hidden flex items-center justify-center shrink-0 shadow-xs">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={catalog.restaurantName}
                onError={() => setFailedImages((p) => ({ ...p, 'store-logo': true }))}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-[#FFF4EC] flex items-center justify-center">
                <Store className="w-6 h-6 text-[#E85D04]" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-black text-[#18181B] leading-tight truncate">
              {catalog.restaurantName}
            </h1>
            <p className="text-xs text-[#71717A] flex items-center gap-1 truncate mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
              <span className="truncate">{fullAddress || 'Direct Outlet Storefront'}</span>
            </p>
          </div>
        </div>

        {/* 2. Ordering Modes Pill Switch (Overlaps Banner Seam Cleanly on Desktop) */}
        <div className="px-4 sm:px-6 pt-1 sm:pt-0 sm:-mt-5 relative z-20">
          <div className="w-full sm:w-auto inline-flex items-center p-1 rounded-2xl bg-[#FAF7F2] sm:bg-white border border-[#EAE4DC] shadow-sm gap-1">
            {isTableOrder ? (
              <span className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#F7DEC9] px-4 py-2 text-xs font-extrabold text-[#E85D04]">
                <Utensils className="w-3.5 h-3.5" />
                <span>Dine-In · Table {activeTable?.tableNumber || activeTableId}</span>
              </span>
            ) : (
              <>
                {isDineInAllowed && (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('dinein')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer ${
                      preferredOrderMode === 'dinein'
                        ? 'bg-white text-[#E85D04] border border-[#F7DEC9] shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B] border border-transparent'
                    }`}
                  >
                    <Utensils className="w-3.5 h-3.5 shrink-0" />
                    <span>Dine-In</span>
                  </button>
                )}
                {isPickupAllowed && (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('takeaway')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer ${
                      preferredOrderMode === 'takeaway'
                        ? 'bg-white text-[#E85D04] border border-[#F7DEC9] shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B] border border-transparent'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    <span>Takeaway</span>
                  </button>
                )}
                {isDeliveryAllowed && (
                  <button
                    type="button"
                    onClick={() => setPreferredOrderMode('delivery')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer ${
                      preferredOrderMode === 'delivery'
                        ? 'bg-white text-[#E85D04] border border-[#F7DEC9] shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B] border border-transparent'
                    }`}
                  >
                    <Bike className="w-3.5 h-3.5 shrink-0" />
                    <span>Delivery</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {!isStoreOpen && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-900 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-black text-red-800">{storeStatusLabel}</div>
                <p className="font-medium text-red-700 mt-0.5 leading-snug">{storeClosedMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshStoreOperatingStatus()}
              disabled={storeStatusRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-100/60 text-red-700 text-[11px] font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${storeStatusRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        )}

        {tableBlockedMessage && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{tableBlockedMessage}</span>
          </div>
        )}

        {/* 3. Delivery Information, Contact & Actions Row */}
        <div className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold text-[#52525B]">
            {catalog.avgPrepTimeMinutes > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#E85D04] shrink-0" />
                <span>~{catalog.avgPrepTimeMinutes} mins prep</span>
              </span>
            )}

            {catalog.isDeliveryEnabled && (
              <span className="inline-flex items-center gap-1.5">
                <Bike className="w-4 h-4 text-[#E85D04] shrink-0" />
                <span>
                  {Number(catalog.deliveryFee || 0) === 0 ? (
                    <span className="text-[#15803D] font-extrabold">FREE Self-Delivery</span>
                  ) : (
                    <>
                      <span>Self-Delivery ₹{Number(catalog.deliveryFee).toFixed(0)}</span>
                      {catalog.freeDeliveryAbove > 0 && (
                        <span className="text-[#15803D] font-extrabold ml-1">
                          (Free ≥ ₹{Number(catalog.freeDeliveryAbove).toFixed(0)})
                        </span>
                      )}
                    </>
                  )}
                </span>
              </span>
            )}

            {catalog.contactNumber && (
              <a
                href={`tel:${catalog.contactNumber}`}
                className="inline-flex items-center gap-1.5 text-[#18181B] hover:text-[#E85D04] no-underline font-bold"
              >
                <Phone className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
                <span>{catalog.contactNumber}</span>
              </a>
            )}

            {Number(catalog.minDeliveryOrderAmount || 0) > 0 && (
              <span className="text-[#71717A]">
                Min order ₹{Number(catalog.minDeliveryOrderAmount).toFixed(0)}
              </span>
            )}

            {catalog.fssaiNumber && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2F4B37]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845]" />
                <span>FSSAI {catalog.fssaiNumber}</span>
              </span>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareStore()}
              aria-label="Share restaurant menu"
              className="w-9 h-9 rounded-full border border-[#EAE4DC] bg-white hover:border-[#E85D04] text-[#52525B] hover:text-[#E85D04] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite('store-header')}
              aria-label="Bookmark restaurant"
              className="w-9 h-9 rounded-full border border-[#EAE4DC] bg-white hover:border-[#E85D04] text-[#52525B] hover:text-[#E85D04] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Heart className={`w-4 h-4 ${favorites['store-header'] ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {/* 4. Responsive Single-Row Dietary Filter Bar (All · Veg · Non-Veg) */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setDietary('all')}
            className={`h-8 sm:h-9 px-3.5 sm:px-5 rounded-full text-[11.5px] sm:text-xs font-extrabold transition-all cursor-pointer shrink-0 border ${
              dietary === 'all'
                ? 'bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] text-white border-[#F26311] shadow-xs'
                : 'bg-white text-[#52525B] border-[#EFE7DF] hover:border-[#E85D04]/45'
            }`}
          >
            All
          </button>

          <button
            type="button"
            onClick={() => setDietary('veg')}
            className={`h-8 sm:h-9 px-3 sm:px-4 rounded-full text-[11.5px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer shrink-0 border ${
              dietary === 'veg'
                ? 'bg-[#EFF7F2] text-[#2F4B37] border-[#16A34A] ring-1 ring-[#16A34A]/20'
                : 'bg-white text-[#18181B] border-[#EAE4DC] hover:border-[#16A34A]/50'
            }`}
          >
            {renderDietaryMark(true)}
            <span>Veg</span>
          </button>

          <button
            type="button"
            onClick={() => setDietary('nonveg')}
            className={`h-8 sm:h-9 px-3 sm:px-4 rounded-full text-[11.5px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer shrink-0 border ${
              dietary === 'nonveg'
                ? 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626] ring-1 ring-[#DC2626]/20'
                : 'bg-white text-[#18181B] border-[#EAE4DC] hover:border-[#DC2626]/50'
            }`}
          >
            {renderDietaryMark(false)}
            <span>Non-Veg</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Horizontal Category Chips Strip (<=768px) */}
      {categories.length > 0 && (
        <div className="flex min-[769px]:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('ALL');
              if (searchQuery) setSearchQuery('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              selectedCategory === 'ALL' && !searchQuery
                ? 'bg-[#FDF0EA] text-[#E85D04] border-[#F7DEC9]'
                : 'bg-white text-[#52525B] border-[#EAE4DC]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>All ({catalog.items?.length || 0})</span>
          </button>
          {categories.map((cat: any) => {
            const active = selectedCategory === cat.id && !searchQuery;
            const CatIcon = getCategoryIcon(cat.name);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  if (searchQuery) setSearchQuery('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#FDF0EA] text-[#E85D04] border-[#F7DEC9]'
                    : 'bg-white text-[#52525B] border-[#EAE4DC]'
                }`}
              >
                <CatIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {cat.name} ({cat.count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Responsive Workspace Grid: Sidebar at >=769px + Multi-Column Menu */}
      <div className="grid grid-cols-1 min-[769px]:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Compact Categories Sidebar (Small Laptop 769px+ -> Desktop -> Large LED) */}
        <aside className="hidden min-[769px]:block min-[769px]:col-span-3 xl:col-span-2 sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto no-scrollbar">
          <div className="rounded-3xl bg-white border border-[#EAE4DC] p-3.5 space-y-2.5 shadow-[0_6px_22px_-14px_rgba(24,24,27,0.08)]">
            <div className="flex items-center justify-between px-1.5 pt-0.5">
              <h2 className="text-xs sm:text-sm font-black text-[#18181B]">
                Categories
              </h2>
              {(selectedCategory !== 'ALL' || dietary !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    setDietary('all');
                    setSearchQuery('');
                  }}
                  className="text-[11px] font-bold text-[#E85D04] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  if (searchQuery) setSearchQuery('');
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                  selectedCategory === 'ALL' && !searchQuery
                    ? 'bg-[#FDF0EA] text-[#E85D04] font-extrabold'
                    : 'text-[#3F3F46] font-semibold hover:bg-[#FAF7F2]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    selectedCategory === 'ALL' && !searchQuery
                      ? 'bg-[#E85D04] text-white'
                      : 'bg-[#FAF7F2] text-[#71717A]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">
                  All ({Array.isArray(catalog.items) ? catalog.items.length : 0})
                </span>
              </button>

              {categories.map((cat: any) => {
                const active = selectedCategory === cat.id && !searchQuery;
                const CatIcon = getCategoryIcon(cat.name);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      if (searchQuery) setSearchQuery('');
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                      active
                        ? 'bg-[#FDF0EA] text-[#E85D04] font-extrabold'
                        : 'text-[#3F3F46] font-semibold hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#E85D04] text-white' : 'bg-[#FAF7F2] text-[#71717A]'
                      }`}
                    >
                      <CatIcon className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate text-left">
                      {cat.name} ({cat.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Products Grid */}
        <main className="min-[769px]:col-span-9 xl:col-span-10 space-y-6">
          {/* Active Search Banner */}
          {searchQuery.trim() && (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#FFF5EE] border border-[#F7DEC9] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
                <span className="text-[#52525B] truncate">
                  Showing dishes matching <strong className="text-[#18181B]">&ldquo;{searchQuery}&rdquo;</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#F7DEC9] text-[11px] font-extrabold text-[#E85D04] hover:bg-[#E85D04] hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          )}

          {/* 5. Full Menu Sections Grid (Responsive Across Mobile, Tablet, Small Laptop, Desktop, Large LED) */}
          <div>
            {filteredItems.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#EAE4DC] p-10 text-center space-y-3">
                <Utensils className="w-8 h-8 text-[#E85D04] mx-auto" />
                <h3 className="text-base font-extrabold text-[#18181B]">No matching dishes found</h3>
                <p className="text-xs text-[#71717A]">
                  Try clearing your search or switching back to All Dishes.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    setSearchQuery('');
                    setDietary('all');
                  }}
                  className="px-4 py-2 rounded-full bg-[#E85D04] text-white text-xs font-extrabold cursor-pointer"
                >
                  Show All Dishes
                </button>
              </div>
            ) : groupedSections ? (
              <div className="space-y-7">
                {groupedSections.map((section) => {
                  const SectionIcon = getCategoryIcon(section.name);
                  return (
                    <section key={section.id} className="space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#EAE4DC] pb-2">
                        <h2 className="text-base sm:text-lg font-black text-[#18181B] tracking-tight flex items-center gap-2">
                          <SectionIcon className="w-4 h-4 text-[#E85D04] shrink-0" />
                          <span>{section.name}</span>
                        </h2>
                        <span className="text-xs font-semibold text-[#71717A] tabular-nums">
                          {section.items.length} {section.items.length === 1 ? 'dish' : 'dishes'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 min-[481px]:grid-cols-2 min-[1025px]:grid-cols-3 min-[1600px]:grid-cols-4 gap-3.5 sm:gap-4">
                        {section.items.map((item: MenuItem, idx: number) =>
                          renderMenuItemCard(item, `${section.id}_${Number(item.itemId || item.id || idx)}_${idx}`)
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#EAE4DC] pb-2">
                  <h2 className="text-base sm:text-lg font-black text-[#18181B] tracking-tight">
                    {searchQuery
                      ? 'Search results'
                      : categories.find((c: any) => c.id === selectedCategory)?.name || 'Category'}
                  </h2>
                  <span className="text-xs font-semibold text-[#71717A] tabular-nums">
                    {filteredItems.length} {filteredItems.length === 1 ? 'dish' : 'dishes'}
                  </span>
                </div>
                <div className="grid grid-cols-1 min-[481px]:grid-cols-2 min-[1025px]:grid-cols-3 min-[1600px]:grid-cols-4 gap-3.5 sm:gap-4">
                  {filteredItems.map((item: MenuItem, idx: number) =>
                    renderMenuItemCard(item, `${Number(item.itemId || item.id || idx)}_${idx}`)
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Universal Floating Cart Bar */}
      {cartSummary.itemCount > 0 && (
        <div className="fixed bottom-[82px] md:bottom-5 lg:bottom-6 left-0 right-0 z-30 px-3 sm:px-6 pointer-events-none">
          <div className="max-w-lg mx-auto pointer-events-auto rounded-2xl bg-[#18181B] text-white px-4 py-3 shadow-2xl border border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="text-left flex-1 min-w-0 cursor-pointer"
            >
              <div className="text-xs sm:text-sm font-extrabold">
                {cartSummary.itemCount} {cartSummary.itemCount === 1 ? 'item' : 'items'} · ₹
                {cartSummary.subTotal.toFixed(0)}
              </div>
              <div className="text-[11px] text-zinc-300 truncate">Tap to view your cart</div>
            </button>
            <button
              type="button"
              onClick={() => navigate(activeTableId ? '/checkout' : '/delivery')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 transition-all shadow-[0_8px_18px_-6px_rgba(234,76,8,0.45)] cursor-pointer"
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
