/**
 * LiveMap — shows the user's real GPS location and scan pins on OpenStreetMap.
 * Dynamically imports Leaflet on the client so TanStack Start SSR stays safe,
 * and builds popup DOM nodes via textContent to prevent HTML/XSS injection.
 */
import { useEffect, useState, useRef, useMemo } from "react";
import { MapPin, Loader2, LocateFixed } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type * as LeafletNS from "leaflet";

export interface MapPin {
  lat: number;
  lng: number;
  label?: string;
}

interface Props {
  pins?: MapPin[];
  height?: string;
}

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function createPopupContent(prefix: string, label: string): HTMLElement {
  const strong = document.createElement("b");
  strong.textContent = `${prefix} ${label}`;
  return strong;
}

export function LiveMap({ pins = [], height = "100%" }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const leafletMap = useRef<LeafletNS.Map | null>(null);
  const userMarker = useRef<LeafletNS.CircleMarker | null>(null);
  const pinMarkers = useRef<LeafletNS.Marker[]>([]);

  const [status, setStatus] = useState<"loading" | "ok" | "denied" | "unavailable">("loading");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const validPins = useMemo(() => pins.filter((p) => isValidCoord(p.lat, p.lng)), [pins]);

  // Get GPS position on client
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatus("ok");
      },
      () => {
        if (cancelled) return;
        setStatus("denied");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const hasRenderableLocation = Boolean(coords) || validPins.length > 0;

  // Initialize / update Leaflet map on client
  useEffect(() => {
    if (typeof window === "undefined" || !mapRef.current) return;
    if (status === "loading" || !hasRenderableLocation) return;

    let cancelled = false;

    async function renderMap() {
      let L = leafletRef.current;
      if (!L) {
        const [leafletMod, markerIcon2x, markerIcon, markerShadow] = await Promise.all([
          import("leaflet"),
          import("leaflet/dist/images/marker-icon-2x.png"),
          import("leaflet/dist/images/marker-icon.png"),
          import("leaflet/dist/images/marker-shadow.png"),
        ]);
        if (cancelled) return;
        L = leafletMod.default ?? leafletMod;
        // Patch Vite asset URLs for default Leaflet markers
        delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
        L.Icon.Default.mergeOptions({
          iconRetinaUrl: markerIcon2x.default,
          iconUrl: markerIcon.default,
          shadowUrl: markerShadow.default,
        });
        leafletRef.current = L;
      }

      if (cancelled || !mapRef.current || !L) return;

      const initialCenter: [number, number] = coords
        ? [coords.lat, coords.lng]
        : [validPins[0].lat, validPins[0].lng];

      if (!leafletMap.current) {
        leafletMap.current = L.map(mapRef.current, {
          zoomControl: true,
          attributionControl: true,
        }).setView(initialCenter, 14);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(leafletMap.current);
      } else {
        leafletMap.current.setView(initialCenter, 14);
      }

      const map = leafletMap.current;

      // Current-position marker
      if (userMarker.current) {
        userMarker.current.remove();
        userMarker.current = null;
      }
      if (coords) {
        userMarker.current = L.circleMarker([coords.lat, coords.lng], {
          radius: 10,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.9,
          weight: 3,
        })
          .addTo(map)
          .bindPopup(createPopupContent("📍", "Your location"));
        if (validPins.length === 0) {
          userMarker.current.openPopup();
        }
      }

      // History pins (green markers) — safe DOM popup text prevents XSS
      pinMarkers.current.forEach((m) => m.remove());
      pinMarkers.current = [];

      const greenIcon = L.divIcon({
        html: `<div style="
          width:28px;height:28px;border-radius:50% 50% 50% 0;
          background:#16a34a;transform:rotate(-45deg);
          border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);
        "></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        className: "",
      });

      validPins.forEach(({ lat, lng, label }) => {
        const m = L!
          .marker([lat, lng], { icon: greenIcon })
          .addTo(map)
          .bindPopup(createPopupContent("🌿", label?.trim() || "Weed scan"));
        pinMarkers.current.push(m);
      });

      const allPoints: LeafletNS.LatLngExpression[] = [];
      if (coords) allPoints.push([coords.lat, coords.lng]);
      validPins.forEach(({ lat, lng }) => allPoints.push([lat, lng]));

      if (allPoints.length > 1) {
        map.fitBounds(L.latLngBounds(allPoints), { padding: [32, 32], maxZoom: 15 });
      } else if (allPoints.length === 1) {
        map.setView(allPoints[0], 14);
      }
    }

    renderMap();

    return () => {
      cancelled = true;
    };
  }, [status, coords, validPins, hasRenderableLocation]);

  // Destroy map on unmount
  useEffect(() => {
    return () => {
      leafletMap.current?.remove();
      leafletMap.current = null;
    };
  }, []);

  const recenter = () => {
    if (!leafletMap.current) return;
    if (coords) {
      leafletMap.current.setView([coords.lat, coords.lng], 15, { animate: true });
    } else if (validPins.length > 0) {
      leafletMap.current.setView([validPins[0].lat, validPins[0].lng], 15, { animate: true });
    }
  };

  if (status === "loading") {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 text-muted-foreground"
        style={{ height }}
      >
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Getting your location…</p>
      </div>
    );
  }

  if (!hasRenderableLocation && status === "denied") {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground"
        style={{ height }}
      >
        <MapPin className="h-10 w-10 text-destructive/60" />
        <p className="text-sm font-medium">Location access denied</p>
        <p className="text-xs">
          Please allow location permission in your browser settings to see the map.
        </p>
      </div>
    );
  }

  if (!hasRenderableLocation && status === "unavailable") {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground"
        style={{ height }}
      >
        <MapPin className="h-10 w-10 text-muted-foreground/50" />
        <p className="text-sm">Geolocation not supported by your browser.</p>
      </div>
    );
  }

  return (
    <div className="relative" style={{ height }}>
      <div ref={mapRef} className="h-full w-full" />

      {status === "denied" && validPins.length > 0 && (
        <div className="pointer-events-none absolute left-3 top-3 z-[1000] rounded-md bg-background/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow backdrop-blur">
          GPS off · Showing saved scan pins
        </div>
      )}

      <button
        type="button"
        onClick={recenter}
        title="Re-center map"
        aria-label="Re-center map"
        className="absolute bottom-3 right-3 z-[1000] flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-800 shadow-md transition hover:bg-primary hover:text-white dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-primary"
      >
        <LocateFixed className="h-4 w-4" />
      </button>
    </div>
  );
}
