import { useEffect, useRef, useState } from 'react';
import {
  PlaceSuggestionItem,
  resolveGooglePlaceSuggestion,
  searchPlacesGoogle,
} from '../services/googleMaps';
import { searchOsmPlaces } from '@shared/locationUtils';

export interface UnifiedPlaceResult {
  id: string;
  displayName: string;
  shortLabel: string;
  lat?: number;
  lng?: number;
  city?: string;
  googleItem?: PlaceSuggestionItem;
}

/**
 * Shared debounced place search hook using Google Places/Geocoder when available,
 * automatically falling back to free OpenStreetMap Nominatim search.
 */
export function usePlaceSearch(
  googleBundle?: { places?: any; geocoding?: any } | null,
  locationBias?: { lat: number; lng: number } | null
) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UnifiedPlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionTokenRef = useRef<any>(null);
  const locationBiasRef = useRef(locationBias);
  locationBiasRef.current = locationBias;

  const getOrCreateSessionToken = () => {
    if (sessionTokenRef.current) return sessionTokenRef.current;
    const TokenCtor = googleBundle?.places?.AutocompleteSessionToken;
    if (TokenCtor) {
      sessionTokenRef.current = new TokenCtor();
    }
    return sessionTokenRef.current;
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (trimmed.length < 2) {
      if (abortRef.current) abortRef.current.abort();
      sessionTokenRef.current = null;
      setResults([]);
      setSearching(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);

      try {
        let mapped: UnifiedPlaceResult[] = [];
        if (googleBundle?.places || googleBundle?.geocoding) {
          const gItems = await searchPlacesGoogle(
            googleBundle?.places || null,
            googleBundle?.geocoding || null,
            trimmed,
            {
              sessionToken: getOrCreateSessionToken(),
              regionCodes: ['in'],
              locationBias: locationBiasRef.current,
            }
          );
          mapped = gItems.map((it) => ({
            id: it.id,
            displayName: it.displayName,
            shortLabel: it.label || it.displayName.split(',')[0] || it.displayName,
            lat: it.lat,
            lng: it.lng,
            city: it.city,
            googleItem: it,
          }));
        }

        if (mapped.length === 0) {
          const osmItems = await searchOsmPlaces(trimmed, controller.signal);
          mapped = osmItems.map((it) => ({
            id: it.placeId,
            displayName: it.displayName,
            shortLabel: it.shortLabel,
            lat: it.latitude,
            lng: it.longitude,
          }));
        }

        if (!controller.signal.aborted) {
          setResults(mapped);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 320);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, googleBundle?.places, googleBundle?.geocoding]);

  const pickResult = async (
    item: UnifiedPlaceResult
  ): Promise<{ lat: number; lng: number; label: string; city?: string } | null> => {
    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      return {
        lat: item.lat,
        lng: item.lng,
        label: item.shortLabel || item.displayName,
        city: item.city,
      };
    }
    if (item.googleItem) {
      const resolved = await resolveGooglePlaceSuggestion(item.googleItem);
      // Session is concluded once Place Details (fetchFields) completes
      sessionTokenRef.current = null;
      if (resolved) return resolved;
    }
    sessionTokenRef.current = null;
    return null;
  };

  const clear = () => {
    sessionTokenRef.current = null;
    setQuery('');
    setResults([]);
    setSearching(false);
  };

  return { query, setQuery, results, searching, pickResult, clear };
}
