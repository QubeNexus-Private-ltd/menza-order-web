import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, QrCode, Search, ShoppingBag, User } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

export default function MobileBottomDock() {
  const location = useLocation();
  const { cartItems, setScannerOpen, setCartDrawerOpen } = useMarketplace();

  const p = location.pathname.toLowerCase();
  // Hide on Staff dashboard, Checkout (has its own Place Order bar), or /track bill views
  if (
    p.startsWith('/staff') ||
    p.startsWith('/checkout') ||
    p.startsWith('/track') ||
    p.startsWith('/bill') ||
    p.startsWith('/invoice')
  ) {
    return null;
  }

  const totalItems = cartItems.reduce((s, it) => s + Number(it?.quantity || 0), 0);

  const isHome = p === '/';
  const isSearch = p.startsWith('/search');
  const isProfile = p.startsWith('/profile') || p.startsWith('/orders');

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E1DA] shadow-[0_-4px_18px_rgba(0,0,0,0.06)]"
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom, 8px))' }}
    >
      <div className="max-w-lg mx-auto px-2 h-15 grid grid-cols-5 items-center">
        {/* 1. Home */}
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold ${
            isHome ? 'text-[#D33401]' : 'text-[#747878]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </Link>

        {/* 2. Search */}
        <Link
          to="/search"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold ${
            isSearch ? 'text-[#D33401]' : 'text-[#747878]'
          }`}
        >
          <Search className="w-5 h-5" />
          <span>Search</span>
        </Link>

        {/* 3. Center Raised Scan QR FAB */}
        <div className="flex flex-col items-center justify-center -mt-5">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan restaurant or table QR code"
            className="w-14 h-14 rounded-full bg-[#D33401] hover:bg-[#b82d01] text-white border-4 border-white shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <QrCode className="w-6 h-6 text-white" />
          </button>
          <span className="text-[10px] font-extrabold text-[#D33401] mt-0.5">Scan QR</span>
        </div>

        {/* 4. Cart */}
        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          aria-label={`Open cart (${totalItems} items)`}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold text-[#747878] hover:text-[#D33401] cursor-pointer"
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#D33401] text-[9.5px] font-black text-white flex items-center justify-center">
                {totalItems > 99 ? '99+' : totalItems}
              </span>
            )}
          </div>
          <span>Cart</span>
        </button>

        {/* 5. Profile / Orders */}
        <Link
          to="/profile"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold ${
            isProfile ? 'text-[#D33401]' : 'text-[#747878]'
          }`}
        >
          <User className="w-5 h-5" />
          <span>Profile</span>
        </Link>
      </div>
    </nav>
  );
}
