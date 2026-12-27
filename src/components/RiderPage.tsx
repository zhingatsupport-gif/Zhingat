import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Search,
  Square,
  Store,
} from 'lucide-react';
import {
  buildGoogleMapsDirUrl,
  estimateEtaMinutes,
  formatRelativeTimeAgo,
  getGeoErrorMessage,
  hasValidCoords,
  haversineKm,
} from '../lib/geo';
import { useZhingat } from '../lib/store';
import type { Order, OrderStatus } from '../types/zhingat';
import { LiveDeliveryMap } from './LiveDeliveryMap';

interface RiderPageProps {
  onBackToStorefront: () => void;
}

const ACTIVE_STATUSES: OrderStatus[] = [
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'picked_up',
  'out_for_delivery',
];

const STATUS_BADGE: Record<OrderStatus, string> = {
  placed: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-blue-100 text-blue-800',
  preparing: 'bg-indigo-100 text-indigo-800',
  ready: 'bg-purple-100 text-purple-800',
  picked_up: 'bg-cyan-100 text-cyan-800',
  out_for_delivery: 'bg-emerald-100 text-emerald-800',
  delivered: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
};

function formatStatusLabel(status: OrderStatus): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function RiderPage({ onBackToStorefront }: RiderPageProps) {
  const { orders, updateOrderRiderLocation, updateOrderStatus, pushToast } = useZhingat();

  const [query, setQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastEmitMsRef = useRef<number>(0);

  // Pre-fill order or phone from URL query params (e.g. /rider?order=ZHG-1234)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qOrder = params.get('order');
      const qPhone = params.get('phone');
      if (qOrder) {
        setQuery(qOrder);
        const found = orders.find(
          (o) =>
            o.orderNumber.toLowerCase() === qOrder.toLowerCase() ||
            o.id.toLowerCase() === qOrder.toLowerCase()
        );
        if (found) setSelectedOrderId(found.id);
      } else if (qPhone) {
        setQuery(qPhone);
      }
    } catch {
      // Ignore query parse failures
    }
  }, [orders.length]);

  const activeOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return orders
      .filter((o) => ACTIVE_STATUSES.includes(o.status))
      .filter((o) => {
        if (!q) return true;
        const phoneMatch =
          qDigits.length >= 4 &&
          ((o.rider?.phone || '').replace(/\D/g, '').includes(qDigits) ||
            (o.customerPhone || '').replace(/\D/g, '').includes(qDigits));
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.restaurantName.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.rider?.name || '').toLowerCase().includes(q) ||
          phoneMatch
        );
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [orders, query]);

  const selectedOrder: Order | null = useMemo(() => {
    if (selectedOrderId) {
      const exact = orders.find((o) => o.id === selectedOrderId);
      if (exact) return exact;
    }
    return activeOrders[0] || null;
  }, [activeOrders, orders, selectedOrderId]);

  const stopTracking = (showToast = false) => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTrackingOrderId(null);
    if (showToast) {
      pushToast('GPS Stopped', 'Live location sharing has been stopped.', 'default');
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  // Auto-stop if the tracked order is delivered or cancelled
  useEffect(() => {
    if (!trackingOrderId) return;
    const tracked = orders.find((o) => o.id === trackingOrderId);
    if (!tracked || tracked.status === 'delivered' || tracked.status === 'cancelled') {
      stopTracking(false);
    }
  }, [orders, trackingOrderId]);

  const startTracking = (order: Order) => {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is not supported in this browser. Please open in Chrome or Safari on your phone.');
      return;
    }

    stopTracking(false);
    setSelectedOrderId(order.id);
    setTrackingOrderId(order.id);
    lastEmitMsRef.current = 0;

    const pushCoords = (pos: GeolocationPosition, force = false) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const accuracy = Math.round(pos.coords.accuracy || 0);
      setLastCoords({ lat, lng, accuracy });
      setGpsError(null);

      const now = Date.now();
      if (force || now - lastEmitMsRef.current >= 3500) {
        lastEmitMsRef.current = now;
        updateOrderRiderLocation(order.id, lat, lng);
        setLastSentAt(new Date().toISOString());
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => pushCoords(pos, false),
      (err) => {
        setGpsError(getGeoErrorMessage(err));
        stopTracking(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 2000,
      }
    );

    // Send first fix immediately if available
    navigator.geolocation.getCurrentPosition(
      (pos) => pushCoords(pos, true),
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    );

    pushToast('Live GPS Started', `Sharing live location for ${order.orderNumber}. Keep this screen open.`, 'success');
  };

  const handleStatusChange = (order: Order, next: OrderStatus) => {
    updateOrderStatus(order.id, next);
    if (next === 'delivered' && trackingOrderId === order.id) {
      stopTracking(false);
      pushToast('Order Delivered', `${order.orderNumber} marked delivered. GPS tracking stopped.`, 'success');
    }
  };

  const isTrackingSelected = selectedOrder && trackingOrderId === selectedOrder.id;

  const liveDistanceKm = useMemo(() => {
    if (!selectedOrder) return null;
    if (lastCoords && hasValidCoords(selectedOrder.deliveryLat, selectedOrder.deliveryLng)) {
      return haversineKm(
        { lat: lastCoords.lat, lng: lastCoords.lng },
        { lat: selectedOrder.deliveryLat!, lng: selectedOrder.deliveryLng! }
      );
    }
    if (
      hasValidCoords(selectedOrder.riderLat, selectedOrder.riderLng) &&
      hasValidCoords(selectedOrder.deliveryLat, selectedOrder.deliveryLng)
    ) {
      return haversineKm(
        { lat: selectedOrder.riderLat!, lng: selectedOrder.riderLng! },
        { lat: selectedOrder.deliveryLat!, lng: selectedOrder.deliveryLng! }
      );
    }
    return null;
  }, [lastCoords, selectedOrder]);

  const pickupNavUrl = useMemo(() => {
    if (!selectedOrder) return null;
    if (hasValidCoords(selectedOrder.restaurantLat, selectedOrder.restaurantLng)) {
      return buildGoogleMapsDirUrl(
        { lat: selectedOrder.restaurantLat!, lng: selectedOrder.restaurantLng! },
        lastCoords || undefined
      );
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedOrder.restaurantName)}`;
  }, [lastCoords, selectedOrder]);

  const dropNavUrl = useMemo(() => {
    if (!selectedOrder) return null;
    if (hasValidCoords(selectedOrder.deliveryLat, selectedOrder.deliveryLng)) {
      return buildGoogleMapsDirUrl(
        { lat: selectedOrder.deliveryLat!, lng: selectedOrder.deliveryLng! },
        lastCoords || undefined
      );
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedOrder.deliveryAddress)}`;
  }, [lastCoords, selectedOrder]);

  return (
    <div className="min-h-screen bg-[#F7F5F2] text-[#141210]">
      {/* Mobile-first Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E6E2DC] bg-[#141210] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToStorefront}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              aria-label="Back to Storefront"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-1.5">
                <Bike className="h-4 w-4 text-[#D92B3A]" />
                <span className="text-sm font-bold tracking-tight">Zhingat Rider</span>
              </div>
              <p className="text-[11px] text-white/65">Live GPS Delivery Tracker</p>
            </div>
          </div>

          {trackingOrderId ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D] px-3 py-1 text-[11px] font-bold text-white">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              <span>GPS LIVE</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80">
              <LocateFixed className="h-3.5 w-3.5" />
              <span>Standby</span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-4 pb-12">
        {/* Keep Screen Open Notice */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">Tip: Keep this browser screen open while delivering</p>
          <p className="mt-0.5 text-amber-800/90">
            No app download needed. Tap <strong>Start Live GPS Tracking</strong> and allow location permission so the customer sees your moving bike pin in real time.
          </p>
        </div>

        {/* Search / Filter Active Orders */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#847D73]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Order # (e.g. ZHG-...), Rider Phone, or Restaurant..."
            className="w-full rounded-xl border border-[#E6E2DC] bg-white py-2.5 pl-10 pr-4 text-sm text-[#141210] placeholder:text-[#847D73] focus:border-[#D92B3A] focus:outline-none"
          />
        </div>

        {/* GPS Permission / Error Banner */}
        {gpsError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">Location Permission Needed</p>
              <p className="mt-0.5">{gpsError}</p>
            </div>
          </div>
        )}

        {/* Active Orders Selector Strip */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6B655E]">
              Active Deliveries ({activeOrders.length})
            </h2>
          </div>

          {activeOrders.length === 0 ? (
            <div className="rounded-xl border border-[#E6E2DC] bg-white p-8 text-center">
              <Bike className="mx-auto h-8 w-8 text-[#C9C3B8]" />
              <p className="mt-2 text-sm font-semibold text-[#141210]">No active deliveries found</p>
              <p className="mt-1 text-xs text-[#6B655E]">
                When a customer places an order, it will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {activeOrders.map((ord) => {
                const isSelected = selectedOrder?.id === ord.id;
                const isLive = trackingOrderId === ord.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedOrderId(ord.id)}
                    className={`min-w-[200px] shrink-0 rounded-xl border p-3 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[#D92B3A] bg-white shadow-sm ring-1 ring-[#D92B3A]/20'
                        : 'border-[#E6E2DC] bg-white/80 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#141210]">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          isLive ? 'bg-[#15803D] text-white' : STATUS_BADGE[ord.status]
                        }`}
                      >
                        {isLive ? 'LIVE' : formatStatusLabel(ord.status)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-semibold text-[#141210]">
                      {ord.restaurantName}
                    </p>
                    <p className="truncate text-[11px] text-[#6B655E]">
                      To: {ord.customerName}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Order Live Control Panel */}
        {selectedOrder && (
          <div className="space-y-4">
            {/* Big Primary GPS Toggle Card */}
            <div className="rounded-xl border border-[#E6E2DC] bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-[#6B655E]">
                    {selectedOrder.orderNumber} · {selectedOrder.paymentMethod.toUpperCase()} · ₹{selectedOrder.totalAmount}
                  </p>
                  <h3 className="text-base font-bold text-[#141210]">
                    {selectedOrder.restaurantName}
                  </h3>
                </div>
                <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_BADGE[selectedOrder.status]}`}>
                  {formatStatusLabel(selectedOrder.status)}
                </span>
              </div>

              {/* Start / Stop Live GPS Button */}
              <div className="mt-4">
                {isTrackingSelected ? (
                  <button
                    type="button"
                    onClick={() => stopTracking(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#141210] px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#2A2622] cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-white" />
                    <span>Stop Live GPS Tracking</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => startTracking(selectedOrder)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#166534] cursor-pointer"
                  >
                    <LocateFixed className="h-4 w-4" />
                    <span>Start Live GPS Tracking</span>
                  </button>
                )}
              </div>

              {/* Live GPS Telemetry Strip */}
              {(isTrackingSelected || selectedOrder.riderLocationUpdatedAt) && (
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-emerald-100 bg-emerald-50/70 p-2.5 text-center">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-emerald-800/70">Distance</p>
                    <p className="font-mono text-xs font-bold text-emerald-900">
                      {liveDistanceKm !== null ? `${liveDistanceKm.toFixed(1)} km` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-emerald-800/70">ETA</p>
                    <p className="font-mono text-xs font-bold text-emerald-900">
                      {liveDistanceKm !== null
                        ? `${estimateEtaMinutes(liveDistanceKm)} min`
                        : `${selectedOrder.etaMinutes} min`}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-emerald-800/70">Updated</p>
                    <p className="text-xs font-bold text-emerald-900">
                      {formatRelativeTimeAgo(lastSentAt || selectedOrder.riderLocationUpdatedAt)}
                    </p>
                  </div>
                </div>
              )}

              {/* Quick Status Buttons */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleStatusChange(selectedOrder, 'picked_up')}
                  disabled={selectedOrder.status === 'picked_up'}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-bold transition cursor-pointer disabled:cursor-default ${
                    selectedOrder.status === 'picked_up'
                      ? 'border-cyan-600 bg-cyan-600 text-white'
                      : 'border-[#E6E2DC] bg-[#FAF9F7] text-[#141210] hover:bg-[#EFECE5]'
                  }`}
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Picked Up</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange(selectedOrder, 'out_for_delivery')}
                  disabled={selectedOrder.status === 'out_for_delivery'}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-bold transition cursor-pointer disabled:cursor-default ${
                    selectedOrder.status === 'out_for_delivery'
                      ? 'border-[#D92B3A] bg-[#D92B3A] text-white'
                      : 'border-[#E6E2DC] bg-[#FAF9F7] text-[#141210] hover:bg-[#EFECE5]'
                  }`}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>On the Way</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange(selectedOrder, 'delivered')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-600 bg-emerald-50 px-2 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Delivered</span>
                </button>
              </div>
            </div>

            {/* Pickup & Drop Cards with Free Google Maps Turn-by-Turn Links */}
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Pickup */}
              <div className="rounded-xl border border-[#E6E2DC] bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D92B3A]">
                  <Store className="h-3.5 w-3.5" />
                  <span>Pickup Restaurant</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#141210]">
                  {selectedOrder.restaurantName}
                </p>
                <p className="mt-0.5 text-xs text-[#6B655E]">
                  {hasValidCoords(selectedOrder.restaurantLat, selectedOrder.restaurantLng)
                    ? `GPS Pin saved (${selectedOrder.restaurantLat!.toFixed(4)}, ${selectedOrder.restaurantLng!.toFixed(4)})`
                    : 'No GPS pin saved yet — opens name search'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {pickupNavUrl && (
                    <a
                      href={pickupNavUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BF2130]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Navigate to Pickup</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {selectedOrder.restaurantPhone && (
                    <a
                      href={`tel:${selectedOrder.restaurantPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#F5F4F1]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Call Shop</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Drop */}
              <div className="rounded-xl border border-[#E6E2DC] bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#15803D]">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Customer Drop</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#141210]">
                  {selectedOrder.customerName}
                </p>
                <p className="mt-0.5 text-xs text-[#6B655E] line-clamp-2">
                  {selectedOrder.deliveryAddress}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {dropNavUrl && (
                    <a
                      href={dropNavUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2A2622]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Navigate to Drop</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {selectedOrder.customerPhone && (
                    <a
                      href={`tel:${selectedOrder.customerPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#F5F4F1]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Call Customer</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Order Items Quick Summary */}
            <div className="rounded-xl border border-[#E6E2DC] bg-white px-4 py-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B655E]">
                <span>Order Items ({selectedOrder.items.reduce((s, i) => s + i.quantity, 0)})</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Prep {selectedOrder.prepTimeMins}m</span>
                </span>
              </div>
              <ul className="mt-2 divide-y divide-[#F0ECE6] text-xs">
                {selectedOrder.items.map((item, idx) => (
                  <li key={`${item.menuItemId}-${idx}`} className="flex items-center justify-between py-1.5">
                    <span className="font-medium text-[#141210]">
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-mono text-[#6B655E]">₹{item.price * item.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Live OpenStreetMap View */}
            <LiveDeliveryMap order={selectedOrder} />
          </div>
        )}
      </main>
    </div>
  );
}
