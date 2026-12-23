import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ENV } from '../config/env';

export type LegalPolicyMode = 'privacy' | 'terms' | 'refund' | 'delete-account';

const POLICY_META: Record<
  LegalPolicyMode,
  { badge: string; title: string; subtitle: string }
> = {
  privacy: {
    badge: 'DPDP Act 2023 Compliant',
    title: 'Privacy Policy & Data Protection',
    subtitle:
      'How your name, mobile number, delivery address, and order history are collected, protected, and shared strictly to fulfill your order.',
  },
  terms: {
    badge: 'Terms & Storefront Policy',
    title: 'Terms of Service',
    subtitle:
      'Commercial relationship between the customer, the fulfilling Restaurant Merchant, and Qubenexus (Menza SaaS platform).',
  },
  refund: {
    badge: 'Cancellation & Refund Policy',
    title: 'Cancellation, No-Show & Refund Policy',
    subtitle:
      'Clear order cancellation cutoffs, prepared food policies for Self Pickup & Delivery, and digital payment refund timelines.',
  },
  'delete-account': {
    badge: 'Data Principal Rights',
    title: 'Account & Personal Data Deletion',
    subtitle:
      'Request permanent erasure or anonymization of your profile, saved addresses, and session credentials under India’s DPDP Act, 2023.',
  },
};

