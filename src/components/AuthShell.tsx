import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  MapPin,
  ReceiptText,
  UtensilsCrossed,
} from 'lucide-react';

export interface AuthShellProps {
  backTo: string;
  backLabel?: string;
  backState?: any;
  step?: 1 | 2;
  asideTitle: string;
  asideSubtitle: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const BENEFITS = [
  {
    icon: MapPin,
    title: 'Saved Addresses',
    desc: 'One-tap selection on every delivery',
  },
  {
    icon: Clock,
    title: 'Live Order Updates',
    desc: 'Real-time kitchen & arrival alerts',
  },
  {
    icon: ReceiptText,
    title: 'Instant GST Invoices',
    desc: 'Download itemized tax bills anytime',
  },
] as const;

/**
 * Responsive split-panel auth shell shared by SignInPage and VerifyOtpPage:
 * editorial dark charcoal brand showcase on desktop/tablet, focused clean card on mobile.
 */
export default function AuthShell({
  backTo,
  backLabel = 'Back',
  backState,
  step,
  asideTitle,
  asideSubtitle,
  footer,
  children,
}: AuthShellProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-12 pb-28 md:pb-12">
      <div className="rounded-3xl bg-white border border-[#EAE5DC] shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <aside className="hidden md:flex md:col-span-5 bg-[#18181B] text-white p-7 lg:p-8 flex-col justify-between relative overflow-hidden">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E85D04] flex items-center justify-center text-white shadow-xs">
                <UtensilsCrossed className="w-4.5 h-4.5" />
              </div>
              <span className="text-base font-black tracking-tight">
                Menza<span className="text-[#FF6B3D]">Order</span>
              </span>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl lg:text-2xl font-black leading-snug tracking-tight">
                {asideTitle}
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">{asideSubtitle}</p>
            </div>
          </div>

          <ul className="space-y-3.5 pt-8 text-xs">
            {BENEFITS.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-white/10 text-[#FF6B3D] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">{title}</div>
                  <div className="text-[11px] text-zinc-400">{desc}</div>
                </div>
              </li>
            ))}
          </ul>
        </aside>

        <div className="md:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              to={backTo}
              state={backState}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#52525B] hover:text-[#E85D04] transition-colors no-underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </Link>

            {step && (
              <div className="flex items-center gap-1.5" aria-label={`Step ${step} of 2`}>
                <span
                  className={`h-1.5 w-7 rounded-full ${
                    step === 1 ? 'bg-[#E85D04]' : 'bg-[#3E5845]'
                  }`}
                />
                <span
                  className={`h-1.5 rounded-full ${
                    step === 2 ? 'w-7 bg-[#E85D04]' : 'w-4 bg-[#EAE5DC]'
                  }`}
                />
                <span className="text-[11px] font-bold text-[#747878] ml-1">{step} / 2</span>
              </div>
            )}
          </div>

          <div className="space-y-6 my-auto">{children}</div>

          {footer ? <div>{footer}</div> : <div />}
        </div>
      </div>
    </div>
  );
}
