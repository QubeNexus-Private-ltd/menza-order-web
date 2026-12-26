import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import MarketplaceNavbar from './components/MarketplaceNavbar';
import LandingPage from './components/LandingPage';
import MobileBottomDock from './components/MobileBottomDock';
import ReplaceCartModal from './components/ReplaceCartModal';
import { parseMenzaQrText } from '@shared/qrUtils';
import { isValidPaymentCallbackParams } from './utils/platformBridge';
import * as api from './services/api';
import { ENV } from './config/env';

const DirectQrEntryScreen = lazy(() => import('./components/DirectQrEntryScreen'));
const LegalPolicyPage = lazy(() => import('./pages/LegalPolicyPage'));

class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: any) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 mx-auto flex items-center justify-center text-red-600">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-black text-[#18181B]">Unable to display this page</h1>
          <p className="text-xs text-[#747878]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="px-5 py-2.5 rounded-xl bg-[#E85D04] text-white text-xs font-extrabold cursor-pointer"
          >
            Back to Store QR Entry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage'));
const StorefrontPage = lazy(() => import('./pages/StorefrontPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const DeliveryPage = lazy(() => import('./pages/DeliveryPage'));
const AddressesPage = lazy(() => import('./pages/AddressesPage'));
const NewAddressPage = lazy(() => import('./pages/NewAddressPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SignInPage = lazy(() => import('./pages/SignInPage'));
const VerifyOtpPage = lazy(() => import('./pages/VerifyOtpPage'));
const StaffRoutePage = lazy(() => import('./pages/StaffRoutePage'));
const OrderTrackingPage = lazy(() => import('./components/OrderTrackingPage'));
const CartDrawer = lazy(() => import('./components/CartDrawer'));
const LocationPickerModal = lazy(() => import('./components/LocationPickerModal'));
const QrScannerModal = lazy(() => import('./components/QrScannerModal'));
const CallWaiterModal = lazy(() => import('./components/CallWaiterModal'));

function RouteLoadingFallback() {
  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-4">
      <div className="h-8 w-48 rounded-xl menza-shimmer" />
      <div className="h-44 w-full rounded-3xl menza-shimmer" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="h-40 rounded-2xl menza-shimmer" />
        ))}
      </div>
    </div>
  );
}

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

  const legacyR = searchParams.get('r') || searchParams.get('encRestId') || searchParams.get('restId');
  const legacyTrackId = searchParams.get('trackOrderId');

  if (legacyTrackId) {
    return <Navigate to={`/track/${encodeURIComponent(legacyTrackId)}`} replace />;
  }

  if (legacyR) {
    return <StorefrontPage />;
  }

  if (!ENV.ENABLE_MARKETPLACE_LANDING) {
    return (
      <DirectQrEntryScreen
        onOpenScanner={() => setScannerOpen(true)}
        isInvalidRestaurant={catalogError === 'invalid'}
      />
    );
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
    <div className="min-h-[100dvh] bg-[#FAF7F2] text-[#191715] flex flex-col overflow-x-clip">
      {!isStaffRoute && <MarketplaceNavbar />}

      <GlobalToast />

      <div className="flex-1">
        <RouteErrorBoundary>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomeOrLegacyRoute />} />
            <Route
              path="/search"
              element={ENV.ENABLE_MARKETPLACE_LANDING ? <SearchResultsPage /> : <Navigate to="/" replace />}
            />
            <Route path="/privacy" element={<LegalPolicyPage mode="privacy" />} />
            <Route path="/terms" element={<LegalPolicyPage mode="terms" />} />
            <Route path="/refund-policy" element={<LegalPolicyPage mode="refund" />} />
            <Route path="/delete-account" element={<LegalPolicyPage mode="delete-account" />} />
            <Route path="/store/:encRestId" element={<StorefrontPage />} />
            <Route path="/store/:encRestId/table/:encTableId" element={<StorefrontPage />} />
            <Route path="/dinein/:encRestId/:encTableId" element={<StorefrontPage />} />
            <Route path="/dinein/:encRestId" element={<StorefrontPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/delivery" element={<DeliveryPage />} />
            <Route path="/delivery/addresses" element={<AddressesPage />} />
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
            <Route path="/:restaurantSlug/table/:encTableId" element={<StorefrontPage />} />
            <Route path="/:restaurantSlug" element={<StorefrontPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </div>

      {/* Global Marketplace Drawers & Modals (heavy modals lazy-mounted when opened) */}
      <MobileBottomDock />
      <ReplaceCartModal />
      {cartDrawerOpen && (
        <Suspense fallback={null}>
          <CartDrawer />
        </Suspense>
      )}
      {locationModalOpen && (
        <Suspense fallback={null}>
          <LocationPickerModal
            isOpen={locationModalOpen}
            onClose={() => setLocationModalOpen(false)}
          />
        </Suspense>
      )}
      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            visible={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onSelectScanResult={(encId, tableId) => {
              void loadRestaurantCatalog(encId, tableId, { navigateToStore: true });
            }}
          />
        </Suspense>
      )}
      {waiterOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}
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
