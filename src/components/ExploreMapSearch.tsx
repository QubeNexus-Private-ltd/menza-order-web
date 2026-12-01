import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  Loader2,
  ExternalLink,
  ChevronRight,
  Route,
  Layers,
  Maximize2,
  MapPin,
  Search,
} from 'lucide-react';
import ENV from '../config/env';
import * as api from '../services/api';
import { NearbyRestaurantCard } from '../types';
import { usePlaceSearch } from '../hooks/usePlaceSearch';
import {
  buildRestaurantPinHtml,
  buildUserPinHtml,
  computeHaversineKm,
  createGoogleRestaurantPinElement,
  createGoogleUserPinElement,
  DrivingRouteResult,
  extractLatLng,
  fetchGoogleDrivingRoute,
  GoogleMapsBundle,
  loadGoogleMaps,
  reverseGeocodeGoogle,
  searchPlacesGoogle,
} from '../services/googleMaps';

export interface ExploreMapCoords {
  lat: number;
  lng: number;
  label: string;
}

export interface ExploreMapSearchProps {
  coords: ExploreMapCoords | null;
  restaurants: NearbyRestaurantCard[];
  loadingRestaurants: boolean;
  onSelectMapLocation: (loc: { lat: number; lng: number; label: string; city?: string }) => void;
  onSelectRestaurant?: (encryptedRestaurantId: string) => void | Promise<void>;
  onClose: () => void;
}

interface ResolvedRestaurantPin {
  restaurant: NearbyRestaurantCard;
  lat: number;
  lng: number;
}

const DEFAULT_INDIA_CENTER = { lat: 22.9734, lng: 78.6569 };
const DEFAULT_INDIA_ZOOM = 5;
const SEARCH_RADIUS_METERS = 15000;

const VOYAGER_TILE_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

// In-memory caches across map open/close toggles
const restaurantCoordCache = new Map<string, { lat: number; lng: number } | null>();
const addressGeocodeCache = new Map<string, { lat: number; lng: number } | null>();

function createLeafletUserPinIcon(label: string) {
  return L.divIcon({
    className: 'menza-user-map-pin',
    html: `<div style="width:148px;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:none;">${buildUserPinHtml(
      label || 'You'
    )}</div>`,
    iconSize: [148, 48],
    iconAnchor: [74, 37],
  });
}

function createLeafletRestaurantPinIcon(
  name: string,
  logoUrl?: string | null,
  isOpen = true,
  isSelected = false
) {
  return L.divIcon({
    className: 'menza-restaurant-map-pin',
    html: `<div style="width:136px;height:66px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:none;">${buildRestaurantPinHtml(
      name,
      logoUrl,
      isOpen,
      isSelected
    )}</div>`,
    iconSize: [136, 66],
    iconAnchor: [68, 65],
  });
}

function formatShortNominatimLabel(addr: any, fallbackDisplay?: string): { label: string; city: string } {
  const city = addr?.city || addr?.town || addr?.village || addr?.state_district || '';
  const area = addr?.suburb || addr?.neighbourhood || '';
  if (area && city && area.toLowerCase() !== city.toLowerCase()) {
    return { label: `${area}, ${city}`, city };
  }
  if (city) {
    return { label: city, city };
  }
  if (fallbackDisplay) {
    const firstPart = fallbackDisplay.split(',')[0]?.trim();
    if (firstPart) return { label: firstPart, city: firstPart };
  }
  return { label: 'Pinned Map Area', city: '' };
}

function isValidCoordPair(lat: unknown, lng: unknown): boolean {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    (nLat !== 0 || nLng !== 0)
  );
}

/**
 * Full-bleed User-to-Restaurant Map powered by Google Maps JS API (v=weekly,
 * AdvancedMarkerElement, Routes/Directions, Geocoder) with modern vector-style Leaflet fallback.
 */
