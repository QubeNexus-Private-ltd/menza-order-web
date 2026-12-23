import ENV from '../config/env';
import { parseNominatimReverseResponse, type ResolvedMapAddress } from '../../shared/locationUtils';

export interface GoogleMapsBundle {
  maps: any;
  core: any;
  marker: any;
  places: any;
  geocoding: any;
  routes: any;
}

export interface PlaceSuggestionItem {
  id: string;
  displayName: string;
  lat?: number;
  lng?: number;
  label?: string;
  city?: string;
  placePrediction?: any;
}

let loadPromise: Promise<GoogleMapsBundle | null> | null = null;
let authFailed = false;
let placesNewBlocked = false;

export function isGoogleMapsConfigured(): boolean {
  return Boolean(ENV.GOOGLE_MAPS_API_KEY) && !authFailed;
}

export function extractLatLng(pos: any): { lat: number; lng: number } | null {
  if (!pos) return null;
  const rawLat = typeof pos.lat === 'function' ? pos.lat() : pos.lat;
  const rawLng = typeof pos.lng === 'function' ? pos.lng() : pos.lng;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function escapePinText(text: string): string {
  return String(text || '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return ch;
    }
  });
}

/**
 * Shared HTML markup for map pins (used by Google AdvancedMarkerElement and Leaflet fallback).
 */
export function buildPinInnerHtml(color: string, label: string, maxLabelWidth = 140): string {
  const safeLabel = escapePinText(label || 'Location');
  return `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;user-select:none;">
      <div style="background:${color};color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.28);margin-bottom:3px;max-width:${maxLabelWidth}px;overflow:hidden;text-overflow:ellipsis;font-family:system-ui,-apple-system,sans-serif;line-height:1.25;">
        ${safeLabel}
      </div>
      <svg width="28" height="34" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 3px 5px rgba(0,0,0,0.32));">
        <path d="M12 0C5.37 0 0 5.37 0 12c0 8.25 12 18 12 18s12-9.75 12-18c0-6.63-5.37-12-12-12z" fill="${color}"/>
        <circle cx="12" cy="11.5" r="4.5" fill="#ffffff"/>
      </svg>
    </div>
  `;
}

export function createGooglePinElement(color: string, label: string, maxLabelWidth = 150): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.cursor = 'grab';
  wrapper.innerHTML = buildPinInnerHtml(color, label, maxLabelWidth);
  return wrapper;
}

export function buildUserPinHtml(label = 'You'): string {
  const safeLabel = escapePinText(label || 'You');
  return `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;user-select:none;">
      <div style="background:#1D4ED8;color:#fff;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 3px 10px rgba(29,78,216,0.32);margin-bottom:3px;max-width:140px;overflow:hidden;text-overflow:ellipsis;font-family:system-ui,-apple-system,sans-serif;line-height:1.25;">
        ${safeLabel}
      </div>
      <div style="width:22px;height:22px;border-radius:999px;background:rgba(37,99,235,0.22);display:flex;align-items:center;justify-content:center;">
        <div style="width:13px;height:13px;border-radius:999px;background:#2563EB;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
      </div>
    </div>
  `;
}

export function createGoogleUserPinElement(label = 'You'): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.cursor = 'grab';
  wrapper.innerHTML = buildUserPinHtml(label);
  return wrapper;
}

function sanitizeSafeImageSrc(url?: string | null): string {
  if (!url || typeof url !== 'string') return '/images/restaurants/default-restaurant-logo.svg';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return escapePinText(trimmed);
  }
  return '/images/restaurants/default-restaurant-logo.svg';
}

