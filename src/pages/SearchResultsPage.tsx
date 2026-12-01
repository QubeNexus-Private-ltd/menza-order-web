import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Clock, Loader2, MapPin, Search, SlidersHorizontal, Store } from 'lucide-react';
import * as api from '../services/api';
import { NearbyRestaurantCard } from '../types';
import { useMarketplace } from '../context/MarketplaceContext';

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const { customerLocation, catalog, requestAddToCart, loadRestaurantCatalog } = useMarketplace();

  const [query, setQuery] = useState(initialQ);
  const [dietary, setDietary] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [service, setService] = useState<'all' | 'delivery' | 'dinein'>('all');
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
        pageSize: 30,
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
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Facet Filter Sidebar (Amazon/Flipkart-style) */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="rounded-2xl bg-white border border-[#EAE5DC] p-4 space-y-4 shadow-2xs sticky top-28">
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
      <div className="lg:col-span-9 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#18181B]">
              {query.trim() ? `Results for “${query.trim()}”` : 'All Available Restaurants'}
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
              Try a different dish or cuisine keyword, widen your delivery area, or return to Home.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D33401] text-white text-xs font-extrabold"
            >
              <span>Back to Marketplace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {stores.map((rest) => {
              const encId = rest.encryptedRestaurantId || String(rest.restaurantId || '');
              return (
                <button
                  key={encId}
                  type="button"
                  onClick={() => void loadRestaurantCatalog(encId, null, { navigateToStore: true })}
                  className="rounded-2xl bg-white border border-[#EAE5DC] hover:border-[#D33401]/60 hover:shadow-md p-4 text-left flex flex-col justify-between gap-3 transition-all cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#18181B] line-clamp-1">
                        {rest.restaurantName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          rest.isOpen !== false
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {rest.isOpen !== false ? 'Open' : 'Closed'}
                      </span>
                    </div>
                    <p className="text-xs text-[#747878] flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#D33401] shrink-0" />
                      <span>{[rest.address, rest.city].filter(Boolean).join(', ') || 'Direct Ordering'}</span>
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#F2EEE8] flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#52525B]">
                      <Clock className="w-3.5 h-3.5" />
                      {rest.avgPrepTimeMinutes ? `~${rest.avgPrepTimeMinutes} min` : 'Fresh Prep'}
                    </span>
                    <span className="font-extrabold text-[#D33401] inline-flex items-center gap-1">
                      <span>View Menu</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
