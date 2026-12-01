import React, { useState } from 'react';
import { Phone, ShieldCheck, User, X, Loader2, LogOut } from 'lucide-react';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CustomerAuthModal({ isOpen, onClose }: CustomerAuthModalProps) {
  const { savedCustomer, setSavedCustomerState, logoutCustomer, showToast } = useMarketplace();
  const [name, setName] = useState(savedCustomer?.name || '');
  const [phone, setPhone] = useState(savedCustomer?.mobileNumber || '');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = api.sanitizeIndianMobile(phone);
    if (!api.isValidIndianMobile(cleanPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.generateCustomerOtp(cleanPhone, name.trim() || 'Guest');
      setOtpSent(true);
      showToast(`OTP sent to +91 ${cleanPhone}`, 'success');
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Unable to send OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = api.sanitizeIndianMobile(phone);
    if (!otp.trim()) {
      setError('Enter the OTP sent to your phone.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const cust = await api.verifyCustomerOtpAndLogin(cleanPhone, otp.trim(), name.trim() || 'Guest');
      setSavedCustomerState(cust || { name: name.trim() || 'Customer', mobileNumber: cleanPhone });
      showToast('Signed in successfully!', 'success');
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Customer sign in"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E7E1DA] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F2EEE8]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFF1EC] flex items-center justify-center text-[#D33401]">
              <User className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#18181B]">
                {savedCustomer ? 'Your Menza Account' : 'Sign in for Faster Checkout'}
              </h3>
              <p className="text-[11px] text-[#747878]">
                Sync saved addresses & past orders across devices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-full text-[#747878] hover:bg-zinc-100"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {savedCustomer ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-[#18181B]">
                    {savedCustomer.name || 'Valued Diner'}
                  </div>
                  <div className="text-xs font-medium text-[#747878]">
                    +91 {savedCustomer.mobileNumber || 'Verified User'}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  logoutCustomer();
                  onClose();
                }}
                className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:bg-red-100 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#3F3F46] mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#747878] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-3 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3F3F46] mb-1">Mobile Number (+91)</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#747878] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-3 py-2.5 text-base sm:text-sm text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin text-white" />}
                <span>Send Verification OTP</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <p className="text-xs text-[#52525B]">
                Enter the verification code sent to <strong>+91 {phone}</strong>
              </p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 4–6 digit OTP"
                className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] px-4 py-3 text-base sm:text-sm font-bold tracking-widest text-center text-[#18181B] focus:border-[#D33401] focus:bg-white focus:outline-none"
              />
              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#E0DDD8] text-xs font-bold text-[#747878] cursor-pointer"
                >
                  Change No.
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin text-white" />}
                  <span>Verify & Sign In</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
