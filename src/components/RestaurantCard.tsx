import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bike,
  Clock,
  MapPin,
  ShoppingBag,
  Star,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import * as api from '../services/api';
import { NearbyRestaurantCard } from '../types';

export function cleanImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  return api.getOriginalImageUrl(url);
}

function getRestaurantInitials(name?: string | null): string {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'MZ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function DietaryIndicator({ dietaryType }: { dietaryType?: string | null }) {
  const lower = String(dietaryType || '').toLowerCase();
  const isPureVeg =
    lower === 'veg' ||
    lower === 'pureveg' ||
    lower === 'pure veg' ||
    lower === 'pure_veg' ||
    lower === 'vegetarian';
  const isNonVeg =
    lower === 'nonveg' ||
    lower === 'non-veg' ||
    lower === 'non veg' ||
    lower === 'non_veg';

  if (isPureVeg) {
    return (
      <span
        title="Pure Veg Kitchen"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700 shrink-0"
      >
        <span className="w-2.5 h-2.5 rounded-[3px] border-[1.5px] border-emerald-600 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        </span>
        Pure Veg
      </span>
    );
  }

  if (isNonVeg) {
    return (
      <span
        title="Non-Veg Kitchen"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[10px] font-extrabold text-red-700 shrink-0"
      >
        <span className="w-2.5 h-2.5 rounded-[3px] border-[1.5px] border-red-600 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
        </span>
        Non-Veg
      </span>
    );
  }

  return (
    <span
      title="Serves Veg & Non-Veg"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FAF7F2] border border-[#E0DDD8] text-[10px] font-bold text-[#747878] shrink-0"
    >
      <span className="w-2 h-2 rounded-full bg-emerald-600" />
      <span className="w-2 h-2 rounded-full bg-red-500" />
    </span>
  );
}

export interface RestaurantCardProps {
  restaurant: NearbyRestaurantCard;
  index?: number;
  onSelect: (encId: string) => void;
}

/**
 * Shared editorial restaurant card used across Home discovery and Search results.
 * Displays authentic store photography when present, or a neutral branded Menza fallback
 * (never unrelated temporary stock photography).
 */
