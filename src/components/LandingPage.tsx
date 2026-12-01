import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  QrCode,
  Utensils,
  AlertCircle,
  Camera,
  Bike,
  ShoppingBag,
  Clock,
  ShieldCheck,
  Tag,
  ChevronRight,
  ArrowRight,
  ClipboardPaste,
  Link2,
  MapPin,
  Search,
  Star,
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
import { NearbyRestaurantCard } from '../types';
import ExploreMapSearch from './ExploreMapSearch';

const GPS_DISCONNECTED_KEY = 'menza_gps_disconnected';

export interface LandingPageProps {
  onOpenScanner: () => void;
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

const CUISINE_COLLECTIONS = [
  { label: 'Biryani', query: 'biryani', image: '/images/cuisines/biryani.jpg' },
  { label: 'Pizza', query: 'pizza', image: '/images/cuisines/pizza.jpg' },
  { label: 'South Indian', query: 'dosa', image: '/images/cuisines/south-indian.jpg' },
  { label: 'North Indian', query: 'paneer', image: '/images/cuisines/north-indian.jpg' },
  { label: 'Burgers', query: 'burger', image: '/images/cuisines/burgers.jpg' },
  { label: 'Cafe & Brews', query: 'cafe', image: '/images/cuisines/cafe.jpg' },
  { label: 'Chinese', query: 'noodles', image: '/images/cuisines/chinese.jpg' },
  { label: 'Desserts', query: 'dessert', image: '/images/cuisines/desserts.jpg' },
] as const;

type OrderModeKey = 'dinein' | 'delivery' | 'takeaway';
type DietaryFilter = 'all' | 'veg' | 'nonveg';
type ServiceFilter = 'all' | 'delivery' | 'dinein';
type SortOption = 'recommended' | 'nearest' | 'rating' | 'fastest';

const TEMPORARY_RESTAURANT_PHOTOS = [
  '/images/restaurants/restaurant-indian-veg.jpg',
  '/images/restaurants/restaurant-tandoor-grill.jpg',
  '/images/restaurants/restaurant-cafe-bistro.jpg',
  '/images/restaurants/restaurant-dining-ambience.jpg',
  '/images/restaurants/restaurant-fine-dining.jpg',
  '/images/restaurants/restaurant-modern-kitchen.jpg',
] as const;

function cleanImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'null' ||
    trimmed.toLowerCase() === 'undefined' ||
    trimmed === api.IMAGE_NOT_AVAILABLE
  ) {
    return '';
  }
  return trimmed;
}

function getTemporaryRestaurantPhoto(rest: NearbyRestaurantCard, index: number): string {
  const nameAndCuisines = [
    rest.restaurantName || '',
    ...(Array.isArray(rest.cuisines) ? rest.cuisines : []),
  ]
    .join(' ')
    .toLowerCase();
  const dietary = String(rest.dietaryType || '').toLowerCase();

  if (/(cafe|caffee|coffee|bakery|pizza|bistro|pasta|dessert|tea|brew)/.test(nameAndCuisines)) {
    return index % 2 === 0
      ? '/images/restaurants/restaurant-cafe-bistro.jpg'
      : '/images/restaurants/restaurant-modern-kitchen.jpg';
  }
  if (dietary === 'veg' || dietary === 'pureveg' || dietary === 'pure veg') {
    return '/images/restaurants/restaurant-indian-veg.jpg';
  }
  if (
    dietary === 'nonveg' ||
    dietary === 'non-veg' ||
    dietary === 'non veg' ||
    /(biryani|tandoor|grill|kebab|mughlai|barbecue|bbq)/.test(nameAndCuisines)
  ) {
    return '/images/restaurants/restaurant-tandoor-grill.jpg';
  }

  const seed = Number(rest.restaurantId || 0) > 0 ? Number(rest.restaurantId) + index : index;
  return TEMPORARY_RESTAURANT_PHOTOS[Math.abs(seed) % TEMPORARY_RESTAURANT_PHOTOS.length];
}

const MODE_CONFIG: Record<
  OrderModeKey,
  {
    label: string;
    tabSub: string;
    leadText: string;
    serifAccent: string;
    hint: string;
    accentHex: string;
    ctaLabel: string;
  }
