import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';
import AuthShell from '../components/AuthShell';

const GUEST_PROFILE_KEY = 'menza_guest_profile';

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { catalog, savedCustomer, logoutCustomer, showToast } = useMarketplace();

  const routeState = location.state as {
    returnTo?: string;
    reason?: string;
    nextState?: any;
    phone?: string;
  } | null;

  const returnTo = routeState?.returnTo || searchParams.get('returnTo') || '/';
  const reason =
    routeState?.reason ||
    'Enter your 10-digit mobile number. Once verified, we will fetch your saved profile, addresses, and orders automatically.';

  const [phone, setPhone] = useState(() => {
    if (routeState?.phone) return api.sanitizeIndianMobile(routeState.phone);
    if (savedCustomer?.mobileNumber || savedCustomer?.mobile) {
      return api.sanitizeIndianMobile(savedCustomer.mobileNumber || savedCustomer.mobile);
    }
    try {
      return api.sanitizeIndianMobile(
        JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}').mobileNumber || ''
      );
    } catch {
      return '';
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!routeState?.phone && (savedCustomer?.mobileNumber || savedCustomer?.mobile)) {
      setPhone(api.sanitizeIndianMobile(savedCustomer.mobileNumber || savedCustomer.mobile));
    }
  }, [savedCustomer?.mobileNumber, savedCustomer?.mobile, routeState?.phone]);

  const cleanPhone = api.sanitizeIndianMobile(phone);
  const isPhoneValid = api.isValidIndianMobile(cleanPhone);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPhoneValid) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.generateCustomerOtp(
        cleanPhone,
        catalog?.restaurantId || null,
        catalog?.encryptedRestaurantId || null
      );
      showToast(`OTP sent to +91 ${cleanPhone}`, 'success');
      navigate('/signin/verify', {
        state: {
          phone: cleanPhone,
          returnTo,
          nextState: routeState?.nextState,
          reason,
        },
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Unable to send OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const showActiveSessionCard = Boolean(savedCustomer);
  const activeMobile = api.sanitizeIndianMobile(
    savedCustomer?.mobileNumber || savedCustomer?.mobile || ''
  );

  return (
    <AuthShell
      backTo={returnTo}
      backState={routeState?.nextState}
      step={showActiveSessionCard ? undefined : 1}
      asideTitle="Just your mobile number. Everything else is ready."
      asideSubtitle="Verify once via SMS OTP and we'll pull up your saved addresses, contact profile, and past orders automatically."
      footer={
        <div className="space-y-1.5 text-[11px] text-[#9CA3AF] leading-relaxed">
          <p>
            Standard SMS verification applies. By continuing, you agree to our{' '}
            <Link to="/terms" className="text-[#18181B] font-bold underline hover:text-[#E85D04]">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-[#18181B] font-bold underline hover:text-[#E85D04]">
              Privacy Policy
            </Link>{' '}
            (DPDP Act 2023).
          </p>
        </div>
      }
    >
      {showActiveSessionCard && savedCustomer ? (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F0EA] border border-[#CBE0D2] px-2.5 py-1 text-[11px] font-bold text-[#2F4B37]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#3E5845]" />
              <span>Active Session</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-tight">
              Welcome back, {savedCustomer.name?.split(' ')[0] || 'Customer'}
            </h1>
            <p className="text-xs text-[#747878]">
              Signed in with +91 {activeMobile}
            </p>
          </div>

          <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FFF4EC] border border-[#F7DEC9] text-[#E85D04] font-black text-base flex items-center justify-center shrink-0">
              {(savedCustomer.name || 'C').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-black text-[#18181B] truncate">
                {savedCustomer.name || 'Customer'}
              </div>
              <div className="text-xs font-semibold text-[#747878]">+91 {activeMobile}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <Link
              to={returnTo}
              state={routeState?.nextState}
              className="w-full h-12 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors no-underline"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <button
              type="button"
              onClick={() => {
                logoutCustomer();
                showToast('Signed out.', 'info');
              }}
              className="w-full h-10 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-red-100 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="md:hidden inline-flex items-center gap-1.5 text-xs font-black text-[#E85D04]">
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>MenzaOrder</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#18181B] tracking-tight">
              Sign in with mobile
            </h1>
            <p className="text-xs sm:text-sm text-[#747878] leading-relaxed">{reason}</p>
          </div>

          <form onSubmit={handleSendOtp} className="space-y-5">
            <div>
              <label htmlFor="signin-mobile" className="block text-xs font-bold text-[#3F3F46] mb-2">
                Mobile Number *
              </label>
              <div className="flex items-center h-13 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] focus-within:border-[#E85D04] focus-within:ring-2 focus-within:ring-[#E85D04]/10 focus-within:bg-white overflow-hidden transition-all">
                <span className="px-4 h-full flex items-center gap-1.5 border-r border-[#E0DDD8] text-xs font-extrabold text-[#3F3F46] bg-[#F3EEE6]/70 select-none">
                  🇮🇳 +91
                </span>
                <input
                  id="signin-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  autoFocus={!savedCustomer}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                    if (error) setError(null);
                  }}
                  placeholder="Enter 10-digit mobile number"
                  className="flex-1 h-full bg-transparent px-4 text-base sm:text-sm font-bold tracking-wide text-[#18181B] placeholder:text-[#9CA3AF] placeholder:font-normal focus:outline-none tabular-nums"
                />
                {isPhoneValid && (
                  <CheckCircle2 className="w-5 h-5 text-[#3E5845] mr-3.5 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-[#747878] mt-1.5">
                We&apos;ll send a verification code via SMS to confirm it&apos;s you.
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !isPhoneValid}
              className="w-full h-12 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#E85D04]/20 cursor-pointer disabled:opacity-50 transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Sending Verification Code...</span>
                </>
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>
          </form>
        </div>
      )}
    </AuthShell>
  );
}
