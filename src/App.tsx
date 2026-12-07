import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import MarketplaceNavbar from './components/MarketplaceNavbar';
import LandingPage from './components/LandingPage';
import SearchResultsPage from './pages/SearchResultsPage';
import StorefrontPage from './pages/StorefrontPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import DeliveryPage from './pages/DeliveryPage';
import AddressesPage from './pages/AddressesPage';
import NewAddressPage from './pages/NewAddressPage';
import OrdersPage from './pages/OrdersPage';
import ProfilePage from './pages/ProfilePage';
import SignInPage from './pages/SignInPage';
import VerifyOtpPage from './pages/VerifyOtpPage';
import StaffRoutePage from './pages/StaffRoutePage';
import OrderTrackingPage from './components/OrderTrackingPage';
import CartDrawer from './components/CartDrawer';
import MobileBottomDock from './components/MobileBottomDock';
import LocationPickerModal from './components/LocationPickerModal';
import ReplaceCartModal from './components/ReplaceCartModal';
import QrScannerModal from './components/QrScannerModal';
import CallWaiterModal from './components/CallWaiterModal';
import { parseMenzaQrText } from '@shared/qrUtils';
import { isValidPaymentCallbackParams } from './utils/platformBridge';
import * as api from './services/api';

function HomeOrLegacyRoute() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    preferredOrderMode,
    setPreferredOrderMode,
    customerLocation,
    activeOrder,
    catalogError,
    setScannerOpen,
    setLocationModalOpen,
    loadRestaurantCatalog,
  } = useMarketplace();

  const legacyR = searchParams.get('r') || searchParams.get('encRestId');
  const legacyTrackId = searchParams.get('trackOrderId');

  if (legacyTrackId) {
    return <Navigate to={`/track/${encodeURIComponent(legacyTrackId)}`} replace />;
  }

  if (legacyR) {
    return <StorefrontPage />;
  }

  return (
    <LandingPage
      hideTopHeader
      initialMode={preferredOrderMode}
      onModeChange={(m) => setPreferredOrderMode(m)}
      externalCoords={customerLocation}
      onOpenScanner={() => setScannerOpen(true)}
      onOpenLocationPicker={() => setLocationModalOpen(true)}
      isInvalidRestaurant={catalogError === 'invalid'}
      activeOrder={activeOrder}
      onTrackOrder={(id) => navigate(`/track/${id}`)}
      onSelectRestaurant={async (encId) => {
        await loadRestaurantCatalog(encId, null, { navigateToStore: true });
      }}
      onOpenLinkOrCode={async (rawText) => {
        const parsed = parseMenzaQrText(rawText);
        if (!parsed.valid) return false;
        const loaded = await loadRestaurantCatalog(parsed.encId, parsed.tableId, {
          navigateToStore: true,
        });
        return Boolean(loaded);
      }}
    />
  );
}

function TrackRoutePage({ initialTab }: { initialTab?: 'receipt' | 'tracker' }) {
  const { orderId } = useParams();
  const { catalog, loadRestaurantCatalog, setScannerOpen } = useMarketplace();

  return (
    <OrderTrackingPage
      orderId={orderId || ''}
      initialTab={initialTab}
      onScanQr={() => setScannerOpen(true)}
      onExploreMenu={async (restId, tableId) => {
        const encId =
          catalog && Number(catalog.restaurantId) === Number(restId)
            ? catalog.encryptedRestaurantId
            : api.encryptRestaurantId(restId || 1);
        await loadRestaurantCatalog(encId, tableId || null, { navigateToStore: true });
      }}
    />
  );
}