export default function RestaurantCard({ restaurant: rest, onSelect }: RestaurantCardProps) {
  const encId = rest.encryptedRestaurantId || String(rest.restaurantId || '');
  const anyRest = rest as NearbyRestaurantCard & {
    BannerImageUrl?: string | null;
    LogoUrl?: string | null;
    imageUrl?: string | null;
    ImageUrl?: string | null;
    bannerUrl?: string | null;
    storeImageUrl?: string | null;
  };

  const imageCandidates = useMemo(() => {
    const raw = [
      rest.bannerImageUrl,
      anyRest.BannerImageUrl,
      anyRest.imageUrl,
      anyRest.ImageUrl,
      anyRest.bannerUrl,
      anyRest.storeImageUrl,
      rest.logoUrl,
      anyRest.LogoUrl,
    ];
    const unique: string[] = [];
    for (const candidate of raw) {
      const cleaned = cleanImageUrl(candidate);
      if (cleaned && !unique.includes(cleaned)) {
        unique.push(cleaned);
      }
    }
    return unique;
  }, [
    rest.bannerImageUrl,
    anyRest.BannerImageUrl,
    anyRest.imageUrl,
    anyRest.ImageUrl,
    anyRest.bannerUrl,
    anyRest.storeImageUrl,
    rest.logoUrl,
    anyRest.LogoUrl,
  ]);

  const candidateKey = imageCandidates.join('|');
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidateKey]);

  const authenticImgSrc = imageCandidates[candidateIdx] || '';
  const showAuthenticPhoto = Boolean(authenticImgSrc);

  const isOpen = rest.isOpen !== false;
  const hasDist = typeof rest.distanceKm === 'number' && !isNaN(rest.distanceKm);
  const cuisinesText =
    Array.isArray(rest.cuisines) && rest.cuisines.length > 0
      ? rest.cuisines.slice(0, 3).join(' · ')
      : rest.city || 'Restaurant Kitchen';
  const prepMins = rest.avgPrepTimeMinutes || 20;

  const deliveryHeadline = !rest.isDeliveryEnabled
    ? null
    : hasDist && rest.isWithinDeliveryRadius === false
    ? `Beyond ${rest.deliveryRadiusKm || 5} km delivery zone`
    : Number(rest.deliveryFee || 0) > 0
    ? rest.freeDeliveryAbove
      ? `Delivery ₹${rest.deliveryFee} · Free above ₹${rest.freeDeliveryAbove}`
      : `Delivery ₹${rest.deliveryFee}`
    : 'Free Delivery';

  return (
    <button
      type="button"
      onClick={() => onSelect(encId)}
      className="group text-left bg-white rounded-[22px] border border-[#E0DDD8] overflow-hidden shadow-[0_2px_10px_-3px_rgba(25,23,21,0.05)] hover:shadow-[0_18px_38px_-14px_rgba(25,23,21,0.16)] hover:border-[#E85D04]/45 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer flex flex-col h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D04]"
    >
      {/* Visual Header: Authentic Banner OR Warm Editorial Monogram Plate */}
      <div className="relative aspect-[16/9] sm:aspect-[16/10] w-full bg-[#F3EFE8] overflow-hidden shrink-0 border-b border-[#EFECE6]">
        {showAuthenticPhoto ? (
          <>
            <img
              src={authenticImgSrc}
              alt={rest.restaurantName}
              loading="lazy"
              decoding="async"
              onError={() => setCandidateIdx((idx) => idx + 1)}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#191715]/85 via-[#191715]/15 to-transparent pointer-events-none" />
          </>
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#FFF5EF] via-[#FAF4EB] to-[#F1E7D8] flex flex-col items-center justify-center gap-2 px-4">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#E5DDD2] shadow-xs flex items-center justify-center relative">
              <UtensilsCrossed className="w-5 h-5 text-[#E85D04]" />
              <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-md bg-[#191715] text-white text-[9px] font-black tracking-wider">
                {getRestaurantInitials(rest.restaurantName)}
              </span>
            </div>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#747878]">
              Menza Verified Kitchen
            </span>
          </div>
        )}

        {/* Top-Left Status Badge (Prominent only when Closed or as subtle Open dot) */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wide uppercase ${
              isOpen
                ? 'bg-[#191715]/75 backdrop-blur-md text-white border border-white/15'
                : 'bg-stone-900/95 text-stone-200 border border-white/15'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOpen ? 'bg-emerald-400' : 'bg-stone-400'
              }`}
            />
            {isOpen ? 'Open' : rest.operatingStatus || 'Closed'}
          </span>
        </div>

        {/* Bottom Metadata Bar: High-Contrast Delivery Offer + ETA/Distance Pill */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
          <span
            className={`text-[11px] font-extrabold truncate px-2.5 py-1 rounded-lg ${
              showAuthenticPhoto
                ? 'bg-black/55 backdrop-blur-md text-white border border-white/15'
                : 'bg-white/95 border border-[#E0DDD8] text-[#191715]'
            }`}
          >
            {deliveryHeadline ||
              (rest.isDineInEnabled !== false ? 'Dine-In QR Ready' : 'Counter Pickup')}
          </span>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#191715]/85 backdrop-blur-md text-white text-[10.5px] font-bold shrink-0 border border-white/10">
            <Clock className="w-3 h-3 text-amber-200" />
            <span>
              ~{prepMins}m{hasDist ? ` · ${Number(rest.distanceKm).toFixed(1)} km` : ''}
            </span>
          </span>
        </div>
      </div>

      {/* Crisp Restaurant Body (Rating anchored cleanly right next to Restaurant Name) */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[17px] font-bold text-[#191715] tracking-[-0.015em] leading-snug line-clamp-1 group-hover:text-[#E85D04] transition-colors">
              {rest.restaurantName}
            </h3>
            {Number(rest.ratingAvg || 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-emerald-700 text-white text-[11px] font-black shrink-0 shadow-2xs">
                <span>{Number(rest.ratingAvg).toFixed(1)}</span>
                <Star className="w-2.5 h-2.5 fill-white text-white" />
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[12.5px] font-medium text-[#747878] line-clamp-1">
              {cuisinesText}
            </p>
            <DietaryIndicator dietaryType={rest.dietaryType} />
          </div>

          {(rest.address || rest.city) && (
            <p className="text-[11.5px] text-[#747878]/90 line-clamp-1 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#747878]/70 shrink-0" />
              <span className="truncate">{rest.address || rest.city}</span>
            </p>
          )}
        </div>

        {/* Service Availability & View Menu CTA */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#F0ECE4]">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold min-w-0 truncate">
            {rest.isDineInEnabled !== false && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF4EC] text-[#E85D04]">
                <Utensils className="w-3 h-3" />
                Dine-In
              </span>
            )}
            {rest.isDeliveryEnabled && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${
                  hasDist && rest.isWithinDeliveryRadius === false
                    ? 'bg-stone-100 text-[#747878]'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                <Bike className="w-3 h-3" />
                Delivery
              </span>
            )}
            {rest.isSelfPickupEnabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                <ShoppingBag className="w-3 h-3" />
                Takeaway
              </span>
            )}
          </div>

          <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#191715] group-hover:text-[#E85D04] shrink-0 transition-colors">
            <span>View Menu</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
      </div>
    </button>
  );
}
