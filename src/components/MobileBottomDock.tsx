import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, QrCode, ShoppingCart, User, UtensilsCrossed } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';

export default function MobileBottomDock() {
  const location = useLocation();
  const { cartItems, catalog, setScannerOpen, setCartDrawerOpen } = useMarketplace();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Hide fixed bottom dock cleanly when mobile/Android soft keyboard opens.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let baselineHeight = window.innerHeight;
    let lastWidth = window.innerWidth;

    const checkViewport = () => {
      const w = window.innerWidth;
      if (w >= 768) {
        baselineHeight = window.innerHeight;
        lastWidth = w;
        setKeyboardOpen(false);
        return;
      }
      if (w !== lastWidth) {
        lastWidth = w;
        baselineHeight = window.innerHeight;
      }
      const vv = window.visualViewport;
      if (vv) {
        if (vv.height > baselineHeight) {
          baselineHeight = vv.height;
        }
        const diff = baselineHeight - vv.height;
        setKeyboardOpen(diff > 150);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 768) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        const type = (target as HTMLInputElement).type || 'text';
        if (!['checkbox', 'radio', 'button', 'submit', 'file'].includes(type)) {
          setKeyboardOpen(true);
        }
      }
    };

    const onFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) {
          setKeyboardOpen(false);
        }
      }, 120);
    };

    window.addEventListener('resize', checkViewport);
    window.visualViewport?.addEventListener('resize', checkViewport);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.visualViewport?.removeEventListener('resize', checkViewport);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const p = location.pathname.toLowerCase();
  // Show bottom navigation bar across all customer-facing pages; hide on Staff POS or active keyboard.
  if (p.startsWith('/staff') || keyboardOpen) {
    return null;
  }

  const totalItems = cartItems.reduce((s, it) => s + Number(it?.quantity || 0), 0);

  const menuTarget =
    catalog?.storeSlug
      ? `/${encodeURIComponent(catalog.storeSlug)}`
      : catalog
      ? `/store/${encodeURIComponent(catalog.encryptedRestaurantId || String(catalog.restaurantId || ''))}`
      : '/';

  const homeTarget = ENV.ENABLE_MARKETPLACE_LANDING ? '/' : menuTarget;

  const isHome = p === '/';
  const isMenu =
    (Boolean(catalog?.storeSlug) && p === `/${String(catalog.storeSlug).toLowerCase()}`) ||
    p.startsWith('/store') ||
    p.startsWith('/dinein');
  const isCart = p.startsWith('/cart') || p.startsWith('/delivery') || p.startsWith('/checkout');
  const isProfile =
    p.startsWith('/profile') ||
    p.startsWith('/addresses') ||
    p.startsWith('/orders') ||
    p.startsWith('/track') ||
    p.startsWith('/bill') ||
    p.startsWith('/signin');

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EFE7DF] shadow-[0_-4px_18px_rgba(25,23,21,0.06)]"
      style={{
        paddingBottom: 'max(8px, env(safe-area-inset-bottom, 8px))',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="max-w-lg mx-auto px-2 h-15 grid grid-cols-5 items-center">
        {/* 1. Home */}
        <Link
          to={homeTarget}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold no-underline ${
            isHome && !isMenu ? 'text-[#E85D04]' : 'text-[#71717A]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </Link>

        {/* 2. Menu */}
        <Link
          to={menuTarget}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold no-underline ${
            isMenu ? 'text-[#E85D04]' : 'text-[#71717A]'
          }`}
        >
          <UtensilsCrossed className="w-5 h-5" />
          <span>Menu</span>
        </Link>

        {/* 3. Center Raised Scan QR FAB */}
        <div className="flex flex-col items-center justify-center -mt-3">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan restaurant or table QR code"
            className="w-12 h-12 rounded-full bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] hover:from-[#F26B0A] hover:to-[#D93F04] text-white border-[3px] border-white shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <QrCode className="w-5 h-5 text-white" />
          </button>
          <span className="text-[10px] font-extrabold text-[#E85D04] mt-0.5">Scan QR</span>
        </div>

        {/* 4. Cart */}
        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          aria-label={`Open cart (${totalItems} items)`}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold hover:text-[#E85D04] cursor-pointer ${
            isCart ? 'text-[#E85D04]' : 'text-[#71717A]'
          }`}
        >
          <div className="relative">
            <ShoppingCart className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] text-[9.5px] font-black text-white flex items-center justify-center tabular-nums">
                {totalItems > 99 ? '99+' : totalItems}
              </span>
            )}
          </div>
          <span>Cart</span>
        </button>

        {/* 5. Profile */}
        <Link
          to="/profile"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-bold no-underline ${
            isProfile ? 'text-[#E85D04]' : 'text-[#71717A]'
          }`}
        >
          <User className="w-5 h-5" />
          <span>Profile</span>
        </Link>
      </div>
    </nav>
  );
}