export function buildRestaurantPinHtml(
  name: string,
  logoUrl?: string | null,
  isOpen = true,
  isSelected = false
): string {
  const safeName = escapePinText(name || 'Restaurant');
  const safeLogo = sanitizeSafeImageSrc(logoUrl);
  const ringColor = isSelected ? '#E85D04' : isOpen ? '#059669' : '#71717A';
  const badgeBg = isSelected ? '#E85D04' : '#18181B';
  const scaleStyle = isSelected ? 'transform:scale(1.1);' : '';
  return `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;user-select:none;${scaleStyle}">
      <div style="background:${badgeBg};color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.28);margin-bottom:3px;max-width:128px;overflow:hidden;text-overflow:ellipsis;font-family:system-ui,-apple-system,sans-serif;line-height:1.25;">
        ${safeName}
      </div>
      <div style="position:relative;width:36px;height:36px;border-radius:999px;background:#fff;border:2.5px solid ${ringColor};box-shadow:0 3px 10px rgba(0,0,0,0.28);overflow:hidden;display:flex;align-items:center;justify-content:center;">
        <img src="${safeLogo}" alt="${safeName}" onerror="this.onerror=null;this.src='/images/restaurants/default-restaurant-logo.svg';" style="width:100%;height:100%;object-fit:cover;display:block;" />
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${ringColor};margin-top:-1px;"></div>
    </div>
  `;
}

export function createGoogleRestaurantPinElement(
  name: string,
  logoUrl?: string | null,
  isOpen = true,
  isSelected = false
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.cursor = 'pointer';
  wrapper.innerHTML = buildRestaurantPinHtml(name, logoUrl, isOpen, isSelected);
  return wrapper;
}

export function computeHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Loads the Google Maps JS API (v=weekly, loading=async) using google.maps.importLibrary.
 * Returns null when no API key is configured or if loading/authentication fails.
 */
