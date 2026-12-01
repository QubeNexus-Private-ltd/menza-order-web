import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  MapPin,
  Package,
  QrCode,
  Search,
  ShoppingCart,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { isTerminalOrderStatus, getEffectiveOrderStatus } from '@shared/orderStatus';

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
    cartItems,
    localOrders,
    activeOrder,
    setScannerOpen,
    setLocationModalOpen,
    setAuthModalOpen,
    setCartDrawerOpen,
    setWaiterOpen,
  } = useMarketplace();

  const [searchInput, setSearchInput] = useState(() => {
    const q = new URLSearchParams(location.search).get('q');
    return q || '';
  });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (location.pathname === '/search' && q !== null) {
      setSearchInput(q);
    }
  }, [location.pathname, location.search]);

  const totalCartItems = cartItems.reduce((sum, it) => sum + Number(it?.quantity || 0), 0);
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

  const isStoreContext =
    Boolean(catalog) &&
    (location.pathname.startsWith('/store') ||
      location.pathname.startsWith('/dinein') ||
      location.pathname === '/checkout' ||
      location.pathname === '/cart');

  const isStoreOpen = storeOperatingStatus?.isCurrentlyOpen !== false;
  const tableDisplay =
    activeTable?.tableNumber || activeTable?.tableName || activeTableId || null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      navigate('/search');
      return;
    }
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E7E1DA] shadow-2xs">
      {/* Main Amazon/Flipkart-Style Marketplace Top Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center gap-2.5 sm:gap-4">
        {/* Brand Logo -> Always returns to Marketplace Home */}
        <Link
          to="/"
          className="flex items-center gap-2 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D33401] rounded-xl p-1"
          aria-label="Menza Marketplace Home"
        >
          <div className="w-9 h-9 rounded-xl bg-[#D33401] flex items-center justify-center text-white shadow-sm group-hover:bg-[#b82d01] transition-colors">
            <UtensilsCrossed className="w-4.5 h-4.5" />
          </div>
          <div className="hidden sm:block leading-tight">
            <div className="text-base font-black tracking-tight text-[#18181B]">
              Menza<span className="text-[#D33401]">Order</span>
            </div>
            <div className="text-[10px] font-bold text-[#747878] uppercase tracking-wider">
              Direct Food & Dining
            </div>
          </div>
        </Link>

        {/* Deliver-To Selector Pill (Amazon-style) */}
        <button
          type="button"
          onClick={() => setLocationModalOpen(true)}
          className="hidden md:flex items-center gap-2 rounded-xl border border-[#EAE5DC] bg-[#FAF7F2] hover:border-[#D33401]/40 px-3 py-1.5 text-left max-w-[210px] shrink-0 transition-colors cursor-pointer"
          aria-label="Change delivery location"
        >
          <MapPin className="w-4 h-4 text-[#D33401] shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-[#747878] leading-none">Deliver to</div>
            <div className="text-xs font-extrabold text-[#18181B] truncate flex items-center gap-0.5 mt-0.5">
              <span className="truncate">
                {customerLocation?.label || 'Set Delivery Area'}
              </span>
              <ChevronDown className="w-3 h-3 text-[#747878] shrink-0" />
            </div>
          </div>
        </button>

        {/* Global Search Bar (Restaurants + Dishes) */}
        <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#747878] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search restaurants, biryani, pizza, cafes..."
              aria-label="Search restaurants and dishes"
              className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-16 py-2 text-base sm:text-xs font-medium text-[#18181B] placeholder:text-[#747878] focus:border-[#D33401] focus:bg-white focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search query"
                className="absolute right-11 p-1 text-[#747878] hover:text-[#18181B]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Run search"
              className="absolute right-1.5 rounded-lg bg-[#D33401] hover:bg-[#b82d01] px-2.5 py-1 text-[11px] font-extrabold text-white transition-colors cursor-pointer"
            >
              Go
            </button>
          </div>
        </form>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan restaurant QR code"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE5DC] bg-white hover:bg-[#FAF7F2] px-2.5 sm:px-3 py-2 text-xs font-bold text-[#18181B] transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#D33401]" />
            <span className="hidden lg:inline">Scan QR</span>
          </button>

          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            aria-label={savedCustomer ? 'Account settings' : 'Sign in'}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#EAE5DC] bg-white hover:bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#18181B] transition-colors cursor-pointer max-w-[140px]"
          >
            <User className="w-4 h-4 text-[#747878] shrink-0" />
            <span className="truncate">
              {savedCustomer?.name ? savedCustomer.name.split(' ')[0] : 'Sign In'}
            </span>
          </button>

          <Link
            to="/orders"
            aria-label="View your orders"
            className="relative inline-flex items-center gap-1.5 rounded-xl border border-[#EAE5DC] bg-white hover:bg-[#FAF7F2] px-2.5 sm:px-3 py-2 text-xs font-bold text-[#18181B] transition-colors"
          >
            <Package className="w-4 h-4 text-[#747878]" />
            <span className="hidden md:inline">Orders</span>
            {activeOrdersCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-[10px] font-black text-white">
                {activeOrdersCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label={`Open cart with ${totalCartItems} items`}
            className="relative inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#D33401] text-[10px] font-black text-white">
              {totalCartItems}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Location Sub-bar + Active Restaurant Context Breadcrumb */}
      <div className="border-t border-[#F2EEE8] bg-[#FAF7F2]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-3 text-xs">
          {isStoreContext ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1 font-bold text-[#747878] hover:text-[#D33401] shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Stores</span>
              </button>
              <span className="text-[#D4CFC7]">/</span>
              <Link
                to={`/store/${encodeURIComponent(
                  catalog.encryptedRestaurantId || String(catalog.restaurantId || '')
                )}`}
                className="font-extrabold text-[#18181B] truncate hover:text-[#D33401]"
              >
                {catalog.restaurantName}
              </Link>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                  isStoreOpen
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {isStoreOpen ? 'Open' : 'Closed'}
              </span>
              {tableDisplay && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFF1EC] border border-[#FFDCD0] text-[10px] font-extrabold text-[#D33401] shrink-0">
                  Table {tableDisplay}
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="flex md:hidden items-center gap-1.5 font-bold text-[#18181B] truncate cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
              <span className="truncate">
                Deliver to: {customerLocation?.label || 'Tap to set your area'}
              </span>
              <ChevronDown className="w-3 h-3 text-[#747878] shrink-0" />
            </button>
          )}

          <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold text-[#747878]">
            {!isStoreContext && (
              <span>Zero middleman markups • Direct restaurant prices & live kitchen tracking</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {isStoreContext && tableDisplay && (
              <button
                type="button"
                onClick={() => setWaiterOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#FFDCD0] bg-[#FFF1EC] hover:bg-[#ffe4da] px-2.5 py-1 text-[11px] font-extrabold text-[#D33401] cursor-pointer"
              >
                <Bell className="w-3 h-3" />
                <span>Call Waiter / Bill</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="sm:hidden inline-flex items-center gap-1 text-[11px] font-bold text-[#3F3F46] cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>{savedCustomer?.name ? savedCustomer.name.split(' ')[0] : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
