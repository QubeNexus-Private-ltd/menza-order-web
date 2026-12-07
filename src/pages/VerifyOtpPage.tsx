import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import AuthShell from '../components/AuthShell';

export interface VerifyOtpRouteState {
  phone?: string;
  returnTo?: string;
  reason?: string;
  nextState?: any;
}

export default function VerifyOtpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    catalog,
    setSavedCustomerState,
    setSelectedDeliveryAddress,
    setCustomerLocation,
    refreshOrdersList,
    showToast,
  } = useMarketplace();

  const routeState = (location.state as VerifyOtpRouteState | null) || null;
  const cleanPhone = api.sanitizeIndianMobile(routeState?.phone || '');
  const returnTo = routeState?.returnTo || '/';
  const nextState = routeState?.nextState;

  const [otp, setOtp] = useState('');
  const [focused, setFocused] = useState(true);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(30);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  if (!api.isValidIndianMobile(cleanPhone)) {
    return (
      <Navigate
        to="/signin"
        replace
        state={{ returnTo, nextState, reason: routeState?.reason }}
      />
    );
  }

  const handleResendOtp = async () => {
    if (resendSeconds > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      await api.generateCustomerOtp(
        cleanPhone,
        catalog?.restaurantId || null,
        catalog?.encryptedRestaurantId || null
      );
      setResendSeconds(30);
      showToast(`New OTP sent to +91 ${cleanPhone}`, 'success');
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Unable to resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOtp = otp.replace(/\D/g, '').trim();
    if (cleanedOtp.length < 4) {
      setError('Enter the verification OTP sent to your mobile.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const verifiedAuth = await api.verifyCustomerOtpAndLogin(
        cleanPhone,
        cleanedOtp,
        '',
        catalog?.restaurantId || null,
        catalog?.encryptedRestaurantId || null
      );

      if (!verifiedAuth) {
        setError('Invalid or expired OTP code. Please try again.');
        return;
      }

      // Immediately fetch customer profile, saved addresses & past orders by mobile number
      const hydrated = await api.hydrateCustomerProfileByMobile(
        cleanPhone,
        verifiedAuth,
        catalog?.restaurantId || null
      );

      setSavedCustomerState(hydrated.customer);

      if (hydrated.defaultAddress) {
        setSelectedDeliveryAddress(hydrated.defaultAddress);
        const defLat = Number(hydrated.defaultAddress.latitude);
        const defLng = Number(hydrated.defaultAddress.longitude);
        if (Number.isFinite(defLat) && Number.isFinite(defLng) && defLat !== 0 && defLng !== 0) {
          setCustomerLocation(
            {
              lat: defLat,
              lng: defLng,
              label:
                hydrated.defaultAddress.formattedAddress ||
                hydrated.defaultAddress.fullAddress ||
                hydrated.defaultAddress.city ||
                hydrated.defaultAddress.label ||
                'Saved Address',
              city: hydrated.defaultAddress.city || undefined,
            },
            true
          );
        }
      }

      void refreshOrdersList();

      const firstName = hydrated.customer?.name?.split(' ')?.[0] || '';
      const addrCount = hydrated.addresses?.length || 0;
      showToast(
        addrCount > 0
          ? `Welcome${firstName ? `, ${firstName}` : ''}! ${addrCount} saved address${
              addrCount === 1 ? '' : 'es'
            } & details loaded.`
          : `Signed in${firstName ? ` as ${firstName}` : ''}! Your account details are synced.`,
        'success'
      );

      navigate(returnTo, { replace: true, state: nextState });
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const editPhoneState = {
    phone: cleanPhone,
    returnTo,
    nextState,
    reason: routeState?.reason,
  };

  return (
    <AuthShell
      backTo="/signin"
      backLabel="Edit number"
      backState={editPhoneState}
      step={2}
      asideTitle="One quick code, and everything loads."
      asideSubtitle="After verifying your code, we will retrieve your saved profile, addresses, and recent orders."
      footer={
        <div className="pt-4 border-t border-[#F2EEE8] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#747878]">Didn&apos;t receive the SMS?</span>
          <button
            type="button"
            disabled={resendSeconds > 0 || resending}
            onClick={() => void handleResendOtp()}
            className="inline-flex items-center gap-1.5 font-extrabold text-[#D33401] hover:underline disabled:text-[#9CA3AF] disabled:no-underline cursor-pointer disabled:cursor-default"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            <span>
              {resending
                ? 'Sending...'
                : resendSeconds > 0
                ? `Resend in ${resendSeconds}s`
                : 'Resend OTP'}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1EC] border border-[#FFDCD0] px-2.5 py-1 text-[11px] font-bold text-[#D33401]">
            <KeyRound className="w-3 h-3" />
            <span>SMS Verification</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-tight">
            Enter verification code
          </h1>
          <p className="text-xs sm:text-sm text-[#747878]">
            Sent to{' '}
            <strong className="text-[#18181B]">
              +91 {cleanPhone.slice(0, 5)} {cleanPhone.slice(5)}
            </strong>
          </p>
        </div>

        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="relative">
            <label htmlFor="otp-input" className="sr-only">
              Verification OTP
            </label>
            <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
              {Array.from({ length: 6 }).map((_, idx) => {
                const digit = otp[idx] || '';
                const isCursor = focused && idx === Math.min(otp.length, 5);
                return (
                  <div
                    key={idx}
                    className={`h-13 sm:h-14 rounded-xl border flex items-center justify-center text-lg sm:text-xl font-black tabular-nums transition-all select-none ${
                      digit
                        ? 'border-[#18181B] bg-white text-[#18181B] shadow-2xs'
                        : isCursor
                        ? 'border-[#D33401] bg-white ring-2 ring-[#D33401]/15 text-[#18181B]'
                        : 'border-[#E0DDD8] bg-[#FAF7F2] text-[#9CA3AF]'
                    }`}
                  >
                    {digit ||
                      (isCursor ? (
                        <span className="w-0.5 h-5 bg-[#D33401] animate-pulse rounded-full" />
                      ) : (
                        '•'
                      ))}
                  </div>
                );
              })}
            </div>

            <input
              id="otp-input"
              type="tel"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={otp}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (error) setError(null);
              }}
              aria-label="Enter 4 to 6 digit verification OTP"
              className="absolute inset-0 w-full h-full opacity-0 cursor-text"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || otp.replace(/\D/g, '').length < 4}
            className="w-full h-12 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#D33401]/20 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Verifying &amp; loading details...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; Fetch Details</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </>
            )}
          </button>
        </form>
      </div>
    </AuthShell>
  );
}
