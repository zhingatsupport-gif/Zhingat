export interface GeoCoords {
  lat: number;
  lng: number;
}

export const DEFAULT_INDIA_CENTER: GeoCoords = {
  lat: 19.076,
  lng: 72.8777,
};

export function hasValidCoords(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

/**
 * Computes distance in km between two GPS points using the Haversine formula.
 */
export function haversineKm(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Estimates city bike ETA in minutes from remaining GPS distance (min 2 mins).
 */
export function estimateEtaMinutes(distanceKm: number): number {
  const roadFactorKm = distanceKm * 1.3;
  const avgSpeedKmPerMin = 0.35; // ~21 km/h average city delivery speed
  return Math.max(2, Math.round(roadFactorKm / avgSpeedKmPerMin) + 2);
}

export function buildGoogleMapsDirUrl(dest: GeoCoords, origin?: GeoCoords): string {
  const d = `${dest.lat.toFixed(6)},${dest.lng.toFixed(6)}`;
  if (origin && hasValidCoords(origin.lat, origin.lng)) {
    const o = `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(o)}&destination=${encodeURIComponent(d)}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(d)}&travelmode=driving`;
}

export function buildGoogleMapsPinUrl(coords: GeoCoords): string {
  return `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
}

export function formatRelativeTimeAgo(iso?: string): string {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export interface GeocodeResult {
  displayName: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
}

export async function reverseGeocodeNominatim(
  lat: number,
  lng: number
): Promise<GeocodeResult | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`,
      { headers: { 'Accept-Language': 'en' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.locality ||
      addr.road ||
      addr.county ||
      '';
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      addr.state ||
      '';
    const line1Parts = [addr.house_number, addr.building, addr.shop, addr.road].filter(Boolean);
    return {
      displayName: data?.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      line1: line1Parts.join(', ') || area || '',
      area: area || city,
      city,
      pincode: addr.postcode || '',
      lat,
      lng,
    };
  } catch {
    return null;
  }
}

export async function searchAddressNominatim(query: string): Promise<GeocodeResult[]> {
  const clean = query.trim();
  if (clean.length < 3) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(clean)}&countrycodes=in&limit=5&addressdetails=1`,
      { headers: { 'Accept-Language': 'en' } }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => {
      const addr = row?.address || {};
      const area =
        addr.suburb || addr.neighbourhood || addr.road || addr.locality || '';
      const city =
        addr.city || addr.town || addr.village || addr.state_district || addr.state || '';
      return {
        displayName: String(row.display_name || ''),
        line1: [addr.house_number, addr.building, addr.road].filter(Boolean).join(', ') || area,
        area: area || city,
        city,
        pincode: addr.postcode || '',
        lat: Number(row.lat),
        lng: Number(row.lon),
      };
    });
  } catch {
    return [];
  }
}

export function getGeoErrorMessage(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) {
    return 'Location permission denied. Please click "Allow" for Location in your browser/phone settings and try again.';
  }
  if (err.code === err.POSITION_UNAVAILABLE) {
    return 'GPS signal unavailable right now. Turn on mobile Location / GPS and try again.';
  }
  if (err.code === err.TIMEOUT) {
    return 'GPS took too long to respond. Move near a window/open area and retry.';
  }
  return 'Could not get your current GPS location.';
}
