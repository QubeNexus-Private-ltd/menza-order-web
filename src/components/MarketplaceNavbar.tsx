import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  ClipboardList,
  Home,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';
import { isTerminalOrderStatus, getEffectiveOrderStatus } from '@shared/orderStatus';
import { getStoreStatusLabel, isStoreAcceptingOrders } from '@shared/storeStatusUtils';
import { cleanImageUrl } from './RestaurantCard';

export default function MarketplaceNavbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    customerLocation,
    savedCustomer,
    catalog,
    activeTable,
    activeTableId,
    storeOperatingStatus,
    storeStatusRefreshing,
    refreshStoreOperatingStatus,
    localOrders,
    activeOrder,
    cartItems,
    menuSearchQuery,
    setMenuSearchQuery,
    setScannerOpen,
    setLocationModalOpen,
    setWaiterOpen,
  } = useMarketplace();

  const [logoError, setLogoError] = useState(false);
  const [searchBarOpen, setSearchBarOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [searchInput, setSearchInput] = useState(() => {
    const q = new URLSearchParams(location.search).get('q');
    return q || '';
  });

  useEffect(() => {
    setLogoError(false);
  }, [catalog?.restaurantId, catalog?.logoUrl]);

  // Support Ctrl/Cmd+K shortcut to open & focus header search cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchBarOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (searchBarOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchBarOpen]);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (location.pathname === '/search' && q !== null) {
      setSearchInput(q);
    }
  }, [location.pathname, location.search]);

  const activeOrdersCount = (() => {
    const seen = new Set<number>();
    [...(activeOrder ? [activeOrder] : []), ...localOrders].forEach((o: any) => {
      const id = Number(o?.id || o?.orderId || 0);
      if (id && !isTerminalOrderStatus(getEffectiveOrderStatus(o))) {
        seen.add(id);
      }
    });
    return seen.size;
  })();

  const pLower = location.pathname.toLowerCase();
  const isHomeRoute = pLower === '/';
  const activeRestaurantName =
    catalog?.restaurantName ||
    cartItems?.[0]?.restaurantName ||
    activeOrder?.restaurantName ||
    localOrders?.[0]?.restaurantName ||
    '';
  const activeStoreSlug =
    catalog?.storeSlug ||
    (cartItems?.[0] as any)?.storeSlug ||
    (activeOrder as any)?.storeSlug ||
    '';
  const activeEncRestId =
    catalog?.encryptedRestaurantId ||
    cartItems?.[0]?.encryptedRestaurantId ||
    (activeOrder as any)?.encryptedRestaurantId ||
    String(catalog?.restaurantId || cartItems?.[0]?.restaurantId || '');

  const isStoreRoute =
    pLower.startsWith('/store') ||
    pLower.startsWith('/dinein') ||
    (Boolean(activeStoreSlug) && pLower.startsWith(`/${String(activeStoreSlug).toLowerCase()}`)) ||
    (isHomeRoute &&
      Boolean(new URLSearchParams(location.search).get('r') || new URLSearchParams(location.search).get('encRestId'))) ||
    pLower === '/delivery' ||
    pLower.startsWith('/addresses') ||
    pLower === '/checkout' ||
    pLower === '/cart' ||
    pLower.startsWith('/orders') ||
    pLower.startsWith('/order/') ||
    pLower.startsWith('/track') ||
    pLower.startsWith('/bill') ||
    pLower === '/profile';

  const isStoreContext = Boolean(activeRestaurantName) && (isStoreRoute || !ENV.ENABLE_MARKETPLACE_LANDING);

  const storeHomePath = activeStoreSlug
    ? `/${encodeURIComponent(activeStoreSlug)}`
    : activeEncRestId
    ? `/store/${encodeURIComponent(activeEncRestId)}`
    : '/';

  const isStoreOpen = isStoreAcceptingOrders(storeOperatingStatus);
  const storeStatusLabel = getStoreStatusLabel(storeOperatingStatus, true);
  const tableDisplay =
    activeTable?.tableNumber || activeTable?.tableName || activeTableId || null;

  const storeLogoSrc = !logoError ? cleanImageUrl(catalog?.logoUrl) : '';

  const isOnMenuView =
    pLower.startsWith('/store') ||
    pLower.startsWith('/dinein') ||
    (Boolean(activeStoreSlug) && pLower === `/${String(activeStoreSlug).toLowerCase()}`);
  const isOnOrders = pLower.startsWith('/orders') || pLower.startsWith('/track') || pLower.startsWith('/bill');
  const isOnProfile = pLower.startsWith('/profile') || pLower.startsWith('/signin') || pLower.startsWith('/addresses');

  const showDeliverToStrip =
    !tableDisplay &&
    ((ENV.ENABLE_MARKETPLACE_LANDING && (isStoreContext || !isHomeRoute)) ||
      (!ENV.ENABLE_MARKETPLACE_LANDING && isStoreContext && Boolean(catalog?.isDeliveryEnabled)));

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ENV.ENABLE_MARKETPLACE_LANDING && !isStoreContext) {
      const q = searchInput.trim();
      navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
      return;
    }
    if (isStoreContext && !isOnMenuView) {
      navigate(storeHomePath);
    }
  };

  return (
    <header
      className="sticky top-0 z-40 bg-white/98 backdrop-blur-md border-b border-[#EAE4DC] shadow-2xs"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {/* Primary Navigation Row */}
      <div className="max-w-7xl min-[1600px]:max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
        {/* Left: Active Restaurant Identity OR Brand */}
        <Link
          to={isStoreContext && !ENV.ENABLE_MARKETPLACE_LANDING ? storeHomePath : '/'}
          className="flex items-center gap-2.5 min-w-0 shrink group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D04] rounded-xl p-1 no-underline"
          aria-label={isStoreContext && activeRestaurantName ? activeRestaurantName : 'MenzaOrder Home'}
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#E85D04] border border-[#EAE5DC] overflow-hidden flex items-center justify-center text-white shadow-sm shrink-0">
            {isStoreContext && storeLogoSrc ? (
              <img
                src={storeLogoSrc}
                alt={activeRestaurantName || 'Store'}
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <UtensilsCrossed className="w-4.5 h-4.5" />
            )}
          </div>
          <div className="min-w-0 leading-tight">
            {isStoreContext && activeRestaurantName ? (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display text-sm sm:text-base xl:text-[17px] font-black tracking-tight text-[#191715] leading-none truncate max-w-[140px] sm:max-w-[180px] lg:max-w-[200px] xl:max-w-[240px]">
                    {activeRestaurantName}
                  </span>
                  <span
                    className={`hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0 ${
                      isStoreOpen
                        ? 'bg-[#EFF7F2] text-[#2F4B37] border border-[#DCECE2]'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isStoreOpen ? 'bg-[#16A34A]' : 'bg-red-500'
                      }`}
                    />
                    {storeStatusLabel}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void refreshStoreOperatingStatus();
                    }}
                    disabled={storeStatusRefreshing}
                    title={`Refresh status (${storeStatusLabel})`}
                    aria-label="Refresh restaurant open status"
                    className="hidden xl:inline-flex items-center justify-center w-5 h-5 rounded-full text-[#71717A] hover:text-[#E85D04] hover:bg-[#FFF4EC] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${storeStatusRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <div className="text-[9.5px] font-bold text-[#71717A] tracking-[0.08em] mt-1 flex items-center gap-1.5 uppercase">
                  {tableDisplay ? (
                    <span className="text-[#E85D04] font-extrabold">Table {tableDisplay}</span>
                  ) : (
                    <span>Direct Restaurant Ordering</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="font-display text-base sm:text-[19px] font-black tracking-tight text-[#191715] leading-none">
                  Menza<span className="text-[#E85D04]">Order</span>
                </div>
                <div className="text-[9.5px] font-bold text-[#71717A] uppercase tracking-[0.12em] mt-1">
                  Direct Restaurant Ordering
                </div>
              </>
            )}
          </div>
        </Link>

        {/* Center: Consistent Desktop Navigation Links (Home · Menu · Orders · Cart · Profile) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-2 lg:gap-5 xl:gap-6"
        >
          <Link
            to={ENV.ENABLE_MARKETPLACE_LANDING ? '/' : storeHomePath}
            className={`relative h-16 px-2 inline-flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold no-underline transition-colors ${
              isHomeRoute && !isOnMenuView
                ? 'text-[#E85D04]'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
            {isHomeRoute && !isOnMenuView && (
              <span className="absolute bottom-0 inset-x-1 h-[2.5px] rounded-full bg-[#E85D04]" />
            )}
          </Link>

          <Link
            to={storeHomePath}
            className={`relative h-16 px-2 inline-flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold no-underline transition-colors ${
              isOnMenuView ? 'text-[#E85D04]' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Menu</span>
            {isOnMenuView && (
              <span className="absolute bottom-0 inset-x-1 h-[2.5px] rounded-full bg-[#E85D04]" />
            )}
          </Link>

          <Link
            to="/orders"
            className={`relative h-16 px-2 inline-flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold no-underline transition-colors ${
              isOnOrders ? 'text-[#E85D04]' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <div className="relative">
              <ClipboardList className="w-4 h-4" />
              {activeOrdersCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#16A34A] text-[9px] font-black text-white flex items-center justify-center">
                  {activeOrdersCount}
                </span>
              )}
            </div>
            <span>Orders</span>
            {isOnOrders && (
              <span className="absolute bottom-0 inset-x-1 h-[2.5px] rounded-full bg-[#E85D04]" />
            )}
          </Link>

          <Link
            to={savedCustomer ? '/profile' : '/signin'}
            state={
              savedCustomer
                ? undefined
                : { returnTo: `${location.pathname}${location.search}` }
            }
            className={`relative h-16 px-2 inline-flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold no-underline transition-colors max-w-[96px] ${
              isOnProfile ? 'text-[#E85D04]' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <User className="w-4 h-4" />
            <span className="truncate">
              {savedCustomer?.name ? savedCustomer.name.split(' ')[0] : 'Profile'}
            </span>
            {isOnProfile && (
              <span className="absolute bottom-0 inset-x-1 h-[2.5px] rounded-full bg-[#E85D04]" />
            )}
          </Link>
        </nav>

        {/* Right Utility Cluster: Search · Alerts/Waiter · Scan QR */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchBarOpen((v) => !v)}
            aria-label="Search menu or restaurants"
            title="Search (Ctrl+K)"
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              searchBarOpen || menuSearchQuery
                ? 'border-[#E85D04] bg-[#FFF5EE] text-[#E85D04]'
                : 'border-[#EAE4DC] bg-white text-[#18181B] hover:border-[#E85D04]/50'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          {isStoreContext && tableDisplay ? (
            <button
              type="button"
              onClick={() => setWaiterOpen(true)}
              aria-label="Call waiter"
              title="Call Waiter"
              className="relative inline-flex items-center gap-1.5 rounded-full border border-[#F7DEC9] bg-[#FFF4EC] hover:bg-[#ffe4da] px-2.5 sm:px-3 h-9 text-xs font-extrabold text-[#E85D04] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span className="hidden lg:inline">Call Waiter</span>
            </button>
          ) : (
            <Link
              to="/orders"
              aria-label="Order updates"
              className="md:hidden relative w-9 h-9 rounded-full border border-[#EAE4DC] bg-white text-[#18181B] flex items-center justify-center no-underline"
            >
              <Bell className="w-4 h-4" />
              {activeOrdersCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E85D04]" />
              )}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan restaurant QR code"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#EAE4DC] bg-white hover:border-[#E85D04]/50 px-2.5 sm:px-3 h-9 text-xs font-extrabold text-[#18181B] transition-colors cursor-pointer shadow-2xs"
          >
            <QrCode className="w-4 h-4 text-[#E85D04]" />
            <span className="hidden lg:inline">Scan QR</span>
          </button>
        </div>
      </div>

      {/* Expandable Search Tray (Desktop & Mobile) */}
      {(searchBarOpen || Boolean(menuSearchQuery)) && (
        <div className="border-t border-[#F0EAE1] bg-white px-3 sm:px-6 lg:px-8 py-2.5">
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-3xl mx-auto relative flex items-center rounded-full bg-[#FAF7F2] border border-[#E85D04]/40 focus-within:border-[#E85D04] focus-within:bg-white transition-all"
          >
            <Search className="w-4 h-4 text-[#E85D04] ml-3.5 shrink-0 pointer-events-none" />
            {ENV.ENABLE_MARKETPLACE_LANDING && !isStoreContext ? (
              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search restaurants, biryani, pizza, cafes..."
                aria-label="Search restaurants and dishes"
                className="w-full bg-transparent px-3 py-2 text-sm font-medium text-[#18181B] placeholder:text-[#8C857B] focus:outline-none"
              />
            ) : (
              <input
                ref={searchInputRef}
                type="text"
                value={menuSearchQuery}
                onChange={(e) => {
                  setMenuSearchQuery(e.target.value);
                  if (!isOnMenuView && e.target.value.trim()) {
                    navigate(storeHomePath);
                  }
                }}
                placeholder={`Search dishes at ${activeRestaurantName || 'this menu'}...`}
                aria-label="Search dishes in this restaurant menu"
                className="w-full bg-transparent px-3 py-2 text-sm font-medium text-[#18181B] placeholder:text-[#8C857B] focus:outline-none"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setMenuSearchQuery('');
                setSearchInput('');
                setSearchBarOpen(false);
              }}
              aria-label="Close search"
              className="mr-2 w-7 h-7 rounded-full bg-[#EFECE5] hover:bg-[#E5DFD5] text-[#52525B] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Sleek Deliver-To Location Strip (Matches Desktop & Mobile Mockup) */}
      {(showDeliverToStrip || (isStoreContext && tableDisplay)) && (
        <div className="border-t border-[#F2ECE3] bg-[#FFFDF9]">
          <div className="max-w-7xl min-[1600px]:max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 text-xs">
            {showDeliverToStrip ? (
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
                  <span className="font-extrabold text-[#18181B] shrink-0">Deliver to:</span>
                  <span className="text-[#52525B] font-medium truncate">
                    {customerLocation?.label || 'Tap to set your delivery area'}
                  </span>
                </span>
                <ChevronDown className="w-4 h-4 text-[#71717A] group-hover:text-[#E85D04] shrink-0 transition-colors" />
              </button>
            ) : (
              <div className="w-full flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {ENV.ENABLE_MARKETPLACE_LANDING && (
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="inline-flex items-center gap-1 font-bold text-[#71717A] hover:text-[#E85D04] shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Stores</span>
                    </button>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4EC] border border-[#F7DEC9] text-[10.5px] font-extrabold text-[#E85D04]">
                    Table {tableDisplay}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWaiterOpen(true)}
                  className="md:hidden inline-flex items-center gap-1 rounded-full border border-[#F7DEC9] bg-[#FFF4EC] px-2.5 py-1 text-[11px] font-extrabold text-[#E85D04] shrink-0 cursor-pointer"
                >
                  <Bell className="w-3 h-3" />
                  <span>Call Waiter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
