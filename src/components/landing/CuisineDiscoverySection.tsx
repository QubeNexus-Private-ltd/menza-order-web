import React from 'react';
import { NearbyCuisineOption } from '../../types';
import { cleanImageUrl } from '../RestaurantCard';

const CUISINE_ARTWORK_RULES: { pattern: RegExp; image: string }[] = [
  { pattern: /(biryani|hyderabadi|dum|pulao)/i, image: '/images/cuisines/biryani.jpg' },
  { pattern: /(pizza|italian|pizzeria|pasta)/i, image: '/images/cuisines/pizza.jpg' },
  { pattern: /(south\s*indian|dosa|idli|uttapam|vada|sambar)/i, image: '/images/cuisines/south-indian.jpg' },
  { pattern: /(north\s*indian|paneer|mughlai|tandoor|punjabi|thali|curry|naan|indian)/i, image: '/images/cuisines/north-indian.jpg' },
  { pattern: /(burger|fast\s*food|sandwich|fries|wrap)/i, image: '/images/cuisines/burgers.jpg' },
  { pattern: /(cafe|coffee|tea|brew|beverage|shake|juice)/i, image: '/images/cuisines/cafe.jpg' },
  { pattern: /(chinese|noodles|manchurian|momos|hakka|asian|thai)/i, image: '/images/cuisines/chinese.jpg' },
  { pattern: /(dessert|sweet|mithai|bakery|cake|ice\s*cream|pastry)/i, image: '/images/cuisines/desserts.jpg' },
];

export function resolveCuisineArtwork(label: string, remoteImageUrl?: string | null): string {
  const matched = CUISINE_ARTWORK_RULES.find((rule) => rule.pattern.test(label));
  if (matched) return matched.image;
  return cleanImageUrl(remoteImageUrl) || '/images/restaurants/default-restaurant-logo.svg';
}

export interface CuisineDiscoverySectionProps {
  availableCuisines: NearbyCuisineOption[];
  loading: boolean;
  searchQuery: string;
  failedImages: Record<string, boolean>;
  onMarkImageFailed: (key: string) => void;
  onSelectCuisine: (queryValue: string) => void;
}

/**
 * Dynamic cuisine discovery carousel powered by nearby restaurants' configured Cuisines.
 */
export default function CuisineDiscoverySection({
  availableCuisines,
  loading,
  searchQuery,
  failedImages,
  onMarkImageFailed,
  onSelectCuisine,
}: CuisineDiscoverySectionProps) {
  if (!loading && availableCuisines.length === 0) {
    return null;
  }

  return (
    <section aria-label="Cuisine discovery" className="flex flex-col gap-4">
      <div className="flex items-end justify-between px-0.5 gap-3">
        <div>
          <span className="hidden sm:block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#E85D04]">
            Curated by Kitchens Nearby
          </span>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#18181B] tracking-[-0.02em] sm:mt-0.5">
            What&apos;s on your mind?
          </h2>
          <p className="hidden sm:block text-xs text-stone-500 mt-0.5">
            Tap a cuisine served by open kitchens around you
          </p>
        </div>

        {searchQuery && (
          <button
            type="button"
            onClick={() => onSelectCuisine('')}
            className="text-xs font-extrabold text-[#E85D04] hover:underline cursor-pointer shrink-0 py-1"
          >
            Clear
          </button>
        )}
      </div>

      {loading && availableCuisines.length === 0 ? (
        <div className="grid grid-flow-col auto-cols-[78px] sm:auto-cols-[96px] lg:grid-cols-8 lg:grid-flow-row gap-3.5 sm:gap-4 overflow-x-auto pb-2 no-scrollbar">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <div className="w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] rounded-full menza-shimmer" />
              <div className="h-3 w-14 rounded menza-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-flow-col auto-cols-[80px] sm:auto-cols-[98px] lg:grid-cols-8 lg:grid-flow-row gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar">
          {availableCuisines.slice(0, 16).map((item) => {
            const queryVal = item.query || item.label;
            const active = searchQuery.trim().toLowerCase() === queryVal.trim().toLowerCase();
            const imgKey = `cuisine-${item.slug || item.label}`;
            const imgSrc = failedImages[imgKey]
              ? '/images/restaurants/default-restaurant-logo.svg'
              : resolveCuisineArtwork(item.label, item.imageUrl);

            return (
              <button
                key={item.slug || item.label}
                type="button"
                title={`${item.label} (${item.storeCount} ${item.storeCount === 1 ? 'kitchen' : 'kitchens'})`}
                onClick={() => onSelectCuisine(active ? '' : queryVal)}
                className="flex flex-col items-center gap-2 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D04] rounded-2xl p-0.5"
              >
                <div
                  className={`w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] rounded-full overflow-hidden transition-all duration-300 bg-[#FAF7F2] ${
                    active
                      ? 'ring-[2.5px] ring-[#E85D04] ring-offset-[3px] ring-offset-[#FAF7F2] shadow-[0_12px_24px_-8px_rgba(232,93,4,0.38)] scale-[1.03]'
                      : 'ring-1 ring-[#E7E1DA] group-hover:ring-[#E85D04]/50 group-hover:-translate-y-1 shadow-[0_4px_14px_-6px_rgba(24,24,27,0.12)]'
                  }`}
                >
                  <img
                    src={imgSrc}
                    alt={item.label}
                    loading="lazy"
                    decoding="async"
                    onError={() => {
                      if (!failedImages[imgKey]) {
                        onMarkImageFailed(imgKey);
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <span
                  className={`text-xs sm:text-[13px] font-bold text-center tracking-tight leading-tight transition-colors line-clamp-1 ${
                    active ? 'text-[#E85D04] font-extrabold' : 'text-[#18181B] group-hover:text-[#E85D04]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
