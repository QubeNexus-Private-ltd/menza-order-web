import React, { useEffect, useState, useCallback } from 'react';
import {
  QrCode,
  Utensils,
  AlertCircle,
  Camera,
  Bike,
  ShoppingBag,
  ChevronRight,
  ArrowRight,
  MapPin,
  Search,
  Store,
  X,
  Loader2,
  RefreshCw,
  Map as MapIcon,
  LayoutGrid,
  Award,
  Zap,
  Sparkles,
} from 'lucide-react';
import * as api from '../services/api';
import { NearbyCuisineOption, NearbyRestaurantCard } from '../types';
import { readClipboardTextSafe, requestHostLocationPermission } from '../utils/platformBridge';
import ExploreMapSearch from './ExploreMapSearch';
import RestaurantCard, { cleanImageUrl } from './RestaurantCard';
import LiveOrderBanner from './landing/LiveOrderBanner';
import LandingHeroSection, { HERO_MODE_CONFIG, OrderModeKey } from './landing/LandingHeroSection';
import CuisineDiscoverySection from './landing/CuisineDiscoverySection';
import OffersShowcaseSection from './landing/OffersShowcaseSection';
import HowMenzaWorksSection from './landing/HowMenzaWorksSection';
import PartnerPromotionSection from './landing/PartnerPromotionSection';
import MarketplaceFooter from './landing/MarketplaceFooter';

const GPS_DISCONNECTED_KEY = 'menza_gps_disconnected';

type DietaryFilter = 'all' | 'veg' | 'nonveg';
type ServiceFilter = 'all' | 'delivery' | 'dinein' | 'pickup';
type SortOption = 'recommended' | 'nearest' | 'rating' | 'fastest';

export interface LandingPageProps {
  onOpenScanner: () => void;
  onOpenLocationPicker?: () => void;
  isInvalidRestaurant?: boolean;
  activeOrder?: any;
  onTrackOrder?: (orderId: string | number) => void;
  onExploreDelivery?: () => void;
  onOpenLinkOrCode?: (rawInput: string) => boolean | Promise<boolean>;
  onSelectRestaurant?: (encryptedRestaurantId: string) => void | Promise<void>;
  hideTopHeader?: boolean;
  initialMode?: OrderModeKey;
  onModeChange?: (mode: OrderModeKey) => void;
  externalCoords?: { lat: number; lng: number; label: string } | null;
}