> = {
  dinein: {
    label: 'Dine-In',
    tabSub: 'Table QR',
    leadText: 'Order from your table,',
    serifAccent: 'at menu prices.',
    hint: 'Scan your table QR to browse the live kitchen menu, customize every dish, summon staff & settle right from your seat.',
    accentHex: '#D33401',
    ctaLabel: 'Scan Table QR Code',
  },
  delivery: {
    label: 'Delivery',
    tabSub: 'Direct',
    leadText: 'Fresh from local kitchens,',
    serifAccent: 'zero markups.',
    hint: 'Order directly from neighborhood restaurants with transparent store-set delivery fees and real-time prep tracking.',
    accentHex: '#2563EB',
    ctaLabel: 'Explore Delivery Kitchens',
  },
  takeaway: {
    label: 'Takeaway',
    tabSub: 'Pickup',
    leadText: 'Order ahead online,',
    serifAccent: 'pick up hot.',
    hint: 'Skip the billing counter line — customize your order now and collect straight from the pickup counter when ready.',
    accentHex: '#059669',
    ctaLabel: 'Browse Pickup Outlets',
  },
};

function DietaryIndicator({ dietaryType }: { dietaryType?: string | null }) {
  const lower = String(dietaryType || '').toLowerCase();
  const isPureVeg = lower === 'veg' || lower === 'pureveg' || lower === 'pure veg';
  const isNonVeg = lower === 'nonveg' || lower === 'non-veg' || lower === 'non veg';

  if (isPureVeg) {
    return (
      <span
        title="Pure Veg Kitchen"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50/90 border border-emerald-200/80 text-[10px] font-extrabold text-emerald-700 shrink-0"
      >
        <span className="w-2.5 h-2.5 rounded-[3px] border-[1.5px] border-emerald-600 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        </span>
        Pure Veg
      </span>
    );
  }

  if (isNonVeg) {
    return (
      <span
        title="Non-Veg Kitchen"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50/90 border border-red-200/80 text-[10px] font-extrabold text-red-700 shrink-0"
      >
        <span className="w-2.5 h-2.5 rounded-[3px] border-[1.5px] border-red-600 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
        </span>
        Non-Veg
      </span>
    );
  }

  return (
    <span
      title="Serves Veg & Non-Veg"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-stone-100 border border-stone-200/80 text-[10px] font-bold text-stone-600 shrink-0"
    >
      <span className="w-2 h-2 rounded-full bg-emerald-600" />
      <span className="w-2 h-2 rounded-full bg-red-500" />
    </span>
  );
}

