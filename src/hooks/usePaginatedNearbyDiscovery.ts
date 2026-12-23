import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../services/api';
import { NearbyCuisineOption, NearbyDishMatch, NearbyRestaurantCard } from '../types';

export interface NearbyDiscoveryParams {
  lat: number | null;
  lng: number | null;
  radiusKm?: number;
  dietary?: 'all' | 'veg' | 'nonveg';
  mode?: 'all' | 'delivery' | 'dinein' | 'pickup';
  q?: string;
  minRating?: number | null;
  freeDelivery?: boolean;
  maxPrepMinutes?: number | null;
  sortBy?: 'recommended' | 'nearest' | 'rating' | 'fastest';
  pageSize?: number;
  refreshTick?: number;
}

export function usePaginatedNearbyDiscovery({
  lat,
  lng,
  radiusKm = 15,
  dietary = 'all',
  mode = 'all',
  q = '',
  minRating = null,
  freeDelivery = false,
  maxPrepMinutes = null,
  sortBy = 'recommended',
  pageSize = 12,
  refreshTick = 0,
}: NearbyDiscoveryParams) {
  const [restaurants, setRestaurants] = useState<NearbyRestaurantCard[]>([]);
  const [availableCuisines, setAvailableCuisines] = useState<NearbyCuisineOption[]>([]);
  const [matchedDishes, setMatchedDishes] = useState<NearbyDishMatch[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);

  const queryGenerationRef = useRef(0);
  const loadMoreControllerRef = useRef<AbortController | null>(null);

  const effectiveQuery = q.length >= 2 ? q : '';

  useEffect(() => {
    const generation = ++queryGenerationRef.current;
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();

    let active = true;
    setLoading(true);
    setLoadingMore(false);
    setError(false);

    api
      .getNearbyRestaurants({
        lat,
        lng,
        radiusKm,
        dietary,
        mode,
        q: effectiveQuery,
        minRating,
        freeDelivery,
        maxPrepMinutes,
        sortBy,
        page: 1,
        pageSize,
        signal: controller.signal,
        forceRefresh: refreshTick > 0,
      })
      .then((res: any) => {
        if (!active || res?.aborted || generation !== queryGenerationRef.current) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        const cuisines = Array.isArray(res?.availableCuisines) ? res.availableCuisines : [];
        const dishes = Array.isArray(res?.matchedDishes) ? res.matchedDishes : [];
        const nextTotal = Number(res?.totalCount ?? list.length) || 0;
        const nextPages = Number(res?.totalPages ?? Math.ceil(nextTotal / pageSize)) || 0;

        setRestaurants(list);
        setAvailableCuisines(cuisines);
        setMatchedDishes(dishes);
        setPage(Number(res?.page) || 1);
        setTotalCount(nextTotal);
        setTotalPages(nextPages);
        setHasMore(Boolean(res?.hasMore));
      })
      .catch(() => {
        if (!active || generation !== queryGenerationRef.current) return;
        setRestaurants([]);
        setMatchedDishes([]);
        setAvailableCuisines([]);
        setPage(1);
        setTotalCount(0);
        setTotalPages(0);
        setHasMore(false);
        setError(true);
      })
      .finally(() => {
        if (active && generation === queryGenerationRef.current) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    lat,
    lng,
    radiusKm,
    dietary,
    mode,
    effectiveQuery,
    minRating,
    freeDelivery,
    maxPrepMinutes,
    sortBy,
    pageSize,
    refreshTick,
  ]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;

    const generation = queryGenerationRef.current;
    const nextPage = page + 1;
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;

    setLoadingMore(true);
    try {
      const res: any = await api.getNearbyRestaurants({
        lat,
        lng,
        radiusKm,
        dietary,
        mode,
        q: effectiveQuery,
        minRating,
        freeDelivery,
        maxPrepMinutes,
        sortBy,
        page: nextPage,
        pageSize,
        signal: controller.signal,
        forceRefresh: refreshTick > 0,
      });

      if (res?.aborted || generation !== queryGenerationRef.current) return;

      const incoming: NearbyRestaurantCard[] = Array.isArray(res?.items) ? res.items : [];
      setRestaurants((prev) => {
        const seen = new Set(prev.map((item) => item.restaurantId));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.restaurantId)) {
            seen.add(item.restaurantId);
            merged.push(item);
          }
        }
        return merged;
      });

      const nextTotal = Number(res?.totalCount ?? totalCount) || 0;
      const nextPages = Number(res?.totalPages ?? Math.ceil(nextTotal / pageSize)) || 0;
      setPage(Number(res?.page) || nextPage);
      setTotalCount(nextTotal);
      setTotalPages(nextPages);
      setHasMore(Boolean(res?.hasMore));
    } catch {
      // Preserve existing loaded items if loading the next page fails
    } finally {
      if (generation === queryGenerationRef.current) {
        setLoadingMore(false);
      }
    }
  }, [
    loading,
    loadingMore,
    hasMore,
    page,
    lat,
    lng,
    radiusKm,
    dietary,
    mode,
    effectiveQuery,
    minRating,
    freeDelivery,
    maxPrepMinutes,
    sortBy,
    pageSize,
    refreshTick,
    totalCount,
  ]);

  return {
    restaurants,
    availableCuisines,
    matchedDishes,
    page,
    totalCount,
    totalPages,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMore,
  };
}