function GlobalToast() {
  const { toast, dismissToast } = useMarketplace();
  if (!toast) return null;

  const toneStyle =
    toast.tone === 'error'
      ? 'bg-red-700 border-red-800 text-white'
      : toast.tone === 'success'
      ? 'bg-emerald-700 border-emerald-800 text-white'
      : toast.tone === 'warning'
      ? 'bg-amber-600 border-amber-700 text-white'
      : 'bg-[#18181B] border-zinc-800 text-white';

  const Icon =
    toast.tone === 'error'
      ? AlertCircle
      : toast.tone === 'success'
      ? CheckCircle2
      : Info;

  return (
    <div
      className={`fixed top-20 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-2xl border px-4 py-3 shadow-xl flex items-start gap-2.5 text-xs font-bold ${toneStyle}`}
      role="status"
      aria-live="polite"
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <span className="flex-1 leading-relaxed">{toast.text}</span>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="p-0.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function UpiCallbackRoutePage() {
  const location = useLocation();
  if (!isValidPaymentCallbackParams(location.search)) {
    return <Navigate to="/orders" replace />;
  }
  return (
    <div className="p-12 text-center text-sm font-bold text-[#747878]">
      Verifying UPI payment...
    </div>
  );
}

function MarketplaceShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    scannerOpen,
    setScannerOpen,
    waiterOpen,
    setWaiterOpen,
    locationModalOpen,
    setLocationModalOpen,
    cartDrawerOpen,
    setCartDrawerOpen,
    loadRestaurantCatalog,
    activeTable,
    catalog,
    handleCallWaiter,
    handleRequestBill,
  } = useMarketplace();

  // Coordinate Android WebView hardware back navigation cleanly with open modals and router history.
  React.useEffect(() => {
    const handleAndroidBack = () => {
      if (scannerOpen) {
        setScannerOpen(false);
        return true;
      }
      if (waiterOpen) {
        setWaiterOpen(false);
        return true;
      }
      if (locationModalOpen) {
        setLocationModalOpen(false);
        return true;
      }
      if (cartDrawerOpen) {
        setCartDrawerOpen(false);
        return true;
      }
      if (location.pathname !== '/') {
        navigate(-1);
        return true;
      }
      return false;
    };

    window.handleMenzaAndroidBack = handleAndroidBack;
    window.MenzaAndroidBridge?.notifyReady?.();

    const onCustomBack = (ev: Event) => {
      const handled = handleAndroidBack();
      if (handled && typeof ev.preventDefault === 'function') {
        ev.preventDefault();
      }
    };
    window.addEventListener('menza:android-back', onCustomBack);
    return () => {
      window.removeEventListener('menza:android-back', onCustomBack);
      if (window.handleMenzaAndroidBack === handleAndroidBack) {
        delete window.handleMenzaAndroidBack;
      }
    };
  }, [
    scannerOpen,
    waiterOpen,
    locationModalOpen,
    cartDrawerOpen,
    location.pathname,
    navigate,
    setScannerOpen,
    setWaiterOpen,
    setLocationModalOpen,
    setCartDrawerOpen,
  ]);

  const isStaffRoute = location.pathname.toLowerCase().startsWith('/staff');

  return (
    <div className="min-h-[100dvh] bg-[#FAF7F2] text-[#191715] flex flex-col">
      {!isStaffRoute && <MarketplaceNavbar />}

      <GlobalToast />

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomeOrLegacyRoute />} />
          <Route path="/search" element={<SearchResultsPage />} />
          <Route path="/store/:encRestId" element={<StorefrontPage />} />
          <Route path="/store/:encRestId/table/:encTableId" element={<StorefrontPage />} />
          <Route path="/dinein/:encRestId/:encTableId" element={<StorefrontPage />} />
          <Route path="/dinein/:encRestId" element={<StorefrontPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/delivery" element={<DeliveryPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/addresses" element={<AddressesPage />} />
          <Route path="/addresses/new" element={<NewAddressPage />} />
          <Route path="/addresses/edit/:addressId" element={<NewAddressPage />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/signin/verify" element={<VerifyOtpPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/track/:orderId" element={<TrackRoutePage initialTab="tracker" />} />
          <Route path="/bill/:orderId" element={<TrackRoutePage initialTab="receipt" />} />
          <Route path="/invoice/:orderId" element={<TrackRoutePage initialTab="receipt" />} />
          <Route path="/staff" element={<StaffRoutePage />} />
          <Route path="/upi-callback" element={<UpiCallbackRoutePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      {/* Global Marketplace Drawers & Modals */}
      <MobileBottomDock />
      <CartDrawer />
      <ReplaceCartModal />
      <LocationPickerModal
        isOpen={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSelectScanResult={(encId, tableId) => {
          void loadRestaurantCatalog(encId, tableId, { navigateToStore: true });
        }}
      />
      <CallWaiterModal
        visible={waiterOpen}
        onClose={() => setWaiterOpen(false)}
        activeTable={activeTable}
        catalog={catalog}
        onCallWaiter={async (type, note) => {
          await handleCallWaiter(note, type);
        }}
        onRequestBill={async (note) => {
          await handleRequestBill(note || '');
        }}
        openScanner={() => {
          setWaiterOpen(false);
          setScannerOpen(true);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MarketplaceProvider>
        <MarketplaceShell />
      </MarketplaceProvider>
    </BrowserRouter>
  );
}