export async function loadGoogleMaps(): Promise<GoogleMapsBundle | null> {
  if (typeof window === 'undefined' || !isGoogleMapsConfigured()) {
    return null;
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise<GoogleMapsBundle | null>((resolve) => {
    const prevAuthFailure = (window as any).gm_authFailure;
    (window as any).gm_authFailure = () => {
      authFailed = true;
      if (typeof prevAuthFailure === 'function') {
        try {
          prevAuthFailure();
        } catch {}
      }
      resolve(null);
    };

    const importAllLibraries = async () => {
      try {
        const gMaps = (window as any).google?.maps;
        if (!gMaps || typeof gMaps.importLibrary !== 'function') {
          resolve(null);
          return;
        }
        const [maps, core, marker, places, geocoding, routes] = await Promise.all([
          gMaps.importLibrary('maps'),
          gMaps.importLibrary('core').catch(() => ({})),
          gMaps.importLibrary('marker').catch(() => ({})),
          gMaps.importLibrary('places').catch(() => ({})),
          gMaps.importLibrary('geocoding').catch(() => ({})),
          gMaps.importLibrary('routes').catch(() => ({})),
        ]);
        if (authFailed) {
          resolve(null);
          return;
        }
        resolve({ maps, core, marker, places, geocoding, routes });
      } catch {
        resolve(null);
      }
    };

    // Reuse if Google Maps bootstrap is already present
    if ((window as any).google?.maps?.importLibrary) {
      void importAllLibraries();
      return;
    }

    const existingScript = document.querySelector('script[data-menza-google-maps="true"]') as HTMLScriptElement | null;
    if (existingScript) {
      const waitTimer = window.setInterval(() => {
        if (authFailed) {
          window.clearInterval(waitTimer);
          resolve(null);
        } else if ((window as any).google?.maps?.importLibrary) {
          window.clearInterval(waitTimer);
          void importAllLibraries();
        }
      }, 100);
      window.setTimeout(() => {
        window.clearInterval(waitTimer);
        if (!(window as any).google?.maps?.importLibrary) {
          resolve(null);
        }
      }, 9000);
      return;
    }

    const callbackName = '__menzaInitGoogleMaps';
    const timeoutId = window.setTimeout(() => {
      if (!(window as any).google?.maps?.importLibrary) {
        resolve(null);
      }
    }, 9000);

    (window as any)[callbackName] = () => {
      window.clearTimeout(timeoutId);
      void importAllLibraries();
    };

    const script = document.createElement('script');
    script.dataset.menzaGoogleMaps = 'true';
    script.async = true;
    script.defer = true;
    const params = new URLSearchParams({
      key: ENV.GOOGLE_MAPS_API_KEY,
      v: 'weekly',
      loading: 'async',
      libraries: 'maps,marker,places,geocoding,routes',
      callback: callbackName,
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      resolve(null);
    };
    document.head.appendChild(script);
  }).then((bundle) => {
    if (!bundle) {
      loadPromise = null;
    }
    return bundle;
  });

  return loadPromise;
}

export function formatGoogleAddressComponents(
  components: any[] | undefined,
  fallbackDisplay?: string
): { label: string; city: string; state: string; pincode: string } {
  const list = Array.isArray(components) ? components : [];
  const getComp = (types: string[]) => {
    const match = list.find((c) => Array.isArray(c?.types) && types.some((t) => c.types.includes(t)));
    return match?.longText || match?.long_name || '';
  };

  const city =
    getComp(['locality']) ||
    getComp(['postal_town']) ||
    getComp(['administrative_area_level_2']) ||
    getComp(['administrative_area_level_1']);

  const state = getComp(['administrative_area_level_1']);
  const pincode = getComp(['postal_code']);

  const area =
    getComp(['sublocality_level_1', 'sublocality']) ||
    getComp(['neighborhood']);

  if (area && city && area.toLowerCase() !== city.toLowerCase()) {
    return { label: `${area}, ${city}`, city, state, pincode };
  }
  if (city) {
    return { label: city, city, state, pincode };
  }
  if (fallbackDisplay) {
    const firstPart = fallbackDisplay.split(',')[0]?.trim();
    if (firstPart) return { label: firstPart, city: firstPart, state, pincode };
  }
  return { label: 'Pinned Map Area', city: '', state, pincode };
}

export async function reverseGeocodeGoogle(
  geocodingLib: any,
  lat: number,
  lng: number
): Promise<{
  label: string;
  city: string;
  state: string;
  pincode: string;
  formattedAddress?: string;
} | null> {
  try {
    const GeocoderCtor = geocodingLib?.Geocoder || (window as any).google?.maps?.Geocoder;
    if (!GeocoderCtor) return null;
    const geocoder = new GeocoderCtor();
    const res = await geocoder.geocode({ location: { lat, lng } });
    const top = Array.isArray(res?.results) ? res.results[0] : null;
    if (!top) return null;
    const { label, city, state, pincode } = formatGoogleAddressComponents(
      top.address_components,
      top.formatted_address
    );
    return { label, city, state, pincode, formattedAddress: top.formatted_address };
  } catch {
    return null;
  }
}

/**
 * Shared Google-first reverse geocoder with automatic Nominatim fallback.
 * Ensures consistent address/city/state/pincode extraction without duplicating fetch logic.
 */
export async function reverseGeocodeLocation(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<ResolvedMapAddress | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || signal?.aborted) {
    return null;
  }

  if (isGoogleMapsConfigured()) {
    try {
      const bundle = await loadGoogleMaps();
      if (signal?.aborted) return null;
      if (bundle) {
        const gResult = await reverseGeocodeGoogle(bundle.geocoding, lat, lng);
        if (signal?.aborted) return null;
        if (gResult) {
          const primary = gResult.formattedAddress || gResult.label;
          return {
            displayName: primary,
            address: primary,
            city: gResult.city || '',
            state: gResult.state || '',
            pincode: gResult.pincode || '',
          };
        }
      }
    } catch {
      // Fall through to Nominatim fallback
    }
  }

  if (signal?.aborted) return null;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: 'application/json' }, signal }
    );
    if (!res.ok || signal?.aborted) return null;
    return parseNominatimReverseResponse(await res.json());
  } catch {
    return null;
  }
}