export default function ExploreMapSearch({
  coords,
  restaurants,
  loadingRestaurants,
  onSelectMapLocation,
  onSelectRestaurant,
  onClose,
}: ExploreMapSearchProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const selectCallbackRef = useRef(onSelectMapLocation);
  const coordsRef = useRef(coords);

  const [engineReady, setEngineReady] = useState<'loading' | 'google' | 'leaflet'>('loading');
  const [mapStyleMode, setMapStyleMode] = useState<'road' | 'satellite'>('road');

  // Google Maps refs
  const googleBundleRef = useRef<GoogleMapsBundle | null>(null);
  const googleMapRef = useRef<any>(null);
  const googleUserMarkerRef = useRef<any>(null);
  const googleCircleRef = useRef<any>(null);
  const googleRestMarkersRef = useRef<Map<string, any>>(new Map());
  const googleLineRef = useRef<any>(null);
  const googleIsAdvancedRef = useRef<boolean>(false);

  // Leaflet fallback refs
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletTileLayerRef = useRef<L.TileLayer | null>(null);
  const leafletUserMarkerRef = useRef<L.Marker | null>(null);
  const leafletCircleRef = useRef<L.Circle | null>(null);
  const leafletRestMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const leafletLineRef = useRef<L.Polyline | null>(null);

  const lastUserCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const directPinMoveRef = useRef(false);
  const hasFittedBoundsRef = useRef(false);
  const reverseReqIdRef = useRef(0);

  const [resolvedPins, setResolvedPins] = useState<ResolvedRestaurantPin[]>([]);
  const [resolvingPins, setResolvingPins] = useState(false);
  const [selectedRestId, setSelectedRestId] = useState<string | null>(null);
  const [drivingRoute, setDrivingRoute] = useState<DrivingRouteResult | null>(null);
  const placeSearch = usePlaceSearch(googleBundleRef.current);

  useEffect(() => {
    selectCallbackRef.current = onSelectMapLocation;
  }, [onSelectMapLocation]);

  useEffect(() => {
    coordsRef.current = coords;
  }, [coords]);

  const reverseGeocodeAndNotify = async (lat: number, lng: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    const reqId = ++reverseReqIdRef.current;

    directPinMoveRef.current = true;
    selectCallbackRef.current({
      lat: roundedLat,
      lng: roundedLng,
      label: `You (${roundedLat.toFixed(2)}, ${roundedLng.toFixed(2)})`,
    });

    if (googleBundleRef.current) {
      const gResult = await reverseGeocodeGoogle(googleBundleRef.current.geocoding, roundedLat, roundedLng);
      if (reqId !== reverseReqIdRef.current) return;
      if (gResult) {
        directPinMoveRef.current = true;
        selectCallbackRef.current({
          lat: roundedLat,
          lng: roundedLng,
          label: gResult.label,
          city: gResult.city,
        });
        return;
      }
    }

    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(roundedLat)}&lon=${encodeURIComponent(roundedLng)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (reqId !== reverseReqIdRef.current) return;
      if (resp.ok) {
        const data = await resp.json();
        if (reqId !== reverseReqIdRef.current) return;
        const { label, city } = formatShortNominatimLabel(data?.address, data?.display_name);
        directPinMoveRef.current = true;
        selectCallbackRef.current({
          lat: roundedLat,
          lng: roundedLng,
          label,
          city,
        });
      }
    } catch {
      // Keep coordinate label when reverse geocoding is unavailable
    }
  };

  // Resolve restaurant coordinates for plotting on the map (read-only profile lookup, cached)
  useEffect(() => {
    if (engineReady === 'loading') return;
    let active = true;

    const resolveAll = async () => {
      if (!Array.isArray(restaurants) || restaurants.length === 0) {
        setResolvedPins([]);
        setResolvingPins(false);
        return;
      }

      setResolvingPins(true);
      const output: ResolvedRestaurantPin[] = [];
      const toLookup: NearbyRestaurantCard[] = [];

      for (const rest of restaurants) {
        const key = String(rest.encryptedRestaurantId || rest.restaurantId || '');
        if (!key) continue;

        if (isValidCoordPair(rest.latitude, rest.longitude)) {
          const pair = { lat: Number(rest.latitude), lng: Number(rest.longitude) };
          restaurantCoordCache.set(key, pair);
          output.push({ restaurant: rest, ...pair });
          continue;
        }

        if (restaurantCoordCache.has(key)) {
          const cached = restaurantCoordCache.get(key);
          if (cached) output.push({ restaurant: rest, ...cached });
          continue;
        }

        toLookup.push(rest);
      }

      if (toLookup.length > 0) {
        const fetched = await Promise.all(
          toLookup.slice(0, 16).map(async (rest) => {
            const key = String(rest.encryptedRestaurantId || rest.restaurantId || '');
            try {
              const profile = await api.getStoreProfile(rest.encryptedRestaurantId, rest.restaurantId);
              if (profile && isValidCoordPair(profile.latitude, profile.longitude)) {
                const pair = { lat: Number(profile.latitude), lng: Number(profile.longitude) };
                restaurantCoordCache.set(key, pair);
                return { restaurant: rest, ...pair };
              }

              // Secondary geocode lookup for stores whose DB latitude/longitude is null
              const queryParts = [rest.address, rest.city].filter(Boolean).join(', ').trim();
              if (queryParts) {
                const normQuery = queryParts.toLowerCase();
                if (addressGeocodeCache.has(normQuery)) {
                  const cachedGeo = addressGeocodeCache.get(normQuery);
                  if (cachedGeo) {
                    restaurantCoordCache.set(key, cachedGeo);
                    return { restaurant: rest, ...cachedGeo };
                  }
                } else if (googleBundleRef.current?.geocoding) {
                  const gMatches = await searchPlacesGoogle(
                    null,
                    googleBundleRef.current.geocoding,
                    queryParts
                  );
                  const first = gMatches[0];
                  if (first && typeof first.lat === 'number' && typeof first.lng === 'number') {
                    const pair = { lat: first.lat, lng: first.lng };
                    addressGeocodeCache.set(normQuery, pair);
                    restaurantCoordCache.set(key, pair);
                    return { restaurant: rest, ...pair };
                  }
                  addressGeocodeCache.set(normQuery, null);
                }
              }

              restaurantCoordCache.set(key, null);
              return null;
            } catch {
              return null;
            }
          })
        );
        for (const item of fetched) {
          if (item) output.push(item);
        }
      }

      if (!active) return;
      setResolvedPins(output);
      setResolvingPins(false);
    };

    void resolveAll();
    return () => {
      active = false;
    };
  }, [restaurants, engineReady]);

  // Clear selected restaurant if filtered out
  useEffect(() => {
    if (!selectedRestId) return;
    const stillExists = resolvedPins.some(
      (p) => String(p.restaurant.encryptedRestaurantId || p.restaurant.restaurantId) === selectedRestId
    );
    if (!stillExists) {
      setSelectedRestId(null);
      setDrivingRoute(null);
    }
  }, [resolvedPins, selectedRestId]);

  const selectedRestaurantPin = useMemo(
    () =>
      selectedRestId
        ? resolvedPins.find(
            (p) =>
              String(p.restaurant.encryptedRestaurantId || p.restaurant.restaurantId) ===
              selectedRestId
          ) || null
        : null,
    [resolvedPins, selectedRestId]
  );

  // Fetch real driving route when Google Maps Routes library is available
  useEffect(() => {
    let active = true;
    if (
      engineReady !== 'google' ||
      !googleBundleRef.current?.routes ||
      !coords ||
      !selectedRestaurantPin
    ) {
      setDrivingRoute(null);
      return;
    }

    void fetchGoogleDrivingRoute(
      googleBundleRef.current.routes,
      { lat: coords.lat, lng: coords.lng },
      { lat: selectedRestaurantPin.lat, lng: selectedRestaurantPin.lng }
    ).then((route) => {
      if (active) setDrivingRoute(route);
    });

    return () => {
      active = false;
    };
  }, [
    engineReady,
    coords?.lat,
    coords?.lng,
    selectedRestaurantPin?.lat,
    selectedRestaurantPin?.lng,
  ]);

  // Initialize map once: Google Maps (v=weekly) if configured, otherwise Voyager Leaflet fallback
  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let leafletTimer: ReturnType<typeof setTimeout> | null = null;

    const initLeafletFallback = () => {
      if (disposed || !mapContainerRef.current || leafletMapRef.current) return;
      const initialCoords = coordsRef.current;
      const initialCenter: [number, number] = initialCoords
        ? [initialCoords.lat, initialCoords.lng]
        : [DEFAULT_INDIA_CENTER.lat, DEFAULT_INDIA_CENTER.lng];
      const initialZoom = initialCoords ? 12 : DEFAULT_INDIA_ZOOM;

      const map = L.map(mapContainerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        zoomControl: false,
        attributionControl: false,
      });

      L.control.zoom({ position: 'topleft' }).addTo(map);

      const tileLayer = L.tileLayer(VOYAGER_TILE_URL, {
        maxZoom: 20,
        subdomains: 'abcd',
      }).addTo(map);

      leafletTileLayerRef.current = tileLayer;

      map.on('click', (e: L.LeafletMouseEvent) => {
        void reverseGeocodeAndNotify(e.latlng.lat, e.latlng.lng);
      });

      leafletMapRef.current = map;
      leafletTimer = setTimeout(() => {
        map.invalidateSize();
      }, 120);

      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(mapContainerRef.current);
      }

      setEngineReady('leaflet');
    };

    const initMap = async () => {
      const bundle = await loadGoogleMaps();
      if (disposed || !mapContainerRef.current) return;

      if (bundle?.maps?.Map) {
        try {
          googleBundleRef.current = bundle;
          const initialCoords = coordsRef.current;
          const map = new bundle.maps.Map(mapContainerRef.current, {
            center: initialCoords
              ? { lat: initialCoords.lat, lng: initialCoords.lng }
              : DEFAULT_INDIA_CENTER,
            zoom: initialCoords ? 12 : DEFAULT_INDIA_ZOOM,
            mapId: ENV.GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
            mapTypeId: 'roadmap',
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            zoomControl: true,
            clickableIcons: false,
            gestureHandling: 'greedy',
          });

          map.addListener('click', (e: any) => {
            const pos = extractLatLng(e?.latLng);
            if (pos) {
              void reverseGeocodeAndNotify(pos.lat, pos.lng);
            }
          });

          googleMapRef.current = map;
          setEngineReady('google');
          return;
        } catch {
          googleBundleRef.current = null;
          googleMapRef.current = null;
        }
      }

      initLeafletFallback();
    };

    void initMap();

    return () => {
      disposed = true;
      if (leafletTimer) clearTimeout(leafletTimer);
      if (resizeObserver) resizeObserver.disconnect();

      if (googleUserMarkerRef.current) {
        if (googleIsAdvancedRef.current) googleUserMarkerRef.current.map = null;
        else googleUserMarkerRef.current.setMap?.(null);
        googleUserMarkerRef.current = null;
      }
      if (googleCircleRef.current) {
        googleCircleRef.current.setMap(null);
        googleCircleRef.current = null;
      }
      if (googleLineRef.current) {
        googleLineRef.current.setMap(null);
        googleLineRef.current = null;
      }
      googleRestMarkersRef.current.forEach((m) => {
        if (googleIsAdvancedRef.current) m.map = null;
        else m.setMap?.(null);
      });
      googleRestMarkersRef.current.clear();
      googleMapRef.current = null;

      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      leafletTileLayerRef.current = null;
      leafletUserMarkerRef.current = null;
      leafletCircleRef.current = null;
      leafletLineRef.current = null;
      leafletRestMarkersRef.current.clear();
    };
  }, []);

  // Switch between Road and Satellite map styles
  useEffect(() => {
    if (engineReady === 'google' && googleMapRef.current) {
      googleMapRef.current.setMapTypeId(mapStyleMode === 'satellite' ? 'hybrid' : 'roadmap');
      return;
    }

    if (engineReady === 'leaflet' && leafletMapRef.current) {
      if (leafletTileLayerRef.current) {
        leafletTileLayerRef.current.remove();
      }
      const nextUrl = mapStyleMode === 'satellite' ? SATELLITE_TILE_URL : VOYAGER_TILE_URL;
      leafletTileLayerRef.current = L.tileLayer(nextUrl, {
        maxZoom: 20,
        ...(mapStyleMode === 'road' ? { subdomains: 'abcd' } : {}),
      }).addTo(leafletMapRef.current);
    }
  }, [engineReady, mapStyleMode]);

  const handleFitAllBounds = useCallback(() => {
    const validUser =
      coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng) ? coords : null;

    if (engineReady === 'google' && googleMapRef.current && googleBundleRef.current) {
      const map = googleMapRef.current;
      const LatLngBoundsCtor =
        googleBundleRef.current.core?.LatLngBounds || (window as any).google?.maps?.LatLngBounds;
      if (!LatLngBoundsCtor) return;

      const bounds = new LatLngBoundsCtor();
      let count = 0;
      if (validUser) {
        bounds.extend({ lat: validUser.lat, lng: validUser.lng });
        count++;
      }
      for (const pin of resolvedPins) {
        bounds.extend({ lat: pin.lat, lng: pin.lng });
        count++;
      }
      if (count === 1) {
        const pt = validUser
          ? { lat: validUser.lat, lng: validUser.lng }
          : { lat: resolvedPins[0].lat, lng: resolvedPins[0].lng };
        map.panTo(pt);
        map.setZoom(13);
      } else if (count > 1) {
        map.fitBounds(bounds, { top: 64, right: 44, bottom: 112, left: 44 });
      }
      return;
    }

    const map = leafletMapRef.current;
    if (!map) return;
    const pts: [number, number][] = [];
    if (validUser) pts.push([validUser.lat, validUser.lng]);
    for (const pin of resolvedPins) pts.push([pin.lat, pin.lng]);

    if (pts.length === 1) {
      map.setView(pts[0], 13, { animate: true });
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [44, 64],
        paddingBottomRight: [44, 112],
        maxZoom: 15,
        animate: true,
      });
    }
  }, [engineReady, coords, resolvedPins]);

  // Focus camera cleanly when user picks a restaurant
  const handleSelectRestaurantPin = useCallback(
    (pin: ResolvedRestaurantPin) => {
      const key = String(pin.restaurant.encryptedRestaurantId || pin.restaurant.restaurantId);
      setSelectedRestId(key);

      const validUser =
        coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng) ? coords : null;

      if (engineReady === 'google' && googleMapRef.current && googleBundleRef.current) {
        const map = googleMapRef.current;
        const LatLngBoundsCtor =
          googleBundleRef.current.core?.LatLngBounds || (window as any).google?.maps?.LatLngBounds;
        if (validUser && LatLngBoundsCtor) {
          const bounds = new LatLngBoundsCtor();
          bounds.extend({ lat: validUser.lat, lng: validUser.lng });
          bounds.extend({ lat: pin.lat, lng: pin.lng });
          map.fitBounds(bounds, { top: 70, right: 50, bottom: 130, left: 50 });
        } else {
          map.panTo({ lat: pin.lat, lng: pin.lng });
          if (Number(map.getZoom() || 10) < 13) map.setZoom(14);
        }
        return;
      }

      const map = leafletMapRef.current;
      if (!map) return;
      if (validUser) {
        map.fitBounds(
          L.latLngBounds([
            [validUser.lat, validUser.lng],
            [pin.lat, pin.lng],
          ]),
          {
            paddingTopLeft: [50, 70],
            paddingBottomRight: [50, 130],
            maxZoom: 15,
            animate: true,
          }
        );
      } else {
        map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 14), { animate: true });
      }
    },
    [engineReady, coords]
  );

  // Sync User Pin, Restaurant Logo Pins, Route Polyline, and Initial Bounds
  useEffect(() => {
    if (engineReady === 'loading') return;

    const validUser =
      coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng) ? coords : null;
    const prevUser = lastUserCoordsRef.current;
    const userMovedExternally =
      Boolean(
        validUser &&
          (!prevUser ||
            Math.abs(prevUser.lat - validUser.lat) > 0.00001 ||
            Math.abs(prevUser.lng - validUser.lng) > 0.00001)
      ) && !directPinMoveRef.current;

    directPinMoveRef.current = false;
    lastUserCoordsRef.current = validUser ? { lat: validUser.lat, lng: validUser.lng } : null;

    // 1. Google Maps Sync
    if (engineReady === 'google' && googleMapRef.current && googleBundleRef.current) {
      const map = googleMapRef.current;
      const bundle = googleBundleRef.current;

      if (!validUser) {
        if (googleUserMarkerRef.current) {
          if (googleIsAdvancedRef.current) googleUserMarkerRef.current.map = null;
          else googleUserMarkerRef.current.setMap?.(null);
          googleUserMarkerRef.current = null;
        }
        if (googleCircleRef.current) {
          googleCircleRef.current.setMap(null);
          googleCircleRef.current = null;
        }
      } else {
        const userPos = { lat: validUser.lat, lng: validUser.lng };
        const userDom = createGoogleUserPinElement(validUser.label || 'You');

        if (!googleUserMarkerRef.current) {
          let marker: any = null;
          const AdvancedMarker = bundle.marker?.AdvancedMarkerElement;
          if (AdvancedMarker) {
            try {
              marker = new AdvancedMarker({
                map,
                position: userPos,
                gmpDraggable: true,
                content: userDom,
                title: validUser.label || 'Your Location',
                zIndex: 999,
              });
              marker.addListener('dragend', () => {
                const pos = extractLatLng(marker.position);
                if (pos) void reverseGeocodeAndNotify(pos.lat, pos.lng);
              });
              googleIsAdvancedRef.current = true;
            } catch {
              marker = null;
            }
          }
          if (!marker && (window as any).google?.maps?.Marker) {
            marker = new (window as any).google.maps.Marker({
              map,
              position: userPos,
              draggable: true,
              title: validUser.label || 'Your Location',
              zIndex: 999,
            });
            marker.addListener('dragend', () => {
              const pos = extractLatLng(marker.getPosition());
              if (pos) void reverseGeocodeAndNotify(pos.lat, pos.lng);
            });
            googleIsAdvancedRef.current = false;
          }
          googleUserMarkerRef.current = marker;
        } else {
          if (googleIsAdvancedRef.current) {
            googleUserMarkerRef.current.position = userPos;
            googleUserMarkerRef.current.content = userDom;
          } else {
            googleUserMarkerRef.current.setPosition(userPos);
          }
        }

        if (!googleCircleRef.current && bundle.maps?.Circle) {
          googleCircleRef.current = new bundle.maps.Circle({
            map,
            center: userPos,
            radius: SEARCH_RADIUS_METERS,
            strokeColor: '#2563EB',
            strokeOpacity: 0.4,
            strokeWeight: 1.5,
            fillColor: '#2563EB',
            fillOpacity: 0.06,
            clickable: false,
          });
        } else if (googleCircleRef.current) {
          googleCircleRef.current.setCenter(userPos);
        }
      }

      googleRestMarkersRef.current.forEach((m) => {
        if (googleIsAdvancedRef.current) m.map = null;
        else m.setMap?.(null);
      });
      googleRestMarkersRef.current.clear();

      for (const pin of resolvedPins) {
        const key = String(pin.restaurant.encryptedRestaurantId || pin.restaurant.restaurantId);
        const isSelected = key === selectedRestId;
        const pos = { lat: pin.lat, lng: pin.lng };
        const AdvancedMarker = bundle.marker?.AdvancedMarkerElement;
        let marker: any = null;

        if (googleIsAdvancedRef.current && AdvancedMarker) {
          try {
            marker = new AdvancedMarker({
              map,
              position: pos,
              gmpDraggable: false,
              content: createGoogleRestaurantPinElement(
                pin.restaurant.restaurantName,
                pin.restaurant.logoUrl,
                pin.restaurant.isOpen !== false,
                isSelected
              ),
              title: pin.restaurant.restaurantName,
              zIndex: isSelected ? 900 : 500,
            });
            marker.addListener('click', () => handleSelectRestaurantPin(pin));
          } catch {
            marker = null;
          }
        }

        if (!marker && (window as any).google?.maps?.Marker) {
          marker = new (window as any).google.maps.Marker({
            map,
            position: pos,
            title: pin.restaurant.restaurantName,
            zIndex: isSelected ? 900 : 500,
          });
          marker.addListener('click', () => handleSelectRestaurantPin(pin));
        }

        if (marker) {
          googleRestMarkersRef.current.set(key, marker);
        }
      }

      if (googleLineRef.current) {
        googleLineRef.current.setMap(null);
        googleLineRef.current = null;
      }
      if (validUser && selectedRestaurantPin && bundle.maps?.Polyline) {
        const routePath =
          drivingRoute && drivingRoute.path.length >= 2
            ? drivingRoute.path
            : [
                { lat: validUser.lat, lng: validUser.lng },
                { lat: selectedRestaurantPin.lat, lng: selectedRestaurantPin.lng },
              ];
        googleLineRef.current = new bundle.maps.Polyline({
          map,
          path: routePath,
          geodesic: true,
          strokeColor: '#D33401',
          strokeOpacity: 0.9,
          strokeWeight: 4,
        });
      }

      if (userMovedExternally || !hasFittedBoundsRef.current) {
        if (validUser || resolvedPins.length > 0) {
          handleFitAllBounds();
          hasFittedBoundsRef.current = true;
        } else if (!validUser && prevUser) {
          map.setCenter(DEFAULT_INDIA_CENTER);
          map.setZoom(DEFAULT_INDIA_ZOOM);
        }
      }
      return;
    }

    // 2. Leaflet Fallback Sync
    const map = leafletMapRef.current;
    if (!map) return;

    if (!validUser) {
      if (leafletUserMarkerRef.current) {
        leafletUserMarkerRef.current.remove();
        leafletUserMarkerRef.current = null;
      }
      if (leafletCircleRef.current) {
        leafletCircleRef.current.remove();
        leafletCircleRef.current = null;
      }
    } else {
      const userLatLng: [number, number] = [validUser.lat, validUser.lng];
      if (!leafletUserMarkerRef.current) {
        const marker = L.marker(userLatLng, {
          draggable: true,
          zIndexOffset: 900,
          icon: createLeafletUserPinIcon(validUser.label || 'You'),
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void reverseGeocodeAndNotify(pos.lat, pos.lng);
        });
        leafletUserMarkerRef.current = marker;
      } else {
        leafletUserMarkerRef.current.setLatLng(userLatLng);
        leafletUserMarkerRef.current.setIcon(createLeafletUserPinIcon(validUser.label || 'You'));
      }

      if (!leafletCircleRef.current) {
        leafletCircleRef.current = L.circle(userLatLng, {
          radius: SEARCH_RADIUS_METERS,
          color: '#2563EB',
          weight: 1.5,
          opacity: 0.4,
          fillColor: '#2563EB',
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(map);
      } else {
        leafletCircleRef.current.setLatLng(userLatLng);
      }
    }

    leafletRestMarkersRef.current.forEach((m) => m.remove());
    leafletRestMarkersRef.current.clear();

    for (const pin of resolvedPins) {
      const key = String(pin.restaurant.encryptedRestaurantId || pin.restaurant.restaurantId);
      const isSelected = key === selectedRestId;
      const rMarker = L.marker([pin.lat, pin.lng], {
        zIndexOffset: isSelected ? 800 : 400,
        icon: createLeafletRestaurantPinIcon(
          pin.restaurant.restaurantName,
          pin.restaurant.logoUrl,
          pin.restaurant.isOpen !== false,
          isSelected
        ),
      }).addTo(map);
      rMarker.on('click', () => handleSelectRestaurantPin(pin));
      leafletRestMarkersRef.current.set(key, rMarker);
    }

    if (leafletLineRef.current) {
      leafletLineRef.current.remove();
      leafletLineRef.current = null;
    }
    if (validUser && selectedRestaurantPin) {
      leafletLineRef.current = L.polyline(
        [
          [validUser.lat, validUser.lng],
          [selectedRestaurantPin.lat, selectedRestaurantPin.lng],
        ],
        {
          color: '#D33401',
          weight: 3.5,
          opacity: 0.9,
          dashArray: '7 7',
        }
      ).addTo(map);
    }

    if (userMovedExternally || !hasFittedBoundsRef.current) {
      if (validUser || resolvedPins.length > 0) {
        handleFitAllBounds();
        hasFittedBoundsRef.current = true;
      } else if (!validUser && prevUser) {
        map.setView([DEFAULT_INDIA_CENTER.lat, DEFAULT_INDIA_CENTER.lng], DEFAULT_INDIA_ZOOM, {
          animate: true,
        });
      }
    }
    map.invalidateSize();
  }, [
    engineReady,
    coords?.lat,
    coords?.lng,
    coords?.label,
    resolvedPins,
    selectedRestId,
    selectedRestaurantPin,
    drivingRoute,
    handleFitAllBounds,
    handleSelectRestaurantPin,
  ]);

  const selectedDistanceLabel = useMemo(() => {
    if (!selectedRestaurantPin) return '';
    if (drivingRoute?.distanceText) {
      return drivingRoute.durationText
        ? `${drivingRoute.distanceText} · ${drivingRoute.durationText}`
        : drivingRoute.distanceText;
    }
    const km =
      typeof selectedRestaurantPin.restaurant.distanceKm === 'number'
        ? selectedRestaurantPin.restaurant.distanceKm
        : coords
        ? computeHaversineKm(
            coords.lat,
            coords.lng,
            selectedRestaurantPin.lat,
            selectedRestaurantPin.lng
          )
        : null;
    if (km === null) return '';
    const estMins = Math.max(3, Math.round(km * 3.2));
    return `${km.toFixed(1)} km · ~${estMins} min`;
  }, [selectedRestaurantPin, drivingRoute, coords]);

  const directionsUrl = selectedRestaurantPin
    ? coords
      ? `https://www.google.com/maps/dir/?api=1&origin=${coords.lat},${coords.lng}&destination=${selectedRestaurantPin.lat},${selectedRestaurantPin.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${selectedRestaurantPin.lat},${selectedRestaurantPin.lng}`
    : coords
    ? `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`
    : null;

  return (
    <div className="bg-white rounded-3xl border border-[#EAE5DC] shadow-md overflow-hidden relative">
      {/* Place Search Bar above Explore Map */}
      <div className="px-4 py-2.5 bg-white border-b border-[#EAE5DC] relative z-[460]">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#747878] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={placeSearch.query}
            onChange={(e) => placeSearch.setQuery(e.target.value)}
            placeholder="Search area, neighborhood, landmark, or pincode to explore restaurants..."
            className="w-full rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-9 py-2 text-base sm:text-xs font-semibold text-[#18181B] placeholder:text-[#747878] focus:border-[#D33401] focus:bg-white focus:outline-none"
          />
          {placeSearch.searching ? (
            <Loader2 className="w-4 h-4 text-[#D33401] animate-spin absolute right-3" />
          ) : placeSearch.query ? (
            <button
              type="button"
              onClick={placeSearch.clear}
              aria-label="Clear location search"
              className="absolute right-2.5 p-1 text-[#747878] hover:text-[#18181B]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        {placeSearch.results.length > 0 && (
          <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-[#E0DDD8] bg-white shadow-xl divide-y divide-[#F2EEE8]">
            {placeSearch.results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={async () => {
                  const resolved = await placeSearch.pickResult(item);
                  if (resolved) {
                    selectCallbackRef.current({
                      lat: resolved.lat,
                      lng: resolved.lng,
                      label: resolved.label,
                      city: resolved.city,
                    });
                    placeSearch.clear();
                  }
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#FFF3EE] flex items-start gap-2.5 transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#D33401] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#18181B] truncate">{item.shortLabel}</div>
                  <div className="text-[11px] text-[#747878] truncate">{item.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Full-Bleed Map Viewport */}
      <div className="relative z-0 isolate w-full h-[380px] sm:h-[440px] bg-[#ECE8E1]">
        {engineReady === 'loading' && (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[#F3EFE8]/85 text-xs font-bold text-slate-600 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#D33401]" />
            <span>Loading Google Maps...</span>
          </div>
        )}

        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Top-Left Floating Status Pill */}
        <div className="absolute top-3 left-14 sm:left-14 right-28 z-[450] pointer-events-none flex items-center gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#EAE5DC] shadow-sm max-w-full">
            <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
            <span className="text-[11px] font-extrabold text-[#18181B] truncate">
              {loadingRestaurants || resolvingPins
                ? 'Finding restaurants on map...'
                : resolvedPins.length > 0
                ? `${coords ? `${coords.label} → ` : ''}${resolvedPins.length} ${resolvedPins.length === 1 ? 'restaurant' : 'restaurants'}`
                : coords
                ? `${coords.label} · Tap map to move pin`
                : 'Tap map to pin your location'}
            </span>
            {engineReady === 'google' && (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[9.5px] font-extrabold text-emerald-700 shrink-0">
                Google Maps
              </span>
            )}
          </div>
        </div>

        {/* Top-Right Floating Map Controls (Layers, Fit All, Close) */}
        <div className="absolute top-3 right-3 z-[450] flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMapStyleMode((prev) => (prev === 'road' ? 'satellite' : 'road'))}
            title={mapStyleMode === 'road' ? 'Switch to Satellite view' : 'Switch to Map view'}
            aria-label={mapStyleMode === 'road' ? 'Switch to Satellite view' : 'Switch to Map view'}
            className={`w-9 h-9 rounded-xl border shadow-sm flex items-center justify-center cursor-pointer transition-colors backdrop-blur-md ${
              mapStyleMode === 'satellite'
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-white/95 hover:bg-white text-zinc-700 border-[#EAE5DC]'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleFitAllBounds}
            title="Show your location & all restaurants"
            aria-label="Show your location and all restaurants"
            className="w-9 h-9 rounded-xl bg-white/95 hover:bg-white border border-[#EAE5DC] text-zinc-700 shadow-sm flex items-center justify-center cursor-pointer transition-colors backdrop-blur-md"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="w-9 h-9 rounded-xl bg-white/95 hover:bg-red-50 border border-[#EAE5DC] hover:border-red-200 text-zinc-700 hover:text-red-600 shadow-sm flex items-center justify-center cursor-pointer transition-colors backdrop-blur-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Floating Selected Restaurant Sheet OR Quick Restaurant Strip */}
        {selectedRestaurantPin ? (
          <div className="absolute bottom-3 left-3 right-3 z-[450] bg-white/95 backdrop-blur-md border border-[#EAE5DC] rounded-2xl p-3 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <img
                src={
                  selectedRestaurantPin.restaurant.logoUrl ||
                  '/images/restaurants/default-restaurant-logo.svg'
                }
                alt={selectedRestaurantPin.restaurant.restaurantName}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    '/images/restaurants/default-restaurant-logo.svg';
                }}
                className="w-12 h-12 rounded-xl object-cover border border-[#EAE5DC] bg-[#FFF1EC] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-xs sm:text-sm font-extrabold text-[#18181B] truncate">
                    {selectedRestaurantPin.restaurant.restaurantName}
                  </p>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold shrink-0 ${
                      selectedRestaurantPin.restaurant.isOpen !== false
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {selectedRestaurantPin.restaurant.isOpen !== false ? 'Open' : 'Closed'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {[
                    selectedDistanceLabel,
                    selectedRestaurantPin.restaurant.address ||
                      selectedRestaurantPin.restaurant.city,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedRestId(null);
                  setDrivingRoute(null);
                }}
                aria-label="Back to all restaurants on map"
                className="sm:hidden w-7 h-7 rounded-lg bg-zinc-100 text-zinc-500 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0 justify-end">
              {directionsUrl && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Route className="w-3.5 h-3.5" />
                  <span>Directions</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {onSelectRestaurant && (
                <button
                  type="button"
                  onClick={() =>
                    void onSelectRestaurant(selectedRestaurantPin.restaurant.encryptedRestaurantId)
                  }
                  className="h-9 px-3.5 rounded-xl bg-[#D33401] hover:bg-[#b82d01] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                >
                  <span>View Menu</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedRestId(null);
                  setDrivingRoute(null);
                }}
                aria-label="Close restaurant card"
                className="hidden sm:flex w-9 h-9 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-600 items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : resolvedPins.length > 0 ? (
          <div className="absolute bottom-3 left-3 right-3 z-[450] flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {resolvedPins.map((pin) => {
              const key = String(
                pin.restaurant.encryptedRestaurantId || pin.restaurant.restaurantId
              );
              const km =
                typeof pin.restaurant.distanceKm === 'number'
                  ? pin.restaurant.distanceKm
                  : coords
                  ? computeHaversineKm(coords.lat, coords.lng, pin.lat, pin.lng)
                  : null;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectRestaurantPin(pin)}
                  className="bg-white/95 hover:bg-white backdrop-blur-md border border-[#EAE5DC] hover:border-[#D33401] rounded-2xl px-2.5 py-2 flex items-center gap-2 shadow-md shrink-0 max-w-[210px] cursor-pointer transition-all"
                >
                  <img
                    src={
                      pin.restaurant.logoUrl ||
                      '/images/restaurants/default-restaurant-logo.svg'
                    }
                    alt={pin.restaurant.restaurantName}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src =
                        '/images/restaurants/default-restaurant-logo.svg';
                    }}
                    className="w-8 h-8 rounded-lg object-cover border border-[#EAE5DC] bg-[#FFF1EC] shrink-0"
                  />
                  <div className="min-w-0 text-left">
                    <p className="text-[11px] font-extrabold text-[#18181B] truncate">
                      {pin.restaurant.restaurantName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {km !== null
                        ? `${km.toFixed(1)} km away`
                        : pin.restaurant.city || 'Tap for route'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Minimal Legend / Google Maps Shortcut Footer */}
      <div className="px-4 py-2 bg-[#FAF7F2] border-t border-[#EAE5DC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
            <span>You</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
            <MapPin className="w-3 h-3 text-[#D33401]" />
            <span>Restaurants</span>
          </span>
          <span className="hidden sm:inline">· Drag your pin or tap anywhere to reposition</span>
        </div>

        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D33401] hover:underline whitespace-nowrap"
          >
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
