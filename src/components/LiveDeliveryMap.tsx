import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Bike, CheckCircle2, Clock, ExternalLink, Home, Navigation, Phone, Store } from 'lucide-react';
import {
  buildGoogleMapsDirUrl,
  formatRelativeTimeAgo,
  hasValidCoords,
  haversineKm,
} from '../lib/geo';
import type { Order, OrderStatus } from '../types/zhingat';

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'confirmed', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'out_for_delivery', label: 'On the Way' },
  { key: 'delivered', label: 'Delivered' },
];

// Fallback simulated route points for orders without real GPS pins yet
const ROUTE_POINTS = [
  { x: 118, y: 274 },
  { x: 196, y: 274 },
  { x: 248, y: 222 },
  { x: 326, y: 222 },
  { x: 392, y: 158 },
  { x: 472, y: 158 },
  { x: 526, y: 106 },
  { x: 566, y: 106 },
];

function interpolatePoint(progress: number) {
  const clamped = Math.max(0, Math.min(100, progress)) / 100;
  const totalSegments = ROUTE_POINTS.length - 1;
  const scaled = clamped * totalSegments;
  const idx = Math.min(totalSegments - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const a = ROUTE_POINTS[idx];
  const b = ROUTE_POINTS[idx + 1];
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

function getActiveStepIndex(status: OrderStatus): number {
  if (status === 'ready') return 2;
  const idx = STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

function makeBadgeIcon(label: string, bg: string, size = 32) {
  return L.divIcon({
    className: 'zhingat-live-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:800;">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

interface RealLeafletLiveMapProps {
  order: Order;
}

function RealLeafletLiveMap({ order }: RealLeafletLiveMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const hasRest = hasValidCoords(order.restaurantLat, order.restaurantLng);
  const hasDel = hasValidCoords(order.deliveryLat, order.deliveryLng);
  const hasRider = hasValidCoords(order.riderLat, order.riderLng);

  useEffect(() => {
    const el = mapElRef.current;
    if (!el || mapRef.current) return;

    const initial: [number, number] = hasRider
      ? [order.riderLat!, order.riderLng!]
      : hasRest
      ? [order.restaurantLat!, order.restaurantLng!]
      : [order.deliveryLat!, order.deliveryLng!];

    const map = L.map(el, {
      center: initial,
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const lg = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = lg;

    const timer = window.setTimeout(() => map.invalidateSize(), 180);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const lg = layerGroupRef.current;
    if (!map || !lg) return;

    lg.clearLayers();
    const boundsPoints: [number, number][] = [];

    if (hasRest) {
      const pt: [number, number] = [order.restaurantLat!, order.restaurantLng!];
      boundsPoints.push(pt);
      L.marker(pt, { icon: makeBadgeIcon('R', '#D92B3A', 30) })
        .bindPopup(`<strong>Pickup:</strong> ${order.restaurantName}`)
        .addTo(lg);
    }

    if (hasDel) {
      const pt: [number, number] = [order.deliveryLat!, order.deliveryLng!];
      boundsPoints.push(pt);
      L.marker(pt, { icon: makeBadgeIcon('H', '#141210', 30) })
        .bindPopup(`<strong>Drop:</strong> ${order.deliveryAddress}`)
        .addTo(lg);
    }

    if (hasRest && hasDel) {
      L.polyline(
        [
          [order.restaurantLat!, order.restaurantLng!],
          [order.deliveryLat!, order.deliveryLng!],
        ],
        { color: '#9CA3AF', weight: 4, dashArray: '8 8', opacity: 0.9 }
      ).addTo(lg);
    }

    if (hasRider) {
      const rpt: [number, number] = [order.riderLat!, order.riderLng!];
      boundsPoints.push(rpt);
      L.circle(rpt, {
        radius: 65,
        color: '#15803D',
        fillColor: '#22C55E',
        fillOpacity: 0.2,
        weight: 1,
      }).addTo(lg);
      L.marker(rpt, { icon: makeBadgeIcon('🛵', '#15803D', 34) })
        .bindPopup(`<strong>${order.rider?.name || 'Rider'}</strong> · Live GPS`)
        .addTo(lg);

      if (hasDel) {
        L.polyline([rpt, [order.deliveryLat!, order.deliveryLng!]], {
          color: '#15803D',
          weight: 4,
          opacity: 0.9,
        }).addTo(lg);
      }
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 16);
    } else if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 16 });
    }
  }, [
    hasDel,
    hasRest,
    hasRider,
    order.deliveryAddress,
    order.deliveryLat,
    order.deliveryLng,
    order.restaurantLat,
    order.restaurantLng,
    order.restaurantName,
    order.rider?.name,
    order.riderLat,
    order.riderLng,
  ]);

  return (
    <div className="relative">
      <div ref={mapElRef} className="h-[290px] w-full bg-[#EFECE5]" />
      {hasRider && (
        <div className="absolute left-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-full bg-[#15803D] px-3 py-1 text-[11px] font-bold text-white shadow-md">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          <span>LIVE GPS</span>
          {order.riderLocationUpdatedAt && (
            <span className="font-normal opacity-90">
              · {formatRelativeTimeAgo(order.riderLocationUpdatedAt)}
            </span>
          )}
        </div>
      )}
      {hasDel && (
        <a
          href={buildGoogleMapsDirUrl(
            { lat: order.deliveryLat!, lng: order.deliveryLng! },
            hasRider
              ? { lat: order.riderLat!, lng: order.riderLng! }
              : hasRest
              ? { lat: order.restaurantLat!, lng: order.restaurantLng! }
              : undefined
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-3 right-3 z-[400] inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-[#141210] shadow-md hover:bg-white"
        >
          <span>Open Route</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </div>
  );
}

interface LiveDeliveryMapProps {
  order: Order;
  onSimulateNext?: () => void;
  onCallRider?: (phone: string) => void;
}

export function LiveDeliveryMap({ order, onSimulateNext, onCallRider }: LiveDeliveryMapProps) {
  const riderPos = useMemo(() => interpolatePoint(order.riderProgress), [order.riderProgress]);
  const fullPath = useMemo(
    () => ROUTE_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' '),
    []
  );
  const completedPath = useMemo(() => {
    const clamped = Math.max(0, Math.min(100, order.riderProgress)) / 100;
    const totalSegments = ROUTE_POINTS.length - 1;
    const idx = Math.min(totalSegments - 1, Math.floor(clamped * totalSegments));
    const pts = ROUTE_POINTS.slice(0, idx + 1);
    return [...pts, riderPos].map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }, [order.riderProgress, riderPos]);

  const hasRealMap =
    hasValidCoords(order.restaurantLat, order.restaurantLng) ||
    hasValidCoords(order.deliveryLat, order.deliveryLng) ||
    hasValidCoords(order.riderLat, order.riderLng);

  const realDistanceKm = useMemo(() => {
    if (
      hasValidCoords(order.riderLat, order.riderLng) &&
      hasValidCoords(order.deliveryLat, order.deliveryLng)
    ) {
      return haversineKm(
        { lat: order.riderLat!, lng: order.riderLng! },
        { lat: order.deliveryLat!, lng: order.deliveryLng! }
      );
    }
    if (
      hasValidCoords(order.restaurantLat, order.restaurantLng) &&
      hasValidCoords(order.deliveryLat, order.deliveryLng)
    ) {
      return haversineKm(
        { lat: order.restaurantLat!, lng: order.restaurantLng! },
        { lat: order.deliveryLat!, lng: order.deliveryLng! }
      );
    }
    return null;
  }, [
    order.deliveryLat,
    order.deliveryLng,
    order.restaurantLat,
    order.restaurantLng,
    order.riderLat,
    order.riderLng,
  ]);

  const activeIdx = getActiveStepIndex(order.status);
  const distanceKm =
    realDistanceKm !== null
      ? realDistanceKm.toFixed(1)
      : Math.max(0, ((100 - order.riderProgress) / 100) * 3.2).toFixed(1);
  const isDelivered = order.status === 'delivered';

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E2DC] bg-white">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E2DC] px-5 py-4">
        <div>
          <p className="text-xs text-[#6B655E] tabular-nums">
            Order {order.orderNumber} · {order.restaurantName}
          </p>
          <h3 className="mt-0.5 text-lg font-semibold text-[#141210]">
            {isDelivered
              ? 'Delivered to your doorstep'
              : order.status === 'out_for_delivery'
              ? order.rider
                ? `${order.rider.name} is on the way`
                : 'Assigning rider soon'
              : order.status === 'picked_up'
              ? order.rider
                ? `${order.rider.name} picked up your order`
                : 'Order picked up · Assigning rider soon'
              : order.status === 'ready'
              ? order.rider
                ? `Food ready · ${order.rider.name} arriving for pickup`
                : 'Food ready · Assigning rider soon'
              : order.status === 'preparing' || order.status === 'confirmed'
              ? order.rider
                ? `Kitchen preparing · Rider ${order.rider.name} assigned`
                : 'Kitchen is preparing your food'
              : 'Waiting for restaurant confirmation'}
          </h3>
        </div>
        <div className="flex items-center gap-4">
          {!isDelivered && (
            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5 text-xl font-bold text-[#D92B3A] tabular-nums font-mono">
                <Clock className="h-4 w-4" />
                <span>{order.etaMinutes} min</span>
              </div>
              <p className="text-xs text-[#6B655E] tabular-nums">{distanceKm} km away</p>
            </div>
          )}
          {isDelivered && (
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" />
              <span>Completed</span>
            </div>
          )}
        </div>
      </div>

      {/* Real OpenStreetMap Live GPS Map when coordinates exist; crisp SVG fallback otherwise */}
      {hasRealMap ? (
        <RealLeafletLiveMap order={order} />
      ) : (
        <div className="relative bg-[#EFECE5]">
          <svg
            viewBox="0 0 680 360"
            className="block h-[270px] w-full object-cover sm:h-[310px]"
            role="img"
            aria-label={`Live tracking map for order ${order.orderNumber}`}
          >
            <rect width="680" height="360" fill="#EFECE5" />
            <rect x="40" y="34" width="120" height="80" rx="10" fill="#DFEAD9" />
            <rect x="480" y="230" width="150" height="92" rx="12" fill="#DFEAD9" />
            <path d="M 0 180 L 680 180" stroke="#FFFFFF" strokeWidth="14" />
            <path d="M 0 274 L 680 274" stroke="#FFFFFF" strokeWidth="18" />
            <path d="M 0 106 L 680 106" stroke="#FFFFFF" strokeWidth="12" />
            <path d="M 118 0 L 118 360" stroke="#FFFFFF" strokeWidth="16" />
            <path d="M 248 0 L 248 360" stroke="#FFFFFF" strokeWidth="12" />
            <path d="M 392 0 L 392 360" stroke="#FFFFFF" strokeWidth="14" />
            <path d="M 566 0 L 566 360" stroke="#FFFFFF" strokeWidth="16" />
            <path
              d={fullPath}
              fill="none"
              stroke="#C9C3B8"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="10 8"
            />
            <path
              d={completedPath}
              fill="none"
              stroke="#D92B3A"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g transform="translate(118, 274)">
              <circle r="18" fill="#141210" />
              <circle r="15" fill="#141210" stroke="#FFFFFF" strokeWidth="2.5" />
              <foreignObject x="-9" y="-9" width="18" height="18">
                <div className="flex h-full w-full items-center justify-center text-white">
                  <Store className="h-3.5 w-3.5" />
                </div>
              </foreignObject>
            </g>
            <g transform="translate(566, 106)">
              <circle r="18" fill="#15803D" stroke="#FFFFFF" strokeWidth="2.5" />
              <foreignObject x="-9" y="-9" width="18" height="18">
                <div className="flex h-full w-full items-center justify-center text-white">
                  <Home className="h-3.5 w-3.5" />
                </div>
              </foreignObject>
            </g>
            <g transform={`translate(${riderPos.x}, ${riderPos.y})`}>
              {!isDelivered && <circle r="24" fill="#D92B3A" fillOpacity="0.18" />}
              <circle r="15" fill="#D92B3A" stroke="#FFFFFF" strokeWidth="2.5" />
              <foreignObject x="-9" y="-9" width="18" height="18">
                <div className="flex h-full w-full items-center justify-center text-white">
                  <Bike className="h-3.5 w-3.5" />
                </div>
              </foreignObject>
            </g>
          </svg>
        </div>
      )}

      {/* Progress Stepper */}
      <div className="border-t border-[#E6E2DC] px-5 py-4">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {STEPS.map((step, i) => {
            const done = i <= activeIdx;
            return (
              <div key={step.key} className="space-y-1.5">
                <div
                  className={`h-1.5 w-full rounded-full ${
                    done ? (isDelivered ? 'bg-[#15803D]' : 'bg-[#D92B3A]') : 'bg-[#EAE6DF]'
                  }`}
                />
                <p
                  className={`text-[11px] font-medium ${
                    done ? 'text-[#141210]' : 'text-[#847D73]'
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Rider Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#F0ECE6] bg-[#FAF9F7] px-5 py-3.5">
        {order.rider ? (
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#141210] text-sm font-bold text-white">
              {order.rider.name[0]}
            </div>
            <div>
              <p className="text-sm font-semibold text-[#141210]">{order.rider.name}</p>
              <p className="text-xs text-[#6B655E]">
                {order.rider.vehicle} · ★ {order.rider.rating}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-[#6B655E]">
            <Bike className="h-4 w-4 text-[#D92B3A]" />
            <span>Assigning nearest delivery partner...</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {order.rider?.phone && (
            <button
              type="button"
              onClick={() => onCallRider?.(order.rider!.phone)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#F5F4F1] cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Call Rider</span>
            </button>
          )}
          {onSimulateNext && !isDelivered && (
            <button
              type="button"
              onClick={onSimulateNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A2622] cursor-pointer"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>Next Status</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