export default function LandingPage({
  onOpenScanner,
  onOpenLocationPicker,
  isInvalidRestaurant = false,
  activeOrder,
  onTrackOrder,
  onOpenLinkOrCode,
  onSelectRestaurant,
  hideTopHeader = false,
  initialMode = 'dinein',
  onModeChange,
  externalCoords,
}: LandingPageProps) {
  const [selectedMode, setSelectedMode] = useState<OrderModeKey>(initialMode);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [submittingLink, setSubmittingLink] = useState(false);

  // Discovery, GPS & Filter state
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string } | null>(() => {
    if (externalCoords) return externalCoords;
    if (typeof localStorage !== 'undefined' && localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true') {
      return null;
    }
    const cached = api.getLastCustomerLocation();
    return cached
      ? { lat: cached.lat, lng: cached.lng, label: cached.label || cached.city || 'Saved GPS' }
      : null;
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [showMapSearch, setShowMapSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('all');
  const [onlyTopRated, setOnlyTopRated] = useState(false);
  const [onlyFreeDelivery, setOnlyFreeDelivery] = useState(false);
  const [onlyFastPrep, setOnlyFastPrep] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

  const [nearbyList, setNearbyList] = useState<NearbyRestaurantCard[]>([]);
  const [availableCuisines, setAvailableCuisines] = useState<NearbyCuisineOption[]>([]);
  const [nearbyError, setNearbyError] = useState(false);
  const [loadingNearby, setLoadingNearby] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [recentRestaurants, setRecentRestaurants] = useState<any[]>(() => api.getRecentRestaurants());
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (externalCoords !== undefined) {
      setCoords(externalCoords);
    }
  }, [externalCoords?.lat, externalCoords?.lng, externalCoords?.label]);

  const scrollToExplore = useCallback(() => {
    const el = document.getElementById('explore-restaurants-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectOrderMode = (nextMode: OrderModeKey) => {
    setSelectedMode(nextMode);
    if (nextMode === 'delivery') setServiceFilter('delivery');
    else if (nextMode === 'dinein') setServiceFilter('dinein');
    else if (nextMode === 'takeaway') setServiceFilter('pickup');
    else setServiceFilter('all');
    if (onModeChange) onModeChange(nextMode);
  };

  const currentMode = HERO_MODE_CONFIG[selectedMode];
  const activeOrderId = activeOrder?.orderId || activeOrder?.id;

  useEffect(() => {
    if (!coords && sortBy === 'nearest') {
      setSortBy('recommended');
    }
  }, [coords, sortBy]);

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Refresh recent list when landing mounts
  useEffect(() => {
    setRecentRestaurants(api.getRecentRestaurants());
  }, []);

  // Silently check existing browser geolocation permission unless user explicitly turned GPS off
  useEffect(() => {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true') {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.permissions || !navigator.geolocation) return;
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((res) => {
        if (typeof localStorage !== 'undefined' && localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true') {
          return;
        }
        if (res.state === 'granted') {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (
                typeof localStorage !== 'undefined' &&
                localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true'
              ) {
                return;
              }
              const next = {
                lat: Number(pos.coords.latitude.toFixed(6)),
                lng: Number(pos.coords.longitude.toFixed(6)),
                label: 'Nearby GPS',
              };
              setCoords(next);
              api.saveLastCustomerLocation(next);
            },
            () => {},
            { timeout: 6000, maximumAge: 120000 }
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleDetectLocation = useCallback(() => {
    requestHostLocationPermission();
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusMsg('Location detection is unavailable in this browser.');
      return;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(GPS_DISCONNECTED_KEY);
      } catch {}
    }
    setDetectingGps(true);
    setGpsStatusMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: 'Current GPS',
        };
        setCoords(next);
        api.saveLastCustomerLocation(next);
        setDetectingGps(false);
        setGpsStatusMsg('');
      },
      (err) => {
        setDetectingGps(false);
        setGpsStatusMsg(
          err?.code === 1
            ? 'Location permission denied. Showing available restaurants by name & city.'
            : 'Could not lock GPS right now. Showing available restaurants.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  const handleDisconnectGps = useCallback(() => {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(GPS_DISCONNECTED_KEY, 'true');
      } catch {}
    }
    api.clearLastCustomerLocation();
    setDetectingGps(false);
    setCoords(null);
    setGpsStatusMsg('');
  }, []);

  const handleSelectMapLocation = useCallback(
    (loc: { lat: number; lng: number; label: string; city?: string }) => {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(GPS_DISCONNECTED_KEY);
        } catch {}
      }
      const next = {
        lat: Number(loc.lat.toFixed(6)),
        lng: Number(loc.lng.toFixed(6)),
        label: loc.label || loc.city || 'Map Pin',
      };
      setCoords(next);
      api.saveLastCustomerLocation({ ...next, city: loc.city || '' });
      setGpsStatusMsg('');
    },
    []
  );

  const handleRefreshDiscovery = useCallback(() => {
    setRecentRestaurants(api.getRecentRestaurants());
    setRefreshTick((prev) => prev + 1);
  }, []);

  const effectiveSortBy: SortOption = sortBy === 'nearest' && !coords ? 'recommended' : sortBy;

  // Fetch nearby restaurants whenever server-side filters, sort order, or location change
  useEffect(() => {
    let active = true;
    setLoadingNearby(true);
    setNearbyError(false);
    api
      .getNearbyRestaurants({
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        radiusKm: 15,
        dietary: dietaryFilter,
        mode: serviceFilter,
        q: debouncedQuery,
        minRating: onlyTopRated ? 4 : null,
        freeDelivery: onlyFreeDelivery,
        maxPrepMinutes: onlyFastPrep ? 20 : null,
        sortBy: effectiveSortBy,
        page: 1,
        pageSize: 50,
      })
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        const cuisines = Array.isArray(res?.availableCuisines) ? res.availableCuisines : [];
        setNearbyList(list);
        setAvailableCuisines(cuisines);
      })
      .catch(() => {
        if (active) {
          setNearbyList([]);
          setAvailableCuisines([]);
          setNearbyError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingNearby(false);
      });
    return () => {
      active = false;
    };
  }, [
    coords?.lat,
    coords?.lng,
    dietaryFilter,
    serviceFilter,
    debouncedQuery,
    onlyTopRated,
    onlyFreeDelivery,
    onlyFastPrep,
    effectiveSortBy,
    refreshTick,
  ]);

  const visibleRestaurants = nearbyList;

  const hasQuickFilters = onlyTopRated || onlyFreeDelivery || onlyFastPrep;
  const hasAnyFilters =
    dietaryFilter !== 'all' ||
    serviceFilter !== 'all' ||
    Boolean(searchQuery) ||
    hasQuickFilters ||
    effectiveSortBy !== 'recommended';

  const resetAllFilters = () => {
    setDietaryFilter('all');
    setServiceFilter('all');
    setSearchQuery('');
    setDebouncedQuery('');
    setOnlyTopRated(false);
    setOnlyFreeDelivery(false);
    setOnlyFastPrep(false);
    setSortBy('recommended');
  };

  const handleApplyQuickPerk = (perk: 'free_delivery' | 'top_rated' | 'fast_prep') => {
    if (perk === 'free_delivery') setOnlyFreeDelivery(true);
    if (perk === 'top_rated') setOnlyTopRated(true);
    if (perk === 'fast_prep') setOnlyFastPrep(true);
    scrollToExplore();
  };

  const handleOpenRestaurant = async (encRestId: string) => {
    if (!encRestId) return;
    if (typeof onSelectRestaurant === 'function') {
      await onSelectRestaurant(encRestId);
    } else if (typeof onOpenLinkOrCode === 'function') {
      await onOpenLinkOrCode(encRestId);
    }
  };

  const handleSubmitLink = async (e?: React.FormEvent, valueOverride?: string) => {
    if (e) e.preventDefault();
    const raw = (valueOverride ?? linkInput).trim();
    if (!raw) {
      setLinkError('Please paste a restaurant link or enter a store ID.');
      return;
    }
    setLinkError('');
    if (typeof onOpenLinkOrCode === 'function') {
      setSubmittingLink(true);
      try {
        const ok = await onOpenLinkOrCode(raw);
        if (!ok) {
          setLinkError('Could not recognize a restaurant ID in that text.');
        }
      } finally {
        setSubmittingLink(false);
      }
    } else {
      onOpenScanner();
    }
  };

  const handlePasteFromClipboard = async () => {
    const res = await readClipboardTextSafe();
    if (res.text) {
      setLinkInput(res.text);
      setLinkError('');
    } else {
      setLinkError(
        res.blocked
          ? 'Please allow clipboard access or paste directly into the box.'
          : 'Clipboard is empty. Copy a Menza link first or scan a QR.'
      );
    }
  };

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  return (
    <div
      className={`min-h-[100dvh] bg-[#FAF7F2] text-[#191715] flex flex-col ${
        hideTopHeader ? 'pt-0' : 'pt-16'
      }`}
    >
      {/* Standalone Top Header (hidden when global MarketplaceNavbar wraps LandingPage) */}
      {!hideTopHeader && (
        <header className="fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-b border-[#E0DDD8]">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D93802] to-[#B02900] flex items-center justify-center shadow-sm shrink-0">
                <Utensils className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <span className="font-display text-xl font-bold tracking-tight text-[#18181B] block leading-none truncate">
                  Menza<span className="text-[#D33401]">Order</span>
                </span>
                <span className="hidden sm:block text-[9.5px] font-bold text-stone-500 tracking-[0.14em] uppercase mt-1">
                  Direct Dining &amp; Delivery
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {coords ? (
                <button
                  type="button"
                  onClick={handleDisconnectGps}
                  title="Reset current GPS"
                  aria-label={`Reset ${coords.label}`}
                  className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-[#FFF1EC] hover:bg-red-50 border-[#FFD8CB] hover:border-red-200 text-[#D33401] hover:text-red-700 text-xs font-bold transition-all cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500 group-hover:bg-red-500 shrink-0 transition-colors" />
                  <span className="max-w-[115px] truncate">{coords.label}</span>
                  <span className="w-4 h-4 rounded-full bg-white/80 group-hover:bg-red-100 flex items-center justify-center shrink-0">
                    <X className="w-3 h-3" />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detectingGps}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold transition-all cursor-pointer bg-white hover:bg-stone-50 border-black/[0.08] text-stone-700 shadow-2xs"
                >
                  {detectingGps ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
                  )}
                  <span className="max-w-[120px] truncate">
                    {detectingGps ? 'Locating...' : 'Detect GPS'}
                  </span>
                </button>
              )}

              {activeOrderId && onTrackOrder && (
                <button
                  type="button"
                  onClick={() => onTrackOrder(activeOrderId)}
                  className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3.5 py-2 rounded-full text-xs font-extrabold transition-colors cursor-pointer shrink-0"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  <span className="truncate max-w-[105px]">Track #{activeOrderId}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Invalid Restaurant Link Alert */}
      {isInvalidRestaurant && (
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-4 rounded-2xl bg-red-50/95 border border-red-200/80 flex items-start gap-3 shadow-2xs">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900 leading-relaxed">
              <span className="font-extrabold text-sm block mb-0.5">Menu link expired or invalid</span>
              Pick a restaurant below, scan a fresh table QR code, or paste an updated link.
            </div>
          </div>
        </div>
      )}

      {/* Live Order Tracking Banner (when an active order exists) */}
      {activeOrderId && onTrackOrder && (
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-4">
          <LiveOrderBanner
            orderId={activeOrderId}
            orderStatus={activeOrder?.orderStatus}
            restaurantName={activeOrder?.restaurantName}
            onTrackOrder={onTrackOrder}
          />
        </div>
      )}

      {/* Full-Width Editorial Luxury Hero (Photography + Mode Tabs + Scan QR + Direct Pricing Trust) */}
      <div className={activeOrderId || isInvalidRestaurant ? 'mt-4' : ''}>
        <LandingHeroSection
          selectedMode={selectedMode}
          onSelectMode={handleSelectOrderMode}
          onOpenScanner={onOpenScanner}
          onExploreKitchens={scrollToExplore}
          linkInput={linkInput}
          onChangeLinkInput={(val) => {
            setLinkInput(val);
            if (linkError) setLinkError('');
          }}
          linkError={linkError}
          submittingLink={submittingLink}
          onSubmitLink={handleSubmitLink}
          onPasteFromClipboard={handlePasteFromClipboard}
        />
      </div>

      {/* Main Luxury Marketplace Flow */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-6 flex flex-col gap-9 sm:gap-12">
        {/* Recently Visited ("Order Again") Strip */}
        {recentRestaurants.length > 0 && (
          <section aria-label="Order again from recently visited kitchens" className="flex flex-col gap-3.5">
            <div className="flex items-end justify-between px-0.5">
              <div>
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#D33401]">
                  Pick Up Where You Left Off
                </span>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#18181B] tracking-[-0.02em] mt-0.5">
                  Order Again
                </h2>
              </div>
            </div>
            <div className="flex items-stretch gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
              {recentRestaurants.map((rec: any, recIdx: number) => {
                const recKey = `rec-${rec.encryptedRestaurantId || rec.restaurantId || recIdx}`;
                const rawRecLogo =
                  cleanImageUrl(rec.logoUrl) ||
                  cleanImageUrl(rec.bannerImageUrl) ||
                  cleanImageUrl(rec.imageUrl);
                const useFallbackRecLogo = !rawRecLogo || Boolean(failedImages[recKey]);
                const recLogoSrc = useFallbackRecLogo
                  ? '/images/restaurants/default-restaurant-logo.svg'
                  : rawRecLogo;
                return (
                  <button
                    key={rec.encryptedRestaurantId || rec.restaurantId || recIdx}
                    type="button"
                    onClick={() => handleOpenRestaurant(rec.encryptedRestaurantId)}
                    className="group min-w-[235px] max-w-[270px] bg-white hover:border-[#D33401]/50 hover:shadow-[0_12px_28px_-10px_rgba(211,52,1,0.22)] border border-[#E7E1DA] rounded-2xl p-3 flex items-center gap-3 text-left shrink-0 transition-all duration-200 cursor-pointer shadow-2xs"
                  >
                    <div className="w-12 h-12 rounded-xl bg-[#FFF4EF] border border-[#FFD8CB]/70 overflow-hidden flex items-center justify-center shrink-0">
                      <img
                        src={recLogoSrc}
                        alt={rec.restaurantName || 'Restaurant logo'}
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          if (!useFallbackRecLogo) {
                            markImageFailed(recKey);
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[14.5px] font-bold text-[#18181B] group-hover:text-[#D33401] transition-colors truncate">
                        {rec.restaurantName}
                      </p>
                      <p className="text-[11.5px] text-stone-500 truncate mt-0.5">
                        {rec.city || (rec.isDeliveryEnabled ? 'Delivery & Dine-In' : 'Dine-In')}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-[#D33401] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Cuisine Discovery ("What's on your mind?" - live from nearby stores' Cuisines) */}
        <CuisineDiscoverySection
          availableCuisines={availableCuisines}
          loading={loadingNearby}
          searchQuery={searchQuery}
          failedImages={failedImages}
          onMarkImageFailed={markImageFailed}
          onSelectCuisine={(queryValue) => {
            setSearchQuery(queryValue);
            scrollToExplore();
          }}
        />

        {/* Offers & Live Store Delivery Perks (derived strictly from live API records) */}
        <OffersShowcaseSection
          restaurants={nearbyList}
          loading={loadingNearby}
          onOpenRestaurant={handleOpenRestaurant}
          onApplyQuickPerk={handleApplyQuickPerk}
        />

        {/* Restaurant Discovery: Search, Filters, Sorting & Interactive Map */}
        <section id="explore-restaurants-section" className="flex flex-col gap-5 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
            <div>
              <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#D33401]">
                {coords ? 'GPS Discovery Feed' : 'Curated Partner Directory'}
              </span>
              <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18181B] tracking-[-0.025em]">
                  {coords ? 'Restaurants Near You' : 'Explore Kitchens & Tables'}
                </h2>
                {!loadingNearby && visibleRestaurants.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E1DA] text-[11px] font-extrabold text-stone-600 shadow-2xs">
                    {visibleRestaurants.length}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-stone-500 mt-1">
                {coords
                  ? `Showing kitchens near ${coords.label}`
                  : 'Enable GPS or open Map view to see live distances & delivery zones'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {coords ? (
                <button
                  type="button"
                  onClick={handleDisconnectGps}
                  title="Clear active GPS coordinates"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF1EC] hover:bg-red-50 border border-[#FFD8CB] text-[#D33401] hover:text-red-700 text-xs font-bold transition-colors cursor-pointer max-w-[200px]"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{coords.label}</span>
                  <X className="w-3 h-3 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detectingGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 border border-[#E7E1DA] text-stone-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  {detectingGps ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D33401]" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-[#D33401]" />
                  )}
                  <span>{detectingGps ? 'Locating...' : 'Use GPS'}</span>
                </button>
              )}

              {/* Segmented List / Map Switcher */}
              <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E7E1DA] shadow-2xs shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMapSearch(false)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                    !showMapSearch
                      ? 'bg-[#18181B] text-white shadow-xs'
                      : 'text-stone-600 hover:text-[#18181B]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMapSearch(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                    showMapSearch
                      ? 'bg-[#D33401] text-white shadow-xs'
                      : 'text-stone-600 hover:text-[#18181B]'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
              </div>
            </div>
          </div>

          {/* Unified Sleek Search + Smart Filter & Sort Toolbar */}
          <div className="bg-white rounded-2xl border border-[#E7E1DA] p-3 sm:p-4 shadow-[0_4px_20px_-8px_rgba(24,24,27,0.06)] flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              {/* Search Box */}
              <div className="relative flex-1 flex items-center min-w-0">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter nearby kitchens by name, dish, cuisine, or area..."
                  aria-label="Filter nearby kitchens"
                  className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#FAF7F2] border border-[#E5DFD5] text-base sm:text-sm font-medium text-[#18181B] placeholder:text-stone-400 focus:border-[#D33401] focus:bg-white transition-colors outline-none"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 p-1.5 rounded-full hover:bg-stone-200/70 text-stone-500 cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Sort + Refresh Controls */}
              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="landing-sort-select" className="sr-only">
                  Sort restaurants
                </label>
                <select
                  id="landing-sort-select"
                  value={effectiveSortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-11 px-3.5 rounded-xl bg-[#FAF7F2] border border-[#E5DFD5] text-xs font-extrabold text-[#18181B] outline-none focus:border-[#D33401] cursor-pointer flex-1 sm:flex-initial"
                >
                  <option value="recommended">Sort: Recommended</option>
                  {coords && <option value="nearest">Nearest First</option>}
                  <option value="rating">Top Rated</option>
                  <option value="fastest">Fastest Prep</option>
                </select>

                <button
                  type="button"
                  onClick={handleRefreshDiscovery}
                  disabled={loadingNearby}
                  aria-label="Refresh restaurants"
                  title="Refresh restaurants"
                  className="w-11 h-11 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E5DFD5] text-stone-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingNearby ? 'animate-spin text-[#D33401]' : ''}`} />
                </button>
              </div>
            </div>

            {/* Unified Horizontal Pills: Dietary + Service Mode + Server-Side Quick Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All Food' },
                  { id: 'veg', label: 'Pure Veg' },
                  { id: 'nonveg', label: 'Non-Veg' },
                ] as { id: DietaryFilter; label: string }[]
              ).map((f) => {
                const active = dietaryFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDietaryFilter(f.id)}
                    className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                      active
                        ? f.id === 'veg'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : f.id === 'nonveg'
                          ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                          : 'bg-[#18181B] text-white border-[#18181B] shadow-2xs'
                        : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                    }`}
                  >
                    {f.id === 'veg' && (
                      <span
                        className={`w-2.5 h-2.5 rounded-[3px] border flex items-center justify-center ${
                          active ? 'border-white' : 'border-emerald-600'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : 'bg-emerald-600'}`} />
                      </span>
                    )}
                    {f.id === 'nonveg' && (
                      <span
                        className={`w-2.5 h-2.5 rounded-[3px] border flex items-center justify-center ${
                          active ? 'border-white' : 'border-red-600'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : 'bg-red-600'}`} />
                      </span>
                    )}
                    <span>{f.label}</span>
                  </button>
                );
              })}

              <span className="h-4 w-px bg-stone-200 shrink-0 mx-0.5" />

              <button
                type="button"
                onClick={() => setServiceFilter(serviceFilter === 'delivery' ? 'all' : 'delivery')}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  serviceFilter === 'delivery'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                <span>Delivery</span>
              </button>

              <button
                type="button"
                onClick={() => setServiceFilter(serviceFilter === 'dinein' ? 'all' : 'dinein')}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  serviceFilter === 'dinein'
                    ? 'bg-[#D33401] text-white border-[#D33401] shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Dine-In</span>
              </button>

              <button
                type="button"
                onClick={() => setServiceFilter(serviceFilter === 'pickup' ? 'all' : 'pickup')}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  serviceFilter === 'pickup'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Takeaway</span>
              </button>

              <span className="h-4 w-px bg-stone-200 shrink-0 mx-0.5" />

              <button
                type="button"
                onClick={() => setOnlyTopRated((p) => !p)}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  onlyTopRated
                    ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>Rated 4.0+</span>
              </button>

              <button
                type="button"
                onClick={() => setOnlyFreeDelivery((p) => !p)}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  onlyFreeDelivery
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Free Delivery</span>
              </button>

              <button
                type="button"
                onClick={() => setOnlyFastPrep((p) => !p)}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  onlyFastPrep
                    ? 'bg-[#18181B] text-white border-[#18181B] shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-[#E5DFD5] hover:bg-stone-100'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Under 20m</span>
              </button>

              {hasAnyFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-8.5 px-3 rounded-full text-xs font-bold text-[#D33401] hover:bg-[#FFF1EC] shrink-0 cursor-pointer transition-colors"
                >
                  Reset
                </button>
              )}
            </div>

            {gpsStatusMsg && (
              <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
                {gpsStatusMsg}
              </p>
            )}
          </div>

          {/* Interactive User-to-Restaurant Map Panel */}
          {showMapSearch && (
            <ExploreMapSearch
              coords={coords}
              restaurants={visibleRestaurants}
              loadingRestaurants={loadingNearby}
              onSelectMapLocation={handleSelectMapLocation}
              onSelectRestaurant={handleOpenRestaurant}
              onClose={() => setShowMapSearch(false)}
            />
          )}

          {/* Responsive Restaurant Grid: 1 col (<640px), 2 col (Tablet sm/md), 3 col (Desktop lg/xl), 4 col (Wide 2xl) */}
          {loadingNearby ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 sm:gap-6">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-[22px] border border-[#E7E1DA] overflow-hidden shadow-2xs"
                >
                  <div className="aspect-[16/10] menza-shimmer" />
                  <div className="p-4 flex flex-col gap-3">
                    <div className="h-4.5 w-2/3 rounded-lg menza-shimmer" />
                    <div className="h-3.5 w-1/2 rounded-lg menza-shimmer" />
                    <div className="h-7 w-full rounded-xl menza-shimmer mt-1" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleRestaurants.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E7E1DA] p-9 text-center flex flex-col items-center gap-4 shadow-xs">
              <div className="w-15 h-15 rounded-2xl bg-[#FFF1EC] border border-[#FFD8CB] flex items-center justify-center text-[#D33401]">
                <Store className="w-7 h-7" />
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-[#18181B]">
                  {nearbyError
                    ? 'Unable to load restaurants right now'
                    : hasQuickFilters
                    ? 'No restaurants match those quick filters'
                    : 'No matching restaurants found nearby'}
                </p>
                <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-md mx-auto leading-relaxed">
                  {nearbyError
                    ? 'Check your connection and tap Retry, or scan a restaurant QR code directly at your table.'
                    : 'Clear filters to see more nearby kitchens, or open any outlet via Table QR code.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {nearbyError && (
                  <button
                    type="button"
                    onClick={handleRefreshDiscovery}
                    className="px-4.5 py-2.5 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
                {hasAnyFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4.5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-extrabold text-stone-800 cursor-pointer transition-colors"
                  >
                    Reset All Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="px-4.5 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scan Table QR</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 sm:gap-6">
              {visibleRestaurants.map((rest, idx) => (
                <RestaurantCard
                  key={rest.restaurantId || rest.encryptedRestaurantId || idx}
                  restaurant={rest}
                  index={idx}
                  onSelect={handleOpenRestaurant}
                />
              ))}
            </div>
          )}
        </section>

        {/* How Menza Works */}
        <HowMenzaWorksSection
          onOpenScanner={onOpenScanner}
          onExploreKitchens={scrollToExplore}
        />

        {/* Restaurant Partner Promotion */}
        <PartnerPromotionSection onExploreKitchens={scrollToExplore} />
      </main>

      {/* Professional Marketplace Footer */}
      <MarketplaceFooter
        onOpenScanner={onOpenScanner}
        onOpenLocationPicker={onOpenLocationPicker}
        locationLabel={coords?.label}
      />

      {/* Standalone Mobile Thumb-Zone Dock (only when rendered outside AppShell's MobileBottomDock) */}
      {!hideTopHeader && (
        <div
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-black/[0.07] px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 14px))' }}
        >
          <button
            type="button"
            onClick={selectedMode === 'dinein' ? onOpenScanner : scrollToExplore}
            style={{ backgroundColor: selectedMode === 'dinein' ? '#D33401' : '#18181B' }}
            className="w-full h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-md active:scale-[0.98] transition-all cursor-pointer"
          >
            {selectedMode === 'dinein' ? <Camera className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
            <span>{currentMode.ctaLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
