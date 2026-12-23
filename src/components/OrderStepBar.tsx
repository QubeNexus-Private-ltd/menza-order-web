import React from 'react';
import { Link } from 'react-router-dom';
import { Bike, Check, HandCoins, ShoppingCart } from 'lucide-react';

export interface OrderStepBarProps {
  currentStep: 'cart' | 'delivery' | 'checkout';
  isTableOrder?: boolean;
}

/**
 * Connected segmented step pill bar unifying Cart, Delivery, and Pay stages.
 */
export default function OrderStepBar({ currentStep, isTableOrder = false }: OrderStepBarProps) {
  const steps = isTableOrder
    ? [
        { id: 'cart' as const, label: 'Cart', to: '/cart', icon: ShoppingCart },
        { id: 'checkout' as const, label: 'Pay', to: '/checkout', icon: HandCoins },
      ]
    : [
        { id: 'cart' as const, label: 'Cart', to: '/cart', icon: ShoppingCart },
        { id: 'delivery' as const, label: 'Delivery', to: '/delivery', icon: Bike },
        { id: 'checkout' as const, label: 'Pay', to: '/checkout', icon: HandCoins },
      ];

  const activeIdx = steps.findIndex((s) => s.id === currentStep);

  return (
    <nav
      aria-label="Checkout progress"
      className={`w-full md:w-auto md:min-w-[340px] rounded-2xl bg-white border border-[#EAE4DC] p-1 shadow-2xs grid ${
        steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
      } gap-1 text-xs font-extrabold`}
    >
      {steps.map((step, idx) => {
        const isDone = idx < activeIdx;
        const isCurrent = idx === activeIdx;
        const Icon = step.icon;

        if (isDone) {
          return (
            <Link
              key={step.id}
              to={step.to}
              className="h-9 rounded-xl inline-flex items-center justify-center gap-1.5 px-2.5 text-[#18181B] hover:bg-[#FAF7F2] transition-colors no-underline whitespace-nowrap"
            >
              <Icon className="w-3.5 h-3.5 text-[#3E5845] shrink-0" />
              <span>{step.label}</span>
            </Link>
          );
        }

        if (isCurrent) {
          return (
            <span
              key={step.id}
              className="h-9 rounded-xl inline-flex items-center justify-center gap-1.5 px-2.5 bg-gradient-to-r from-[#FF7A1A] to-[#EA4C08] text-white shadow-xs whitespace-nowrap"
            >
              <Icon className="w-3.5 h-3.5 text-white shrink-0" />
              <span>{step.label}</span>
            </span>
          );
        }

        return (
          <span
            key={step.id}
            className="h-9 rounded-xl inline-flex items-center justify-center gap-1.5 px-2.5 text-[#52525B] whitespace-nowrap"
          >
            <Icon className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            <span>{step.label}</span>
          </span>
        );
      })}
    </nav>
  );
}