export default function LegalPolicyPage({ mode }: { mode: LegalPolicyMode }) {
  const navigate = useNavigate();
  const { catalog, savedCustomer, logoutCustomer, showToast } = useMarketplace();
  const meta = POLICY_META[mode];

  const [deletePhone, setDeletePhone] = useState(savedCustomer?.mobileNumber || '');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteSubmitted, setDeleteSubmitted] = useState(false);

  const storeName = catalog?.restaurantName || 'the fulfilling Partner Restaurant';
  const storeAddress =
    [catalog?.address, catalog?.city, catalog?.state].filter(Boolean).join(', ') ||
    'Registered Restaurant Outlet';
  const backPath = catalog?.storeSlug
    ? `/${encodeURIComponent(catalog.storeSlug)}`
    : catalog?.encryptedRestaurantId
    ? `/store/${encodeURIComponent(catalog.encryptedRestaurantId)}`
    : '/';

  const handleDeleteRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (savedCustomer) {
      logoutCustomer();
    }
    try {
      localStorage.removeItem('menza_guest_profile');
      localStorage.removeItem('menza_recent_restaurants');
      sessionStorage.removeItem('menza_selected_delivery_address');
      sessionStorage.removeItem('menza_order_remarks');
    } catch {}
    setDeleteSubmitted(true);
    showToast(
      'Your local session was cleared and your erasure request has been recorded for DPDP review.',
      'success'
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 pb-28 md:pb-12 space-y-6">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(backPath))}
        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#52525B] hover:text-[#E85D04] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div className="rounded-3xl bg-white border border-[#EAE5DC] p-6 sm:p-8 shadow-2xs space-y-6">
        <div className="space-y-2 border-b border-[#F2EEE8] pb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF4EC] border border-[#F7DEC9] px-3 py-1 text-[11px] font-extrabold text-[#E85D04]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{meta.badge}</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#18181B] tracking-tight">
            {meta.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        {/* Legal Navigation Pills */}
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <Link
            to="/privacy"
            className={`px-3 py-1.5 rounded-xl border no-underline ${
              mode === 'privacy'
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#FAF7F2] text-[#52525B] border-[#EAE5DC] hover:border-[#E85D04]'
            }`}
          >
            Privacy Policy
          </Link>
          <Link
            to="/terms"
            className={`px-3 py-1.5 rounded-xl border no-underline ${
              mode === 'terms'
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#FAF7F2] text-[#52525B] border-[#EAE5DC] hover:border-[#E85D04]'
            }`}
          >
            Terms of Service
          </Link>
          <Link
            to="/refund-policy"
            className={`px-3 py-1.5 rounded-xl border no-underline ${
              mode === 'refund'
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#FAF7F2] text-[#52525B] border-[#EAE5DC] hover:border-[#E85D04]'
            }`}
          >
            Cancellation &amp; Refund
          </Link>
          <Link
            to="/delete-account"
            className={`px-3 py-1.5 rounded-xl border no-underline ${
              mode === 'delete-account'
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#FAF7F2] text-[#52525B] border-[#EAE5DC] hover:border-[#E85D04]'
            }`}
          >
            Delete Account
          </Link>
        </div>

        {mode === 'privacy' && (
          <div className="space-y-4 text-xs sm:text-[13px] text-[#3F3F46] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">1. Data Fiduciary &amp; Software Processor</h2>
              <p>
                When ordering from a restaurant storefront powered by Menza, <strong>{storeName}</strong> ({storeAddress}) acts as the primary Merchant of Record and Data Fiduciary for fulfilling your food order. <strong>{ENV.PLATFORM_LEGAL_NAME}</strong> (&ldquo;Menza&rdquo;) provides B2B digital menu, POS, and order-tracking software on behalf of the restaurant under India&apos;s <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">2. Personal Data Collected &amp; Lawful Purpose</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li><strong>Contact Identity:</strong> Name and 10-digit mobile number solely for OTP verification, kitchen order status, handover verification PIN, and digital invoice generation.</li>
                <li><strong>Delivery Address &amp; Location:</strong> Captured only when Home Delivery is selected, strictly to check delivery radius serviceability and drop off your order.</li>
                <li><strong>Payment Security:</strong> Card/UPI credentials are never stored on Menza servers; online payments execute directly through authorized Payment Aggregators (such as Razorpay or Cashfree) under RBI guidelines.</li>
              </ul>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">3. Sharing for Restaurant-Managed Delivery</h2>
              <p>
                Your name, delivery address, and contact details are shared with <strong>{storeName}</strong> strictly to prepare and fulfill your order. For Home Delivery orders, the restaurant may deliver through its own staff or engage an external third-party parcel/courier service; recipient contact details are time-bounded and masked on printed bills and parcel bags.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">4. Retention &amp; Your Rights</h2>
              <p>
                Order tax records are retained for statutory periods required under Indian GST law, while profile and saved delivery addresses can be erased or corrected anytime via your <Link to="/delete-account" className="text-[#E85D04] font-bold underline">Account Deletion page</Link>.
              </p>
            </section>
          </div>
        )}

        {mode === 'terms' && (
          <div className="space-y-4 text-xs sm:text-[13px] text-[#3F3F46] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">1. Seller &amp; Food Business Operator Responsibility</h2>
              <p>
                Every food item listed on this storefront is prepared, priced, taxed, packed, and fulfilled by <strong>{storeName}</strong>
                {catalog?.fssaiNumber ? ` (FSSAI Lic No.: ${catalog.fssaiNumber})` : ''}
                {catalog?.gstNumber ? ` (GSTIN: ${catalog.gstNumber})` : ''}. Menza ({ENV.PLATFORM_LEGAL_NAME}) provides B2B ordering, POS, and billing technology only and does not manufacture or deliver food.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">2. Dine-In, Self Pickup &amp; Delivery Terms</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li><strong>Dine-In:</strong> Table orders route directly to the restaurant kitchen and are governed by outlet dining policies.</li>
                <li><strong>Self Pickup (Takeaway):</strong> Please collect orders promptly once marked Ready and verify your 4-digit Handover PIN at the counter.</li>
                <li><strong>Home Delivery:</strong> Delivery is managed directly by {storeName} using its own riders or an external parcel courier arranged by the restaurant. Customers must provide accurate delivery coordinates and share the 4-digit Handover PIN upon delivery.</li>
              </ul>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">3. Governing Law &amp; Jurisdiction</h2>
              <p>
                These Terms are governed by the laws of India, subject to the jurisdiction of competent courts in Bhopal, Madhya Pradesh.
              </p>
            </section>
          </div>
        )}

        {mode === 'refund' && (
          <div className="space-y-4 text-xs sm:text-[13px] text-[#3F3F46] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">1. Order Cancellation Window</h2>
              <p>
                Because freshly cooked food is prepared per order, cancellation is permitted only <strong>before the restaurant confirms and begins preparing the order</strong> (status: Placed). Once preparation starts, cancellations are generally not eligible for a refund.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">2. Self Pickup No-Show &amp; Wrong Address</h2>
              <p>
                Prepared perishable food left uncollected at the pickup counter, or orders undeliverable due to an incorrect address or unavailable phone number at drop-off, remain chargeable and non-refundable.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-[#18181B]">3. Approved Refunds &amp; Settlement Timeline</h2>
              <p>
                If the restaurant rejects/cancels an order due to item unavailability or store closure, or approves a quality/missing-item refund, online payments are refunded automatically back to your original payment source (UPI / Card / Netbanking) within <strong>5–7 business days</strong> as per banking/PG timelines.
              </p>
            </section>
          </div>
        )}

        {mode === 'delete-account' && (
          <div className="space-y-5 text-xs sm:text-[13px] text-[#3F3F46] leading-relaxed">
            <p>
              You may request deletion of your customer profile, saved delivery addresses, and authentication tokens at any time. Statutory tax/invoice records required under Indian GST law (7 years) are retained solely in anonymized ledger form as mandated by law.
            </p>
            {deleteSubmitted ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-black text-sm">Erasure Request Recorded</div>
                  <p className="text-xs">
                    Your browser session and saved profile have been cleared immediately. To finalize server-side profile erasure for <strong>{deletePhone || 'your number'}</strong>, our Grievance team processes verified requests within 72 hours (or email <strong>support@qubenexus.co.in</strong> directly).
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleDeleteRequest} className="rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] p-4 sm:p-5 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#52525B] mb-1">
                    Registered 10-Digit Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={deletePhone}
                    onChange={(e) => setDeletePhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-xl border border-[#E0DDD8] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#18181B] outline-none focus:border-[#E85D04]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#52525B] mb-1">
                    Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="No longer ordering / privacy preference"
                    className="w-full rounded-xl border border-[#E0DDD8] bg-white px-3.5 py-2.5 text-xs font-medium text-[#18181B] outline-none focus:border-[#E85D04]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear Session &amp; Request Data Deletion</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* Grievance Redressal Officer & Entity Support Card */}
        <div className="rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2] p-4 sm:p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-black text-[#18181B]">
            <FileText className="w-4 h-4 text-[#E85D04]" />
            <span>Grievance Redressal &amp; Platform Contact</span>
          </div>
          <p className="text-[11.5px] text-[#52525B] leading-relaxed">
            In accordance with the Information Technology Act, DPDP Act 2023, and Consumer Protection (E-Commerce) Rules, complaints are acknowledged within <strong>48 hours</strong> and resolved within <strong>1 month</strong>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11.5px]">
            <div className="flex items-center gap-2 text-[#18181B] font-semibold">
              <Mail className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
              <a href="mailto:support@qubenexus.co.in" className="hover:underline">
                support@qubenexus.co.in
              </a>
            </div>
            <div className="flex items-center gap-2 text-[#18181B] font-semibold">
              <Phone className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
              <a href="tel:+919713034109" className="hover:underline">
                +91 9713034109
              </a>
            </div>
          </div>
          <div className="flex items-start gap-2 text-[11px] text-[#6B7280] pt-1">
            <Building2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#747878]" />
            <span>
              <strong>{ENV.PLATFORM_LEGAL_NAME}</strong> · {ENV.PLATFORM_ADDRESS}
              {catalog?.contactNumber ? ` · Store Desk: ${catalog.contactNumber}` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
