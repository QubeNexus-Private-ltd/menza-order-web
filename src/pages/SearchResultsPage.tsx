import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import * as api from '../services/api';
import { NearbyRestaurantCard } from '../types';
import { useMarketplace } from '../context/MarketplaceContext';
import RestaurantCard from '../components/RestaurantCard';

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const { customerLocation, catalog, requestAddToCart, loadRestaurantCatalog } = useMarketplace();

  const [query, setQuery] = useState(initialQ);
  const [dietary, setDietary] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [service, setService] = useState<'all' | 'delivery' | 'dinein' | 'pickup'>('all');
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<NearbyRestaurantCard[]>([]);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getNearbyRestaurants({
        lat: customerLocation?.lat ?? null,
        lng: customerLocation?.lng ?? null,
        radiusKm: 20,
        dietary,
        mode: service,
        q: query.trim(),
        page: 1,
        pageSize: 50,
      })
      .then((res: any) => {
        if (!active) return;
        setStores(Array.isArray(res?.items) ? res.items : []);
      })
      .catch(() => {
        if (active) setStores([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerLocation?.lat, customerLocation?.lng, dietary, service, query]);

  const matchingActiveDishes = React.useMemo(() => {
    if (!catalog?.items || !query.trim()) return [];
    const term = query.trim().toLowerCase();
    return catalog.items.filter(
      (it: any) =>
        String(it.itemName || it.name || '').toLowerCase().includes(term) ||
        String(it.description || '').toLowerCase().includes(term)
    );
  }, [catalog, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-28 md:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Mobile Compact Filter Chip Strip */}
      <div className="lg:hidden space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: 'All Diet' },
              { id: 'veg', label: 'Pure Veg' },
              { id: 'nonveg', label: 'Non-Veg' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDietary(opt.id)}
              className={`px-3 py-1.5 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                dietary === opt.id
                  ? 'bg-[#D33401] text-white border-[#D33401]'
                  : 'bg-white text-[#3F3F46] border-[#E0DDD8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <span className="text-[#D4CFC7] shrink-0">|</span>
          {(
            [
              { id: 'all', label: 'All Modes' },
              { id: 'delivery', label: 'Delivery' },
              { id: 'dinein', label: 'Dine-In' },
              { id: 'pickup', label: 'Takeaway' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setService(opt.id)}
              className={`px-3 py-1.5 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                service === opt.id
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-white text-[#3F3F46] border-[#E0DDD8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
          {(dietary !== 'all' || service !== 'all' || query) && (
            <button
              type="button"
              onClick={() => {
                setDietary('all');
                setService('all');
                setSearchParams({});
              }}
              className="px-3 py-1.5 rounded-full text-xs font-bold text-[#D33401] bg-[#FFF1EC] border border-[#FFD8CB] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Desktop Left Facet Filter Sidebar */}
      <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-24">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#18181B] flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D33401]" />
              <span>Filters</span>
            </h2>
            {(dietary !== 'all' || service !== 'all' || query) && (
              <button
                type="button"
                onClick={() => {
                  setDietary('all');
                  setService('all');
                  setSearchParams({});
                }}
                className="text-xs font-bold text-[#D33401] hover:underline cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#52525B]">Dietary Preference</div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'veg', label: 'Pure Veg' },
                  { id: 'nonveg', label: 'Non-Veg' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDietary(opt.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    dietary === opt.id
                      ? 'bg-[#D33401] text-white border-[#D33401]'
                      : 'bg-[#FAF7F2] text-[#3F3F46] border-[#E0DDD8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#52525B]">Service Mode</div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Modes' },
                  { id: 'delivery', label: 'Delivery' },
                  { id: 'dinein', label: 'Dine-In' },
                  { id: 'pickup', label: 'Takeaway' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setService(opt.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    service === opt.id
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#FAF7F2] text-[#3F3F46] border-[#E0DDD8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Search Results Column */}
      <div className="lg:col-span-9 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#18181B]">
              {query.trim() ? `Results for “${query.trim()}”` : 'Explore All Restaurants'}
            </h1>
            <p className="text-xs text-[#747878]">
              {customerLocation?.label
                ? `Searching near ${customerLocation.label}`
                : 'Showing restaurants across all areas'}
            </p>
          </div>
          {!loading && (
            <span className="text-xs font-bold text-[#52525B]">
              {stores.length} {stores.length === 1 ? 'restaurant' : 'restaurants'}
            </span>
          )}
        </div>

        {/* Inline Refine Search Bar */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#747878] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              setSearchParams(next.trim() ? { q: next } : {}, { replace: true });
            }}
            placeholder="Type restaurant name, biryani, dosa, burger, city..."
            aria-label="Filter search results"
            className="w-full h-11 rounded-2xl border border-[#EAE5DC] bg-white pl-10 pr-10 text-base sm:text-sm font-medium text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#D33401] focus:outline-none shadow-2xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchParams({}, { replace: true });
              }}
              aria-label="Clear search query"
              className="absolute right-3 p-1 rounded-full text-[#747878] hover:text-[#18181B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Matching dishes from the currently opened store (when applicable) */}
        {matchingActiveDishes.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-extrabold text-[#18181B]">
              Matching Dishes in {catalog.restaurantName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {matchingActiveDishes.slice(0, 6).map((item: any) => (
                <div
                  key={item.itemId || item.id}
                  className="rounded-2xl bg-white border border-[#EAE5DC] p-3.5 flex flex-col justify-between gap-2 shadow-2xs"
                >
                  <div>
                    <div className="text-xs font-extrabold text-[#18181B]">
                      {item.itemName || item.name}
                    </div>
                    {item.description && (
                      <p className="text-[11px] text-[#747878] line-clamp-2 mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-black text-[#18181B]">
                      ₹{Number(item.price ?? item.amount ?? 0).toFixed(0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void requestAddToCart(item)}
                      className="px-3 py-1.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Restaurant Results */}
        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center text-[#747878] gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#D33401]" />
            <span className="text-xs font-bold">Searching restaurants...</span>
          </div>
        ) : stores.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#EAE5DC] p-10 text-center space-y-3">
            <Search className="w-8 h-8 text-[#D33401] mx-auto" />
            <h3 className="text-base font-extrabold text-[#18181B]">No restaurants matched</h3>
            <p className="text-xs text-[#747878] max-w-md mx-auto">
              Try a different dish or cuisine keyword, reset active filters, or return to Home.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {(dietary !== 'all' || service !== 'all' || query) && (
                <button
                  type="button"
                  onClick={() => {
                    setDietary('all');
                    setService('all');
                    setSearchParams({});
                  }}
                  className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#18181B] text-xs font-extrabold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D33401] text-white text-xs font-extrabold"
              >
                <span>Back to Marketplace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {stores.map((rest, idx) => (
              <RestaurantCard
                key={rest.encryptedRestaurantId || rest.restaurantId || idx}
                restaurant={rest}
                index={idx}
                onSelect={(encId) =>
                  void loadRestaurantCatalog(encId, null, { navigateToStore: true })
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
