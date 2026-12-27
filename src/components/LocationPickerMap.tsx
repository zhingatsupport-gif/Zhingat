import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
} from 'lucide-react';
import {
  buildGoogleMapsPinUrl,
  DEFAULT_INDIA_CENTER,
  getGeoErrorMessage,
  hasValidCoords,
  reverseGeocodeNominatim,
  searchAddressNominatim,
  type GeoCoords,
  type GeocodeResult,
} from '../lib/geo';

interface LocationPickerMapProps {
  lat?: number;
  lng?: number;
  onChange: (coords: GeoCoords, detected?: GeocodeResult | null) => void;
  title?: string;
  subtitle?: string;
  pinColor?: 'red' | 'green';
  heightClass?: string;
  searchPlaceholder?: string;
}

function createPinIcon(color: 'red' | 'green') {
  const bg = color === 'green' ? '#15803D' : '#D92B3A';
  return L.divIcon({
    className: 'zhingat-pin-icon',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="width:30px;height:30px;border-radius:9999px;background:${bg};border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:13px;">●</div>
      <div style="width:3px;height:8px;background:${bg};border-radius:2px;margin-top:-2px;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function LocationPickerMap({
  lat,
  lng,
  onChange,
  title = 'Pin exact GPS location on map',
  subtitle = 'Tap "Use Current GPS" or drag the pin to your exact doorway so riders reach accurately.',
  pinColor = 'red',
  heightClass = 'h-60',
  searchPlaceholder = 'Search area, street, or city...',
}: LocationPickerMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const initialHasCoords = hasValidCoords(lat, lng);
  const [selected, setSelected] = useState<GeoCoords>(
    initialHasCoords ? { lat: lat!, lng: lng! } : DEFAULT_INDIA_CENTER
  );
  const [hasPinned, setHasPinned] = useState(initialHasCoords);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [detectedLabel, setDetectedLabel] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeocodeResult[]>([]);

  // Sync external lat/lng updates into map marker
  useEffect(() => {
    if (hasValidCoords(lat, lng)) {
      const next = { lat: lat!, lng: lng! };
      setSelected(next);
      setHasPinned(true);
      if (markerRef.current) markerRef.current.setLatLng([next.lat, next.lng]);
      if (mapRef.current) mapRef.current.setView([next.lat, next.lng], Math.max(mapRef.current.getZoom(), 16));
    }
  }, [lat, lng]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = mapElRef.current;
    if (!el || mapRef.current) return;

    const startCenter: [number, number] = initialHasCoords
      ? [lat!, lng!]
      : [DEFAULT_INDIA_CENTER.lat, DEFAULT_INDIA_CENTER.lng];

    const map = L.map(el, {
      center: startCenter,
      zoom: initialHasCoords ? 16 : 12,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker(startCenter, {
      draggable: true,
      icon: createPinIcon(pinColor),
    }).addTo(map);

    const handleMove = async (nextLat: number, nextLng: number) => {
      const coords = { lat: Number(nextLat.toFixed(6)), lng: Number(nextLng.toFixed(6)) };
      setSelected(coords);
      setHasPinned(true);
      setGpsError('');
      marker.setLatLng([coords.lat, coords.lng]);
      const detected = await reverseGeocodeNominatim(coords.lat, coords.lng);
      if (detected?.displayName) setDetectedLabel(detected.displayName);
      onChangeRef.current(coords, detected);
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      void handleMove(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      void handleMove(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Fix sizing when mounted inside modals/tabs
    const timer = window.setTimeout(() => map.invalidateSize(), 180);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  const handleUseCurrentGps = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('Your browser does not support GPS location.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords: GeoCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setSelected(coords);
        setHasPinned(true);
        markerRef.current?.setLatLng([coords.lat, coords.lng]);
        mapRef.current?.setView([coords.lat, coords.lng], 17);
        const detected = await reverseGeocodeNominatim(coords.lat, coords.lng);
        if (detected?.displayName) setDetectedLabel(detected.displayName);
        onChangeRef.current(coords, detected);
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(getGeoErrorMessage(err));
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  const handleSearch = async () => {
    if (searchQuery.trim().length < 3) return;
    setSearching(true);
    setGpsError('');
    const found = await searchAddressNominatim(searchQuery);
    setResults(found);
    setSearching(false);
    if (found.length === 0) {
      setGpsError('No matching place found. Try a nearby area/city name or tap "Use Current GPS".');
    }
  };

  const pickSearchResult = (item: GeocodeResult) => {
    const coords = { lat: Number(item.lat.toFixed(6)), lng: Number(item.lng.toFixed(6)) };
    setSelected(coords);
    setHasPinned(true);
    setDetectedLabel(item.displayName);
    setResults([]);
    setSearchQuery('');
    markerRef.current?.setLatLng([coords.lat, coords.lng]);
    mapRef.current?.setView([coords.lat, coords.lng], 16);
    onChangeRef.current(coords, item);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#141210]">
            <MapPin className={`h-4 w-4 shrink-0 ${pinColor === 'green' ? 'text-[#15803D]' : 'text-[#D92B3A]'}`} />
            <span>{title}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B655E]">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={gpsLoading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#D92B3A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#B91E2C] disabled:opacity-60 cursor-pointer"
        >
          {gpsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
          <span>{gpsLoading ? 'Detecting GPS...' : 'Use Current GPS'}</span>
        </button>
      </div>

      {/* Free OpenStreetMap Address Search */}
      <div className="relative">
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B655E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full rounded-lg border border-[#E6E2DC] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#D92B3A] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSearch()}
            disabled={searching}
            className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
          >
            {searching ? '...' : 'Find'}
          </button>
        </div>

        {results.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-[500] mt-1 max-h-48 overflow-y-auto rounded-lg border border-[#E6E2DC] bg-white shadow-lg divide-y divide-[#F0ECE6]">
            {results.map((r, idx) => (
              <button
                key={`${r.lat}-${r.lng}-${idx}`}
                type="button"
                onClick={() => pickSearchResult(r)}
                className="block w-full px-3 py-2 text-left text-[11px] text-[#141210] hover:bg-[#FAF9F7] cursor-pointer"
              >
                {r.displayName}
              </button>
            ))}
          </div>
        )}
      </div>

      {gpsError && (
        <div className="flex items-start gap-1.5 rounded-lg border border-[#D92B3A]/25 bg-[#FEF2F2] px-3 py-2 text-[11px] font-medium text-[#D92B3A]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{gpsError}</span>
        </div>
      )}

      {/* Interactive Map Container */}
      <div
        ref={mapElRef}
        className={`${heightClass} w-full overflow-hidden rounded-lg border border-[#E6E2DC] bg-[#EFECE5]`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="min-w-0 flex-1">
          {hasPinned ? (
            <p className="truncate font-mono font-semibold text-[#15803D]">
              GPS Pinned: {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}
            </p>
          ) : (
            <p className="text-[#6B655E]">Tap the map, drag the pin, or click &quot;Use Current GPS&quot;.</p>
          )}
          {detectedLabel && (
            <p className="truncate text-[10px] text-[#6B655E]">{detectedLabel}</p>
          )}
        </div>
        {hasPinned && (
          <a
            href={buildGoogleMapsPinUrl(selected)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
          >
            <span>Open in Maps</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