export default function LandingPage({
  onOpenScanner,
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
  const [showLinkBox, setShowLinkBox] = useState(false);

  // Discovery, GPS & Filter state
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string } | null>(() => {
    if (externalCoords) return externalCoords;
    if (typeof localStorage !== 'undefined' && localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true') {
      return null;
    }
    const cached = api.getLastCustomerLocation();
    return cached ? { lat: cached.lat, lng: cached.lng, label: cached.label || cached.city || 'Saved GPS' } : null;
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [showMapSearch, setShowMapSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>(
    initialMode === 'delivery' ? 'delivery' : initialMode === 'dinein' ? 'dinein' : 'all'
  );
  // Client-side smart quality filters + sorting
  const [onlyTopRated, setOnlyTopRated] = useState(false);
  const [onlyFreeDelivery, setOnlyFreeDelivery] = useState(false);
  const [onlyFastPrep, setOnlyFastPrep] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

  const [nearbyList, setNearbyList] = useState<NearbyRestaurantCard[]>([]);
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

  const handleSelectOrderMode = (nextMode: OrderModeKey) => {
    setSelectedMode(nextMode);
    if (nextMode === 'delivery') setServiceFilter('delivery');
    else if (nextMode === 'dinein') setServiceFilter('dinein');
    else setServiceFilter('all');
    if (onModeChange) onModeChange(nextMode);
  };

  const handleModeCtaClick = () => {
    if (selectedMode === 'dinein') {
      onOpenScanner();
      return;
    }
    const el = document.getElementById('explore-restaurants-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentMode = MODE_CONFIG[selectedMode];
  const activeOrderId = activeOrder?.orderId || activeOrder?.id;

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
              if (typeof localStorage !== 'undefined' && localStorage.getItem(GPS_DISCONNECTED_KEY) === 'true') {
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

  const handleSelectMapLocation = useCallback((loc: { lat: number; lng: number; label: string; city?: string }) => {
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
  }, []);

  const handleRefreshDiscovery = useCallback(() => {
    setRecentRestaurants(api.getRecentRestaurants());
    setRefreshTick((prev) => prev + 1);
  }, []);

  // Fetch nearby restaurants whenever API filters or location change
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
        page: 1,
        pageSize: 20,
      })
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        setNearbyList(list);
      })
      .catch(() => {
        if (active) {
          setNearbyList([]);
          setNearbyError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingNearby(false);
      });
    return () => {
      active = false;
    };
  }, [coords?.lat, coords?.lng, dietaryFilter, serviceFilter, debouncedQuery, refreshTick]);

  // Apply refined client-side quick filters & sort order
  const visibleRestaurants = useMemo(() => {
    let list = nearbyList.filter((rest) => {
      if (onlyTopRated && Number(rest.ratingAvg || 0) < 4) return false;
      if (
        onlyFreeDelivery &&
        !(
          rest.isDeliveryEnabled &&
          Number(rest.deliveryFee || 0) === 0 &&
          rest.isWithinDeliveryRadius !== false
        )
      ) {
        return false;
      }
      if (onlyFastPrep && Number(rest.avgPrepTimeMinutes || 99) > 20) return false;
      return true;
    });

    if (sortBy === 'nearest') {
      list = [...list].sort((a, b) => {
        const da = typeof a.distanceKm === 'number' ? a.distanceKm : Number.POSITIVE_INFINITY;
        const db = typeof b.distanceKm === 'number' ? b.distanceKm : Number.POSITIVE_INFINITY;
        return da - db;
      });
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
    } else if (sortBy === 'fastest') {
      list = [...list].sort(
        (a, b) => Number(a.avgPrepTimeMinutes || 25) - Number(b.avgPrepTimeMinutes || 25)
      );
    }

    return list;
  }, [nearbyList, onlyTopRated, onlyFreeDelivery, onlyFastPrep, sortBy]);

  const hasQuickFilters = onlyTopRated || onlyFreeDelivery || onlyFastPrep;
  const hasAnyFilters =
    dietaryFilter !== 'all' || serviceFilter !== 'all' || Boolean(searchQuery) || hasQuickFilters;

  const resetAllFilters = () => {
    setDietaryFilter('all');
    setServiceFilter('all');
    setSearchQuery('');
    setOnlyTopRated(false);
    setOnlyFreeDelivery(false);
    setOnlyFastPrep(false);
    setSortBy('recommended');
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
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          setLinkInput(text.trim());
          setLinkError('');
        } else {
          setLinkError('Clipboard is empty. Copy a Menza link first or scan a QR.');
        }
      } else {
        setLinkError('Clipboard access unavailable. Please paste directly into the box.');
      }
    } catch {
      setLinkError('Please allow clipboard access or paste directly into the box.');
    }
  };

  const handlePartnerContact = () => {
    const text = encodeURIComponent(
      'Hi Menza Team, I am a restaurant owner interested in partnering for 0% commission QR ordering & direct delivery.'
    );
    window.open(`https://wa.me/918109538213?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  return (
    <div
      className={`min-h-screen bg-[#FAF7F2] text-[#18181B] flex flex-col justify-between ${
        hideTopHeader ? 'pt-0' : 'pt-16'
      } pb-24 md:pb-10`}
    >
      {/* Standalone Top Header (hidden when global MarketplaceNavbar wraps LandingPage) */}
      {!hideTopHeader && (
        <header className="fixed top-0 left-0 right-0 z-40 bg-[#FAF7F2]/90 backdrop-blur-xl border-b border-black/[0.06]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D93802] to-[#B02900] flex items-center justify-center shadow-sm shrink-0">
                <Utensils className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <span className="text-lg sm:text-xl font-black tracking-tight text-[#18181B] block leading-none truncate">
                  Menza<span className="text-[#D33401]">Order</span>
                </span>
                <span className="hidden sm:block text-[10px] font-bold text-stone-500 tracking-widest uppercase mt-1">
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

              {activeOrderId && (
                <button
                  onClick={() => onTrackOrder && onTrackOrder(activeOrderId)}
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

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-6 flex flex-col gap-8 sm:gap-11">
        {/* Invalid Restaurant Banner */}
        {isInvalidRestaurant && (
          <div className="p-4 rounded-2xl bg-red-50/95 border border-red-200/80 flex items-start gap-3 shadow-2xs">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900 leading-relaxed">
              <span className="font-extrabold text-sm block mb-0.5">Menu link expired or invalid</span>
              Pick a restaurant below, scan a fresh table QR code, or paste an updated link.
            </div>
          </div>
        )}

        {/* Active Order Live Banner */}
        {activeOrderId && (
          <button
            onClick={() => onTrackOrder && onTrackOrder(activeOrderId)}
            className="group w-full text-left flex items-center justify-between gap-4 bg-[#1C1917] hover:bg-[#292524] text-white rounded-2xl px-4 py-3.5 sm:px-5 transition-all cursor-pointer shadow-[0_8px_24px_-8px_rgba(24,24,27,0.3)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate">
                  Order #{activeOrderId} · {activeOrder?.orderStatus || 'Active'}
                </p>
                <p className="text-xs text-stone-300 truncate mt-0.5">
                  View live kitchen status &amp; digital receipt
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 bg-emerald-500 group-hover:bg-emerald-400 text-stone-950 px-3.5 py-2 rounded-xl text-xs font-black shrink-0 transition-colors">
              <span>Track Live</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* Flagship Editorial Split Hero (Coral Brand Signature + Bento Food Showcase) */}
        <section
          aria-label="Menza direct ordering modes"
          className="relative overflow-hidden rounded-[26px] sm:rounded-[32px] bg-gradient-to-br from-[#DA3902] via-[#C22D00] to-[#8C1D00] text-white shadow-[0_22px_50px_-15px_rgba(211,52,1,0.36)] border border-white/15"
        >
          {/* Ambient radial light overlays */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[radial-gradient(circle,rgba(255,214,153,0.28),transparent_68%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 w-80 h-80 rounded-full bg-[radial-gradient(circle,rgba(0,0,0,0.22),transparent_70%)]"
          />

          <div className="relative z-10 p-5 sm:p-8 lg:p-9 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-center">
            {/* Left Copy, Segmented Mode Switcher & Direct CTAs */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              {/* Segmented Mode Rail */}
              <div
                className="inline-grid grid-cols-3 bg-black/22 backdrop-blur-md p-1 rounded-2xl border border-white/15 w-full sm:w-fit"
                role="tablist"
                aria-label="Order mode"
              >
                {(['dinein', 'delivery', 'takeaway'] as OrderModeKey[]).map((key) => {
                  const cfg = MODE_CONFIG[key];
                  const active = selectedMode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectOrderMode(key)}
                      className={`px-3 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-2 text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#18181B] font-extrabold shadow-[0_4px_14px_rgba(0,0,0,0.18)]'
                          : 'text-white/85 hover:text-white hover:bg-white/10 font-semibold'
                      }`}
                    >
                      {key === 'dinein' && (
                        <QrCode className="w-3.5 h-3.5 shrink-0" style={{ color: active ? '#D33401' : 'currentColor' }} />
                      )}
                      {key === 'delivery' && (
                        <Bike className="w-3.5 h-3.5 shrink-0" style={{ color: active ? '#2563EB' : 'currentColor' }} />
                      )}
                      {key === 'takeaway' && (
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" style={{ color: active ? '#059669' : 'currentColor' }} />
                      )}
                      <span>{cfg.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Headline & Subcopy */}
              <div className="space-y-3">
                <h1 className="text-[28px] sm:text-[38px] lg:text-[42px] font-black tracking-[-0.03em] leading-[1.08] text-white">
                  {currentMode.leadText}{' '}
                  <span className="font-serif italic font-semibold text-amber-200 block sm:inline">
                    {currentMode.serifAccent}
                  </span>
                </h1>
                <p className="text-sm sm:text-[15px] text-white/88 leading-relaxed max-w-xl font-medium">
                  {currentMode.hint}
                </p>
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleModeCtaClick}
                  className="h-12 px-6 rounded-2xl bg-white text-[#18181B] hover:bg-amber-50 active:scale-[0.98] font-extrabold text-sm inline-flex items-center gap-2.5 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.28)] transition-all cursor-pointer"
                >
                  {selectedMode === 'dinein' ? (
                    <Camera className="w-4 h-4 text-[#D33401]" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-[#D33401]" />
                  )}
                  <span>{currentMode.ctaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLinkBox((p) => !p)}
                  className={`h-12 px-4 rounded-2xl border font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-all cursor-pointer ${
                    showLinkBox
                      ? 'bg-black/35 border-white/40 text-white'
                      : 'bg-white/12 hover:bg-white/20 border-white/25 text-white'
                  }`}
                >
                  <Link2 className="w-4 h-4" />
                  <span>{showLinkBox ? 'Close Link Entry' : 'Have a Link / Store ID?'}</span>
                </button>
              </div>

              {/* Expandable Link / Store Code Form */}
              {showLinkBox && (
                <form
                  onSubmit={(e) => handleSubmitLink(e)}
                  className="p-2 rounded-2xl bg-black/22 backdrop-blur-md border border-white/20 flex flex-col gap-2 max-w-xl animate-float-in"
                >
                  <div className="flex items-center gap-2">
                    <input
                      id="menza-link-input"
                      type="text"
                      value={linkInput}
                      onChange={(e) => {
                        setLinkInput(e.target.value);
                        if (linkError) setLinkError('');
                      }}
                      placeholder="Paste restaurant menu link or store ID (e.g. mzs_...)"
                      className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-white text-base sm:text-sm font-medium text-[#18181B] placeholder:text-stone-400 outline-none"
                    />
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="h-10 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Paste</span>
                    </button>
                    <button
                      type="submit"
                      disabled={submittingLink}
                      aria-label="Open menu link"
                      className="h-10 px-4 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <span>{submittingLink ? 'Opening...' : 'Open'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {linkError && <p className="text-xs font-semibold text-amber-200 px-1">{linkError}</p>}
                </form>
              )}

              {/* Subtle Hairline Value Trust Strip */}
              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] font-semibold text-white/90">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  0% Aggregator Markup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  Live Kitchen Sync
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  Direct Verified Pay &amp; 5% Delivery GST
                </span>
              </div>
            </div>

            {/* Right Asymmetric Culinary Photo Bento Showcase (Desktop & Tablet) */}
            <div className="hidden md:grid lg:col-span-5 grid-cols-12 grid-rows-2 gap-3 h-[300px] lg:h-[325px]">
              {/* Primary Feature Card */}
              <div className="col-span-7 row-span-2 relative rounded-2xl overflow-hidden ring-1 ring-white/25 shadow-xl group">
                <img
                  src="/images/restaurants/restaurant-tandoor-grill.jpg"
                  alt="Signature Indian dining & biryani table spread"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-white">
                  <QrCode className="w-3 h-3 text-amber-300" />
                  <span>Instant Table Menu</span>
                </div>
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="text-[11px] font-semibold text-amber-200 uppercase tracking-wider">
                    True Menu Pricing
                  </p>
                  <p className="text-sm font-extrabold text-white leading-snug mt-0.5">
                    Same price as dining at the restaurant
                  </p>
                </div>
              </div>

              {/* Top Right Secondary Card */}
              <div className="col-span-5 row-span-1 relative rounded-2xl overflow-hidden ring-1 ring-white/25 shadow-lg group">
                <img
                  src="/images/restaurants/restaurant-indian-veg.jpg"
                  alt="Traditional Indian thali and masala dosa"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <span className="absolute bottom-2.5 left-2.5 right-2.5 text-[11px] font-bold text-white leading-tight">
                  Kitchen-Direct Order Updates
                </span>
              </div>

              {/* Bottom Right Secondary Card */}
              <div className="col-span-5 row-span-1 relative rounded-2xl overflow-hidden ring-1 ring-white/25 shadow-lg group">
                <img
                  src="/images/restaurants/restaurant-cafe-bistro.jpg"
                  alt="Artisan neighborhood cafe & takeaway"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <span className="absolute bottom-2.5 left-2.5 right-2.5 text-[11px] font-bold text-white leading-tight">
                  Dine-In · Pickup · Delivery
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Recently Visited ("Order Again") Strip */}
        {recentRestaurants.length > 0 && (
          <section className="flex flex-col gap-3.5">
            <div className="flex items-end justify-between px-0.5">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#18181B] tracking-tight">
                  Order Again
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Jump right back into kitchens you visited recently
                </p>
              </div>
            </div>
            <div className="flex items-stretch gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
              {recentRestaurants.map((rec: any, recIdx: number) => {
                const recKey = `rec-${rec.encryptedRestaurantId || rec.restaurantId || recIdx}`;
                const rawRecLogo = cleanImageUrl(rec.logoUrl);
                const useFallbackRecLogo = !rawRecLogo || Boolean(failedImages[recKey]);
                const recLogoSrc = useFallbackRecLogo
                  ? '/images/restaurants/default-restaurant-logo.svg'
                  : rawRecLogo;
                return (
                  <button
                    key={rec.encryptedRestaurantId || rec.restaurantId || recIdx}
                    type="button"
                    onClick={() => handleOpenRestaurant(rec.encryptedRestaurantId)}
                    className="group min-w-[235px] max-w-[265px] bg-white hover:border-[#D33401]/50 hover:shadow-[0_10px_26px_-10px_rgba(211,52,1,0.22)] border border-black/[0.06] rounded-2xl p-3 flex items-center gap-3 text-left shrink-0 transition-all duration-200 cursor-pointer shadow-[0_2px_8px_-3px_rgba(24,24,27,0.05)]"
                  >
                    <div className="w-12 h-12 rounded-xl bg-[#FFF4EF] border border-[#FFD8CB]/70 overflow-hidden flex items-center justify-center shrink-0">
                      <img
                        src={recLogoSrc}
                        alt={rec.restaurantName || 'Restaurant logo'}
                        onError={() => {
                          if (!useFallbackRecLogo) {
                            markImageFailed(recKey);
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-extrabold text-[#18181B] group-hover:text-[#D33401] transition-colors truncate">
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

        {/* Photorealistic Studio Dish Medallions ("What's on your mind?") */}
        <section className="flex flex-col gap-4">
          <div className="flex items-end justify-between px-0.5">
            <div>
              <h2 className="text-lg sm:text-[21px] font-black text-[#18181B] tracking-[-0.02em]">
                What&apos;s on your mind?
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Tap a cuisine to filter kitchens serving your craving
              </p>
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-extrabold text-[#D33401] hover:underline cursor-pointer shrink-0"
              >
                Show All
              </button>
            )}
          </div>

          <div className="grid grid-flow-col auto-cols-[84px] sm:auto-cols-[100px] lg:grid-cols-8 lg:grid-flow-row gap-3.5 sm:gap-4 overflow-x-auto pb-2 no-scrollbar">
            {CUISINE_COLLECTIONS.map((item) => {
              const active = searchQuery.trim().toLowerCase() === item.query;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setSearchQuery(active ? '' : item.query);
                    const el = document.getElementById('explore-restaurants-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer focus:outline-none"
                >
                  <div
                    className={`w-[76px] h-[76px] sm:w-[92px] sm:h-[92px] rounded-full overflow-hidden transition-all duration-300 bg-[#FAF7F2] ${
                      active
                        ? 'ring-[2.5px] ring-[#D33401] ring-offset-[3px] ring-offset-[#FAF7F2] shadow-[0_12px_24px_-8px_rgba(211,52,1,0.38)] scale-[1.03]'
                        : 'ring-1 ring-black/[0.06] group-hover:ring-[#D33401]/45 group-hover:-translate-y-1 shadow-[0_4px_14px_-6px_rgba(24,24,27,0.12)]'
                    }`}
                  >
                    <img
                      src={item.image}
                      alt={item.label}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <span
                    className={`text-xs sm:text-[13px] font-bold text-center tracking-tight leading-tight transition-colors ${
                      active ? 'text-[#D33401] font-extrabold' : 'text-[#27272A] group-hover:text-[#D33401]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Explore / Nearby Restaurants Section */}
        <section id="explore-restaurants-section" className="flex flex-col gap-5 scroll-mt-24">
          {/* Header Row with Location Status & Segmented List/Map View Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-[-0.025em]">
                  {coords ? 'Restaurants Near You' : 'Explore Kitchens & Tables'}
                </h2>
                {!loadingNearby && visibleRestaurants.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-black/[0.08] text-[11px] font-extrabold text-stone-600 shadow-2xs">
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

            {/* Segmented List / Map Switcher */}
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-black/[0.08] shadow-2xs shrink-0">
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

          {/* Unified Sleek Search + Smart Filter & Sort Toolbar */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-black/[0.07] p-3 sm:p-3.5 shadow-[0_2px_16px_-6px_rgba(24,24,27,0.06)] flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              {/* Search Box */}
              <div className="relative flex-1 flex items-center min-w-0">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search restaurant name, dish, or locality..."
                  className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#FAF7F2]/80 border border-black/[0.07] text-base sm:text-sm font-medium text-[#18181B] placeholder:text-stone-400 focus:border-[#D33401] focus:bg-white transition-colors outline-none"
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
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-11 px-3.5 rounded-xl bg-[#FAF7F2]/80 border border-black/[0.07] text-xs font-extrabold text-[#18181B] outline-none focus:border-[#D33401] cursor-pointer"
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
                  className="w-11 h-11 rounded-xl bg-[#FAF7F2]/80 hover:bg-stone-100 border border-black/[0.07] text-stone-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingNearby ? 'animate-spin text-[#D33401]' : ''}`} />
                </button>
              </div>
            </div>

            {/* Unified Horizontal Pills: Dietary + Service Mode + Smart Quality Filters */}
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
                        : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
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
                    : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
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
                    : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Dine-In</span>
              </button>

              <span className="h-4 w-px bg-stone-200 shrink-0 mx-0.5" />

              <button
                type="button"
                onClick={() => setOnlyTopRated((p) => !p)}
                className={`h-8.5 px-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                  onlyTopRated
                    ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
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
                    : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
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
                    : 'bg-[#FAF7F2] text-stone-700 border-black/[0.07] hover:bg-stone-100'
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

          {/* Restaurant Feed */}
          {loadingNearby ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-[22px] border border-black/[0.06] overflow-hidden shadow-2xs"
                >
                  <div className="aspect-[16/10] menza-shimmer" />
                  <div className="p-4.5 flex flex-col gap-3">
                    <div className="h-4.5 w-2/3 rounded-lg menza-shimmer" />
                    <div className="h-3.5 w-1/2 rounded-lg menza-shimmer" />
                    <div className="h-7 w-full rounded-xl menza-shimmer mt-1" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleRestaurants.length === 0 ? (
            <div className="bg-white rounded-3xl border border-black/[0.07] p-9 text-center flex flex-col items-center gap-4 shadow-xs">
              <div className="w-15 h-15 rounded-2xl bg-[#FFF1EC] border border-[#FFD8CB] flex items-center justify-center text-[#D33401]">
                <Store className="w-7 h-7" />
              </div>
              <div>
                <p className="text-base sm:text-lg font-black text-[#18181B]">
                  {nearbyError
                    ? 'Unable to load restaurants right now'
                    : hasQuickFilters && nearbyList.length > 0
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleRestaurants.map((rest, idx) => {
                const rawImgSrc =
                  cleanImageUrl(rest.bannerImageUrl) || cleanImageUrl(rest.logoUrl);
                const imgKey = `${rest.restaurantId || rest.encryptedRestaurantId || idx}:${rawImgSrc || 'none'}`;
                const useFallbackPhoto = !rawImgSrc || Boolean(failedImages[imgKey]);
                const fallbackPhoto = getTemporaryRestaurantPhoto(rest, idx);
                const imgSrc = useFallbackPhoto ? fallbackPhoto : rawImgSrc;

                const isOpen = rest.isOpen !== false;
                const hasDist = typeof rest.distanceKm === 'number' && !isNaN(rest.distanceKm);
                const cuisinesText =
                  Array.isArray(rest.cuisines) && rest.cuisines.length > 0
                    ? rest.cuisines.slice(0, 3).join(' · ')
                    : rest.city || 'Multi-Cuisine Kitchen';
                const prepMins = rest.avgPrepTimeMinutes || 20;

                const deliveryHeadline = !rest.isDeliveryEnabled
                  ? null
                  : hasDist && rest.isWithinDeliveryRadius === false
                  ? `Beyond ${rest.deliveryRadiusKm || 5} km delivery zone`
                  : Number(rest.deliveryFee || 0) > 0
                  ? rest.freeDeliveryAbove
                    ? `Delivery ₹${rest.deliveryFee} · Free above ₹${rest.freeDeliveryAbove}`
                    : `Store delivery ₹${rest.deliveryFee}`
                  : 'Free Delivery';

                return (
                  <button
                    key={rest.restaurantId || rest.encryptedRestaurantId || idx}
                    type="button"
                    onClick={() => handleOpenRestaurant(rest.encryptedRestaurantId)}
                    className="group text-left bg-white rounded-[22px] border border-black/[0.06] overflow-hidden shadow-[0_2px_10px_-3px_rgba(24,24,27,0.05)] hover:shadow-[0_20px_40px_-14px_rgba(24,24,27,0.16)] hover:border-[#D33401]/35 hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col h-full"
                  >
                    {/* Editorial Visual Header */}
                    <div className="relative aspect-[16/10] w-full bg-[#F3EFE8] overflow-hidden shrink-0">
                      <img
                        src={imgSrc}
                        alt={rest.restaurantName}
                        loading="lazy"
                        onError={() => {
                          if (!useFallbackPhoto) {
                            markImageFailed(imgKey);
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      />

                      {/* Warm Bottom Contrast Scrim */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/10 pointer-events-none" />

                      {/* Top Row: Clean Status + Rating */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wide uppercase backdrop-blur-md ${
                            isOpen
                              ? 'bg-black/45 text-white border border-white/15'
                              : 'bg-zinc-900/90 text-zinc-200 border border-white/10'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isOpen ? 'bg-emerald-400' : 'bg-stone-400'
                            }`}
                          />
                          {isOpen ? 'Open' : rest.operatingStatus || 'Closed'}
                        </span>

                        {Number(rest.ratingAvg || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-700 text-white text-[11px] font-black shadow-sm">
                            <span>{Number(rest.ratingAvg).toFixed(1)}</span>
                            <Star className="w-2.5 h-2.5 fill-white text-white" />
                          </span>
                        )}
                      </div>

                      {/* Bottom Scrim Overlay: Store Value Callout + ETA & Distance */}
                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          {deliveryHeadline ? (
                            <span className="text-[12.5px] font-black text-white tracking-tight drop-shadow-xs block truncate">
                              {deliveryHeadline}
                            </span>
                          ) : (
                            <span className="text-[12.5px] font-black text-white tracking-tight drop-shadow-xs block truncate">
                              {rest.isDineInEnabled !== false ? 'Dine-In QR Ready' : 'Counter Pickup'}
                            </span>
                          )}
                        </div>

                        <span className="px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-sm text-white/95 text-[10.5px] font-bold shrink-0">
                          ~{prepMins}m{hasDist ? ` · ${Number(rest.distanceKm).toFixed(1)} km` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Crisp Restaurant Body */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[16px] font-black text-[#18181B] tracking-[-0.015em] leading-snug line-clamp-1 group-hover:text-[#D33401] transition-colors">
                            {rest.restaurantName}
                          </h3>
                          <DietaryIndicator dietaryType={rest.dietaryType} />
                        </div>

                        <p className="text-[13px] font-medium text-stone-600 line-clamp-1">
                          {cuisinesText}
                        </p>

                        {(rest.address || rest.city) && (
                          <p className="text-[11.5px] text-stone-400 line-clamp-1 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-stone-300 shrink-0" />
                            <span className="truncate">{rest.address || rest.city}</span>
                          </p>
                        )}
                      </div>

                      {/* Clean Minimal Capability Footer */}
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F3EFE8]">
                        <div className="flex items-center gap-2 text-[11px] font-bold text-stone-600 min-w-0 truncate">
                          {rest.isDineInEnabled !== false && (
                            <span className="inline-flex items-center gap-1 text-[#D33401]">
                              <Utensils className="w-3 h-3" />
                              Dine-In
                            </span>
                          )}
                          {rest.isDeliveryEnabled && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                hasDist && rest.isWithinDeliveryRadius === false
                                  ? 'text-stone-400'
                                  : 'text-blue-700'
                              }`}
                            >
                              <Bike className="w-3 h-3" />
                              Delivery
                            </span>
                          )}
                          {rest.isSelfPickupEnabled && (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <ShoppingBag className="w-3 h-3" />
                              Pickup
                            </span>
                          )}
                        </div>

                        <span className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#18181B] group-hover:text-[#D33401] shrink-0 transition-colors">
                          <span>View Menu</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Dark Espresso Hospitality Partner Callout */}
        <section className="rounded-[26px] bg-[#1C1917] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-[0_18px_40px_-15px_rgba(24,24,27,0.35)]">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#D33401]/20 border border-[#D33401]/40 flex items-center justify-center text-[#FF7A50] shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="inline-block text-[10.5px] font-extrabold uppercase tracking-widest text-[#FF8A65]">
                For Restaurants &amp; Cafes
              </span>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                Launch 0%-commission QR dining &amp; direct delivery
              </h3>
              <p className="text-xs text-stone-400 leading-relaxed max-w-xl">
                Keep 100% of your margins with live kitchen sync, Razorpay &amp; Cashfree instant payouts, and single store-controlled delivery zones.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePartnerContact}
            className="h-11 px-5 rounded-xl bg-[#D33401] hover:bg-[#E24410] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer shadow-sm"
          >
            <span>Partner With Menza</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>

        <footer className="pt-2 pb-4 border-t border-black/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-stone-400">
          <span>© 2026 MenzaOrder · Direct Restaurant Ordering &amp; Live Kitchen Tech</span>
          <span>Real Menu Prices · Zero Aggregator Commissions</span>
        </footer>
      </main>

      {/* Standalone Mobile Thumb-Zone Dock (hidden when global MobileBottomDock wraps LandingPage) */}
      {!hideTopHeader && (
        <div
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-black/[0.07] px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 14px))' }}
        >
          <button
            type="button"
            onClick={handleModeCtaClick}
            style={{ backgroundColor: currentMode.accentHex }}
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