export async function searchPlacesGoogle(
  placesLib: any,
  geocodingLib: any,
  query: string,
  options?: {
    sessionToken?: any;
    regionCodes?: string[];
    locationBias?: { lat: number; lng: number } | null;
  }
): Promise<PlaceSuggestionItem[]> {
  const q = query.trim();
  if (!q) return [];

  // 1. Try Places API (New): AutocompleteSuggestion.fetchAutocompleteSuggestions
  if (!placesNewBlocked) {
    try {
      const AutocompleteSuggestion = placesLib?.AutocompleteSuggestion;
      if (AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
        const request: Record<string, any> = {
          input: q,
          includedRegionCodes: options?.regionCodes?.length ? options.regionCodes : ['in'],
        };
        if (options?.sessionToken) {
          request.sessionToken = options.sessionToken;
        }
        const bias = options?.locationBias;
        if (
          bias &&
          Number.isFinite(bias.lat) &&
          Number.isFinite(bias.lng) &&
          (bias.lat !== 0 || bias.lng !== 0)
        ) {
          request.locationBias = {
            center: { lat: bias.lat, lng: bias.lng },
            radius: 50000,
          };
        }
        const response = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        const suggestions = Array.isArray(response?.suggestions) ? response.suggestions : [];
        const mapped = suggestions
          .filter((s: any) => s?.placePrediction)
          .slice(0, 5)
          .map((s: any, idx: number) => ({
            id: s.placePrediction.placeId || `gp-${idx}-${Date.now()}`,
            displayName: s.placePrediction.text?.text || s.placePrediction.mainText?.text || q,
            placePrediction: s.placePrediction,
          }));
        if (mapped.length > 0) {
          return mapped;
        }
      }
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (
        msg.includes('403') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('not authorized') ||
        msg.includes('has not been used') ||
        msg.includes('API key')
      ) {
        placesNewBlocked = true;
      }
      // Fallback to Geocoder if Places API (New) is not enabled/authorized for this key
    }
  }

  // 2. Fallback to Google Geocoding API
  try {
    const GeocoderCtor = geocodingLib?.Geocoder || (window as any).google?.maps?.Geocoder;
    if (!GeocoderCtor) return [];
    const geocoder = new GeocoderCtor();
    const res = await geocoder.geocode({ address: q, region: 'IN' });
    const results = Array.isArray(res?.results) ? res.results : [];
    return results.slice(0, 5).reduce((acc: PlaceSuggestionItem[], item: any, idx: number) => {
      const pos = extractLatLng(item?.geometry?.location);
      if (!pos) return acc;
      const { label, city } = formatGoogleAddressComponents(item.address_components, item.formatted_address);
      acc.push({
        id: item.place_id || `gc-${idx}-${Date.now()}`,
        displayName: item.formatted_address || label,
        lat: pos.lat,
        lng: pos.lng,
        label,
        city,
      });
      return acc;
    }, []);
  } catch {
    return [];
  }
}

export async function resolveGooglePlaceSuggestion(
  item: PlaceSuggestionItem
): Promise<{ lat: number; lng: number; label: string; city: string } | null> {
  if (typeof item.lat === 'number' && typeof item.lng === 'number') {
    return {
      lat: item.lat,
      lng: item.lng,
      label: item.label || item.displayName.split(',')[0]?.trim() || 'Pinned Map Area',
      city: item.city || '',
    };
  }

  if (!item.placePrediction?.toPlace) return null;

  try {
    const place = item.placePrediction.toPlace();
    await place.fetchFields({
      fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
    });
    const pos = extractLatLng(place.location);
    if (!pos) return null;
    const { label, city } = formatGoogleAddressComponents(
      place.addressComponents,
      place.formattedAddress || place.displayName || item.displayName
    );
    return { lat: pos.lat, lng: pos.lng, label, city };
  } catch {
    return null;
  }
}

export interface DrivingRouteResult {
  path: Array<{ lat: number; lng: number }>;
  distanceText: string;
  durationText: string;
}

export async function fetchGoogleDrivingRoute(
  routesLib: any,
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<DrivingRouteResult | null> {
  try {
    const DirectionsServiceCtor =
      routesLib?.DirectionsService || (window as any).google?.maps?.DirectionsService;
    if (!DirectionsServiceCtor) return null;

    const service = new DirectionsServiceCtor();
    const res = await service.route({
      origin,
      destination,
      travelMode: 'DRIVING',
    });

    const route = Array.isArray(res?.routes) ? res.routes[0] : null;
    if (!route) return null;

    const leg = Array.isArray(route.legs) ? route.legs[0] : null;
    const rawPath = Array.isArray(route.overview_path) ? route.overview_path : [];
    const path = rawPath
      .map((pt: any) => extractLatLng(pt))
      .filter((pt: { lat: number; lng: number } | null): pt is { lat: number; lng: number } => Boolean(pt));

    return {
      path,
      distanceText: leg?.distance?.text || '',
      durationText: leg?.duration?.text || '',
    };
  } catch {
    return null;
  }
}
