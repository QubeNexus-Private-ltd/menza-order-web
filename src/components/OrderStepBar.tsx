import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

export interface OrderStepBarProps {
  currentStep: 'cart' | 'delivery' | 'checkout';
  isTableOrder?: boolean;
}

/**
 * Shared 2-step (Table Dine-In) or 3-step (Pickup / Delivery) progress indicator
 * unifying Cart, Delivery, and Checkout into one cohesive flow.
 */
export default function OrderStepBar({ currentStep, isTableOrder = false }: OrderStepBarProps) {
  const steps = isTableOrder
    ? [
        { id: 'cart' as const, num: 1, label: 'Cart', to: '/cart' },
        { id: 'checkout' as const, num: 2, label: 'Pay', to: '/checkout' },
      ]
    : [
        { id: 'cart' as const, num: 1, label: 'Cart', to: '/cart' },
        { id: 'delivery' as const, num: 2, label: 'Delivery', to: '/delivery' },
        { id: 'checkout' as const, num: 3, label: 'Pay', to: '/checkout' },
      ];

  const activeIdx = steps.findIndex((s) => s.id === currentStep);

  return (
    <nav aria-label="Checkout progress" className="flex items-center gap-1.5 sm:gap-2 text-xs font-bold">
      {steps.map((step, idx) => {
        const isDone = idx < activeIdx;
        const isCurrent = idx === activeIdx;

        const badge = isDone ? (
          <Link
            to={step.to}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F0EA] border border-[#CBE0D2] text-[#2F4B37] px-2.5 sm:px-3 py-1 sm:py-1.5 whitespace-nowrap hover:border-[#3E5845] no-underline transition-colors"
          >
            <Check className="w-3.5 h-3.5 text-[#3E5845]" />
            <span>{step.label}</span>
          </Link>
        ) : isCurrent ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D33401] text-white px-2.5 sm:px-3 py-1 sm:py-1.5 whitespace-nowrap shadow-2xs">
            <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px] font-black">
              {step.num}
            </span>
            <span>{step.label}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EAE5DC] text-[#747878] px-2.5 sm:px-3 py-1 sm:py-1.5 whitespace-nowrap">
            <span className="w-4 h-4 rounded-full bg-[#FAF7F2] border border-[#E0DDD8] flex items-center justify-center text-[10px] font-black">
              {step.num}
            </span>
            <span>{step.label}</span>
          </span>
        );

        return (
          <React.Fragment key={step.id}>
            {idx > 0 && <span className="text-[#D4CFC7] select-none">—</span>}
            {badge}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
