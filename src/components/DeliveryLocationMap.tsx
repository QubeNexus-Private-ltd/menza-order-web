import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import ENV from '../config/env';
import { usePlaceSearch } from '../hooks/usePlaceSearch';
import {
  buildPinInnerHtml,
  createGooglePinElement,
  extractLatLng,
  GoogleMapsBundle,
  loadGoogleMaps,
} from '../services/googleMaps';

export interface DeliveryLocationMapProps {
  latitude: number;
  longitude: number;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  restaurantName?: string;
  onChangeLocation?: (lat: number, lng: number) => void;
  height?: number;
  showSearchBar?: boolean;
  hideFooter?: boolean;
  onDetectGps?: () => void;
  locatingGps?: boolean;
  /** 'center' locks a smooth Swiggy/Zomato-style pin at the map center; 'marker' uses a draggable map pin. */
  pinMode?: 'center' | 'marker';
}

const createLeafletPinIcon = (color: string, label: string) =>
  L.divIcon({
    className: 'menza-custom-map-pin',
    html: `<div style="width:152px;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:none;">${buildPinInnerHtml(
      color,
      label,
      144
    )}</div>`,
    iconSize: [152, 62],
    iconAnchor: [76, 62],
  });

export default function DeliveryLocationMap({
  latitude,
  longitude,
  restaurantLat,
  restaurantLng,
  restaurantName,
  onChangeLocation,
  height = 195,
  showSearchBar = true,
  hideFooter = false,
  onDetectGps,
  locatingGps = false,
  pinMode = 'center',
}: DeliveryLocationMapProps) {
  const useCenterPin = Boolean(onChangeLocation) && pinMode !== 'marker';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onChangeRef = useRef(onChangeLocation);
  const coordsRef = useRef({ latitude, longitude });
  const directPinMoveRef = useRef(false);
  const programmaticPanRef = useRef(false);
  const panDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useCenterPinRef = useRef(useCenterPin);

  const [engineReady, setEngineReady] = useState<'loading' | 'google' | 'leaflet'>('loading');
  const [isPanning, setIsPanning] = useState(false);
  const [googleBundleState, setGoogleBundleState] = useState<GoogleMapsBundle | null>(null);
  const searchBias =
    typeof restaurantLat === 'number' &&
    typeof restaurantLng === 'number' &&
    Number.isFinite(restaurantLat) &&
    Number.isFinite(restaurantLng) &&
    (restaurantLat !== 0 || restaurantLng !== 0)
      ? { lat: restaurantLat, lng: restaurantLng }
      : { lat: latitude, lng: longitude };
  const placeSearch = usePlaceSearch(googleBundleState, searchBias);

  // Google Maps refs
  const googleBundleRef = useRef<GoogleMapsBundle | null>(null);
  const googleMapRef = useRef<any>(null);
  const googleDeliveryMarkerRef = useRef<any>(null);
  const googleRestaurantMarkerRef = useRef<any>(null);
  const googleIsAdvancedRef = useRef<boolean>(false);

  // Leaflet fallback refs
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletDeliveryMarkerRef = useRef<L.Marker | null>(null);
  const leafletRestaurantMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    onChangeRef.current = onChangeLocation;
    useCenterPinRef.current = Boolean(onChangeLocation) && pinMode !== 'marker';
  }, [onChangeLocation, pinMode]);

  useEffect(() => {
    coordsRef.current = { latitude, longitude };
  }, [latitude, longitude]);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let leafletTimer: ReturnType<typeof setTimeout> | null = null;

    const notifyPinChange = (lat: number, lng: number) => {
      directPinMoveRef.current = true;
      if (onChangeRef.current) {
        onChangeRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      }
    };

    const scheduleCenterNotify = (lat: number, lng: number) => {
      if (panDebounceRef.current) {
        clearTimeout(panDebounceRef.current);
      }
      const nextLat = Number(lat.toFixed(6));
      const nextLng = Number(lng.toFixed(6));
      const { latitude: prevLat, longitude: prevLng } = coordsRef.current;
      if (Math.abs(nextLat - prevLat) <= 0.00001 && Math.abs(nextLng - prevLng) <= 0.00001) {
        return;
      }
      panDebounceRef.current = setTimeout(() => {
        panDebounceRef.current = null;
        notifyPinChange(nextLat, nextLng);
      }, 350);
    };

    const initLeafletFallback = () => {
      if (disposed || !containerRef.current || leafletMapRef.current) return;
      const { latitude: initLat, longitude: initLng } = coordsRef.current;
      const centerPinActive = useCenterPinRef.current;

      const map = L.map(containerRef.current, {
        center: [initLat, initLng],
        zoom: 16,
        zoomControl: true,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 20,
        subdomains: 'abcd',
      }).addTo(map);

      let marker: L.Marker | null = null;
      if (!centerPinActive) {
        marker = L.marker([initLat, initLng], {
          draggable: Boolean(onChangeRef.current),
          icon: createLeafletPinIcon('#2563eb', 'Delivery'),
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker!.getLatLng();
          notifyPinChange(pos.lat, pos.lng);
        });
      }

      map.on('movestart', () => {
        if (!useCenterPinRef.current) return;
        if (panDebounceRef.current) {
          clearTimeout(panDebounceRef.current);
          panDebounceRef.current = null;
        }
        if (!programmaticPanRef.current) {
          setIsPanning(true);
        }
      });

      map.on('moveend', () => {
        if (!useCenterPinRef.current) return;
        setIsPanning(false);
        if (programmaticPanRef.current) {
          programmaticPanRef.current = false;
          return;
        }
        const center = map.getCenter();
        scheduleCenterNotify(center.lat, center.lng);
      });

      map.on('click', (e: L.LeafletMouseEvent) => {
        if (!onChangeRef.current) return;
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        if (useCenterPinRef.current) {
          map.panTo([lat, lng], { animate: true });
          return;
        }
        if (marker) marker.setLatLng([lat, lng]);
        notifyPinChange(lat, lng);
      });

      leafletMapRef.current = map;
      leafletDeliveryMarkerRef.current = marker;

      leafletTimer = setTimeout(() => {
        map.invalidateSize();
      }, 150);

      if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);
      }

      setEngineReady('leaflet');
    };

    const initMap = async () => {
      const bundle = await loadGoogleMaps();
      if (disposed || !containerRef.current) return;

      if (bundle?.maps?.Map) {
        try {
          googleBundleRef.current = bundle;
          setGoogleBundleState(bundle);
          const { latitude: initLat, longitude: initLng } = coordsRef.current;
          const initPos = { lat: initLat, lng: initLng };

          const map = new bundle.maps.Map(containerRef.current, {
            center: initPos,
            zoom: 16,
            mapId: ENV.GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
            gestureHandling: 'greedy',
          });

          let deliveryMarker: any = null;
          const AdvancedMarker = bundle.marker?.AdvancedMarkerElement;
          const canDrag = Boolean(onChangeRef.current);
          const centerPinActive = useCenterPinRef.current;

          if (!centerPinActive) {
            if (AdvancedMarker) {
              try {
                deliveryMarker = new AdvancedMarker({
                  map,
                  position: initPos,
                  gmpDraggable: canDrag,
                  content: createGooglePinElement('#2563eb', 'Delivery', 140),
                  title: 'Delivery',
                });
                deliveryMarker.addListener('dragend', () => {
                  const pos = extractLatLng(deliveryMarker.position);
                  if (pos) notifyPinChange(pos.lat, pos.lng);
                });
                googleIsAdvancedRef.current = true;
              } catch {
                deliveryMarker = null;
              }
            }

            if (!deliveryMarker && (window as any).google?.maps?.Marker) {
              deliveryMarker = new (window as any).google.maps.Marker({
                map,
                position: initPos,
                draggable: canDrag,
                title: 'Delivery',
              });
              deliveryMarker.addListener('dragend', () => {
                const pos = extractLatLng(deliveryMarker.getPosition());
                if (pos) notifyPinChange(pos.lat, pos.lng);
              });
              googleIsAdvancedRef.current = false;
            }
          } else {
            googleIsAdvancedRef.current = Boolean(AdvancedMarker);
          }

          map.addListener('dragstart', () => {
            if (!useCenterPinRef.current) return;
            if (panDebounceRef.current) {
              clearTimeout(panDebounceRef.current);
              panDebounceRef.current = null;
            }
            setIsPanning(true);
          });

          map.addListener('idle', () => {
            if (!useCenterPinRef.current) return;
            setIsPanning(false);
            if (programmaticPanRef.current) {
              programmaticPanRef.current = false;
              return;
            }
            const center = extractLatLng(map.getCenter());
            if (center) {
              scheduleCenterNotify(center.lat, center.lng);
            }
          });

          map.addListener('click', (e: any) => {
            if (!onChangeRef.current) return;
            const pos = extractLatLng(e?.latLng);
            if (!pos) return;
            if (useCenterPinRef.current) {
              map.panTo(pos);
              return;
            }
            if (deliveryMarker) {
              if (googleIsAdvancedRef.current) {
                deliveryMarker.position = pos;
              } else {
                deliveryMarker.setPosition(pos);
              }
            }
            notifyPinChange(pos.lat, pos.lng);
          });

          googleMapRef.current = map;
          googleDeliveryMarkerRef.current = deliveryMarker;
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
      if (panDebounceRef.current) {
        clearTimeout(panDebounceRef.current);
        panDebounceRef.current = null;
      }
      if (leafletTimer) clearTimeout(leafletTimer);
      if (resizeObserver) resizeObserver.disconnect();

      if (googleDeliveryMarkerRef.current) {
        if (googleIsAdvancedRef.current) {
          googleDeliveryMarkerRef.current.map = null;
        } else if (typeof googleDeliveryMarkerRef.current.setMap === 'function') {
          googleDeliveryMarkerRef.current.setMap(null);
        }
        googleDeliveryMarkerRef.current = null;
      }
      if (googleRestaurantMarkerRef.current) {
        if (googleIsAdvancedRef.current) {
          googleRestaurantMarkerRef.current.map = null;
        } else if (typeof googleRestaurantMarkerRef.current.setMap === 'function') {
          googleRestaurantMarkerRef.current.setMap(null);
        }
        googleRestaurantMarkerRef.current = null;
      }
      googleMapRef.current = null;

      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      leafletDeliveryMarkerRef.current = null;
      leafletRestaurantMarkerRef.current = null;
    };
  }, []);

  // Update delivery pin & recenter whenever external coordinates update (e.g. "Update GPS", search, or saved address)
  useEffect(() => {
    if (engineReady === 'loading' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const fromDirectMove = directPinMoveRef.current;
    directPinMoveRef.current = false;

    if (engineReady === 'google' && googleMapRef.current) {
      const map = googleMapRef.current;
      const marker = googleDeliveryMarkerRef.current;

      if (useCenterPin && !marker) {
        const current = extractLatLng(map.getCenter());
        const moved =
          !current ||
          Math.abs(current.lat - latitude) > 0.00001 ||
          Math.abs(current.lng - longitude) > 0.00001;
        if (moved && !fromDirectMove) {
          if (panDebounceRef.current) {
            clearTimeout(panDebounceRef.current);
            panDebounceRef.current = null;
          }
          programmaticPanRef.current = true;
          map.panTo({ lat: latitude, lng: longitude });
          if (Number(map.getZoom() || 16) < 15) {
            map.setZoom(16);
          }
        }
        return;
      }

      if (!marker) return;
      const current = extractLatLng(
        googleIsAdvancedRef.current ? marker.position : marker.getPosition()
      );
      const moved =
        !current ||
        Math.abs(current.lat - latitude) > 0.00001 ||
        Math.abs(current.lng - longitude) > 0.00001;

      if (moved) {
        const nextPos = { lat: latitude, lng: longitude };
        if (googleIsAdvancedRef.current) {
          marker.position = nextPos;
        } else {
          marker.setPosition(nextPos);
        }
      }
      if ((moved || !current) && !fromDirectMove) {
        map.panTo({ lat: latitude, lng: longitude });
        if (Number(map.getZoom() || 16) < 15) {
          map.setZoom(16);
        }
      }
      return;
    }

    const map = leafletMapRef.current;
    const marker = leafletDeliveryMarkerRef.current;
    if (!map) return;

    if (useCenterPin && !marker) {
      const current = map.getCenter();
      const moved =
        Math.abs(current.lat - latitude) > 0.00001 ||
        Math.abs(current.lng - longitude) > 0.00001;
      if (moved && !fromDirectMove) {
        if (panDebounceRef.current) {
          clearTimeout(panDebounceRef.current);
          panDebounceRef.current = null;
        }
        programmaticPanRef.current = true;
        map.setView([latitude, longitude], Math.max(map.getZoom(), 15), { animate: true });
      }
      map.invalidateSize();
      return;
    }

    if (!marker) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - latitude) > 0.00001 ||
      Math.abs(current.lng - longitude) > 0.00001;

    if (moved) {
      marker.setLatLng([latitude, longitude]);
      if (!fromDirectMove) {
        map.setView([latitude, longitude], Math.max(map.getZoom(), 15), { animate: true });
      }
    }
    map.invalidateSize();
  }, [engineReady, latitude, longitude, useCenterPin]);

  // Show restaurant marker if store coordinates exist
  useEffect(() => {
    if (engineReady === 'loading') return;

    const hasRestaurantCoords =
      typeof restaurantLat === 'number' &&
      typeof restaurantLng === 'number' &&
      Number.isFinite(restaurantLat) &&
      Number.isFinite(restaurantLng) &&
      (restaurantLat !== 0 || restaurantLng !== 0);

    const safeName = (restaurantName || 'Restaurant').replace(/[<>&"]/g, '');

    if (engineReady === 'google' && googleMapRef.current && googleBundleRef.current) {
      if (googleRestaurantMarkerRef.current) {
        if (googleIsAdvancedRef.current) {
          googleRestaurantMarkerRef.current.map = null;
        } else if (typeof googleRestaurantMarkerRef.current.setMap === 'function') {
          googleRestaurantMarkerRef.current.setMap(null);
        }
        googleRestaurantMarkerRef.current = null;
      }

      if (hasRestaurantCoords) {
        const position = { lat: restaurantLat!, lng: restaurantLng! };
        const AdvancedMarker = googleBundleRef.current.marker?.AdvancedMarkerElement;
        if (googleIsAdvancedRef.current && AdvancedMarker) {
          try {
            googleRestaurantMarkerRef.current = new AdvancedMarker({
              map: googleMapRef.current,
              position,
              gmpDraggable: false,
              content: createGooglePinElement('#e85d04', safeName, 140),
              title: safeName,
            });
          } catch {}
        } else if ((window as any).google?.maps?.Marker) {
          googleRestaurantMarkerRef.current = new (window as any).google.maps.Marker({
            map: googleMapRef.current,
            position,
            draggable: false,
            title: safeName,
          });
        }
      }
      return;
    }

    const map = leafletMapRef.current;
    if (!map) return;

    if (leafletRestaurantMarkerRef.current) {
      leafletRestaurantMarkerRef.current.remove();
      leafletRestaurantMarkerRef.current = null;
    }

    if (hasRestaurantCoords) {
      leafletRestaurantMarkerRef.current = L.marker([restaurantLat!, restaurantLng!], {
        interactive: false,
        icon: createLeafletPinIcon('#e85d04', safeName),
      }).addTo(map);
    }
  }, [engineReady, restaurantLat, restaurantLng, restaurantName]);

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

  return (
    <div className="rounded-2xl border border-[#EAE5DC] bg-[#FAF7F2] overflow-visible shadow-2xs">
      {showSearchBar && onChangeLocation && (
        <div className="relative p-2.5 bg-white border-b border-[#EAE5DC] rounded-t-2xl">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#747878] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={placeSearch.query}
              onChange={(e) => placeSearch.setQuery(e.target.value)}
              placeholder="Search street, area, landmark, or pincode..."
              className="w-full h-10 rounded-xl border border-[#E0DDD8] bg-[#FAF7F2] pl-9 pr-9 text-base sm:text-xs font-medium text-[#18181B] placeholder:text-[#747878] focus:border-[#E85D04] focus:bg-white focus:outline-none transition-colors"
            />
            {placeSearch.searching ? (
              <Loader2 className="w-4 h-4 text-[#E85D04] animate-spin absolute right-3" />
            ) : placeSearch.query ? (
              <button
                type="button"
                onClick={placeSearch.clear}
                aria-label="Clear address search"
                className="absolute right-2.5 p-1 rounded-full text-[#747878] hover:text-[#18181B] hover:bg-[#F2EEE8] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {placeSearch.results.length > 0 && (
            <div className="absolute left-2.5 right-2.5 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border border-[#EAE5DC] bg-white shadow-xl divide-y divide-[#F2EEE8] z-40">
              {placeSearch.results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={async () => {
                    const resolved = await placeSearch.pickResult(item);
                    if (resolved && onChangeLocation) {
                      onChangeLocation(Number(resolved.lat.toFixed(6)), Number(resolved.lng.toFixed(6)));
                      placeSearch.clear();
                    }
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#FFF7F4] flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#E85D04] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#18181B] truncate">{item.shortLabel}</div>
                    <div className="text-[11px] text-[#747878] truncate">{item.displayName}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        className={`relative overflow-hidden ${!showSearchBar || !onChangeLocation ? 'rounded-t-2xl' : ''} ${
          hideFooter ? 'rounded-b-2xl' : ''
        }`}
        style={{ height }}
      >
        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: '100%',
            position: 'relative',
            zIndex: 1,
          }}
        />

        {useCenterPin && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
          >
            <div className="relative flex items-center justify-center">
              {/* Exact center ground shadow dot */}
              <span
                className={`block rounded-full bg-[#18181B]/35 transition-all duration-150 ${
                  isPanning ? 'w-3 h-1.5 opacity-60 blur-[0.5px]' : 'w-2 h-1 opacity-85'
                }`}
              />
              {/* Floating teardrop pin rising strictly above exact center point */}
              <div
                className={`absolute bottom-1/2 flex flex-col items-center transition-transform duration-150 ease-out ${
                  isPanning ? '-translate-y-2.5 scale-105' : 'translate-y-0 scale-100'
                }`}
              >
                <span className="mb-1 whitespace-nowrap rounded-full bg-[#18181B] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-md">
                  {isPanning ? 'Release to pin' : 'Deliver here'}
                </span>
                <svg
                  width="32"
                  height="38"
                  viewBox="0 0 24 30"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.34)]"
                >
                  <path
                    d="M12 0C5.37 0 0 5.37 0 12c0 8.25 12 18 12 18s12-9.75 12-18c0-6.63-5.37-12-12-12z"
                    fill="#E85D04"
                  />
                  <circle cx="12" cy="11.5" r="4.5" fill="#FFFFFF" />
                </svg>
              </div>
            </div>
          </div>
        )}

        {onDetectGps && (
          <button
            type="button"
            onClick={onDetectGps}
            disabled={locatingGps}
            className="absolute right-3 bottom-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-xs border border-[#EAE5DC] shadow-md px-3.5 py-2 text-xs font-extrabold text-[#18181B] hover:border-[#E85D04] hover:text-[#E85D04] transition-all cursor-pointer disabled:opacity-60"
          >
            {locatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E85D04]" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-[#E85D04]" />
            )}
            <span>{locatingGps ? 'Locating...' : 'Use current location'}</span>
          </button>
        )}
      </div>

      {!hideFooter && (
        <div className="rounded-b-2xl flex items-center justify-between gap-2 px-3 py-2 bg-[#FAF7F2] border-t border-[#EAE5DC] text-[11px] text-[#52525B]">
          <span className="font-medium truncate">
            {useCenterPin
              ? 'Move map or tap anywhere to place the pin accurately'
              : 'Tap map or drag pin to adjust exact drop point'}
          </span>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E85D04] font-bold hover:underline shrink-0"
          >
            Open Maps ↗
          </a>
        </div>
      )}
    </div>
  );
}
