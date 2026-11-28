"use client";

import { useEffect, useRef } from "react";
import type * as LeafletNS from "leaflet";
import "leaflet/dist/leaflet.css";

interface LeafletMapProps {
  lat: number;
  lng: number;
  stationName: string;
  pm25: string;
  onLocationChange?: (lat: number, lng: number) => void;
}

function buildPopupHtml(stationName: string, pm25: string) {
  return `
    <div style="font-family:sans-serif; padding:4px 2px;">
      <strong style="color:var(--color-primary); font-size:13px; display:block; margin-bottom:2px;">${stationName}</strong>
      <span style="font-size:12px; color:var(--color-on-surface-variant);">Live Ground Telemetry: <strong>${pm25}</strong></span>
    </div>
  `;
}

function createSensorIcon(L: typeof LeafletNS, name: string) {
  return L.divIcon({
    className: "leaflet-custom-sensor-icon",
    html: `
      <div style="display:flex; flex-direction:column; align-items:center; transform: translate(-50%, -50%);">
        <div style="position:relative; display:flex; align-items:center; justify-content:center; width:36px; height:36px;">
          <span style="position:absolute; width:44px; height:44px; border-radius:9999px; background-color:rgba(11,87,208,0.25); animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></span>
          <span style="position:absolute; width:28px; height:28px; border-radius:9999px; background-color:rgba(11,87,208,0.35);"></span>
          <div style="width:34px; height:34px; border-radius:9999px; background-color:var(--color-primary-container); color:var(--color-on-primary); display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(0,0,0,0.2); border:2.5px solid var(--color-surface-container-lowest); z-index:10;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
              <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
              <circle cx="12" cy="12" r="2"/>
              <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
              <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>
            </svg>
          </div>
        </div>
        <div style="margin-top:6px; background:rgba(255,255,255,0.96); backdrop-filter:blur(6px); padding:3px 10px; border-radius:9999px; box-shadow:0 2px 8px rgba(0,0,0,0.15); border:1px solid var(--color-primary-fixed); font-size:12px; font-weight:600; color:var(--color-on-surface); display:flex; align-items:center; gap:5px; white-space:nowrap; max-width:280px;">
          <span style="width:7px; height:7px; border-radius:9999px; background-color:var(--color-secondary); flex-shrink:0;"></span>
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${name}</span>
        </div>
      </div>
    `,
    iconSize: [0, 0],
  });
}

function initializeMapInstance(params: {
  L: typeof LeafletNS;
  container: HTMLElement;
  lat: number;
  lng: number;
  station: string;
  pm25: string;
  onChange: (lat: number, lng: number) => void;
}) {
  const { L, container, lat, lng, station, pm25, onChange } = params;
  const map = L.map(container, {
    center: [lat, lng],
    zoom: 14,
    zoomControl: false,
    attributionControl: false,
  });

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  L.control.zoom({ position: "topright" }).addTo(map);
  L.control
    .attribution({ position: "bottomleft", prefix: false })
    .addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>')
    .addTo(map);

  const marker = L.marker([lat, lng], {
    icon: createSensorIcon(L, station),
    draggable: true,
    alt: `Selected air quality monitoring pin: ${station}`,
  }).addTo(map);
  marker.bindPopup(buildPopupHtml(station, pm25));
  marker.on("dragend", () => {
    const pos = marker.getLatLng();
    onChange(pos.lat, pos.lng);
  });
  map.on("click", (e: LeafletNS.LeafletMouseEvent) => {
    marker.setLatLng(e.latlng);
    onChange(e.latlng.lat, e.latlng.lng);
  });

  return { map, marker };
}

export default function LeafletMap({
  lat,
  lng,
  stationName,
  pm25,
  onLocationChange,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletNS.Map | null>(null);
  const markerRef = useRef<LeafletNS.Marker | null>(null);
  const leafletModuleRef = useRef<typeof LeafletNS | null>(null);
  const initialCoordsRef = useRef({ lat, lng, stationName, pm25 });
  const onLocationChangeRef = useRef(onLocationChange);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    let isMounted = true;
    const init = initialCoordsRef.current;

    async function setup() {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      leafletModuleRef.current = L;
      if (!isMounted || !containerRef.current) return;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const { map, marker } = initializeMapInstance({
        L,
        container: containerRef.current,
        lat: init.lat,
        lng: init.lng,
        station: init.stationName,
        pm25: init.pm25,
        onChange: (newLat, newLng) => onLocationChangeRef.current?.(newLat, newLng),
      });
      mapInstanceRef.current = map;
      markerRef.current = marker;
    }

    void setup();

    return () => {
      isMounted = false;
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    mapInstanceRef.current.flyTo([lat, lng], 14, { duration: 1.2 });
    markerRef.current.setLatLng([lat, lng]);
    if (leafletModuleRef.current) {
      markerRef.current.setIcon(createSensorIcon(leafletModuleRef.current, stationName));
    }
    markerRef.current.setPopupContent(buildPopupHtml(stationName, pm25));
  }, [lat, lng, stationName, pm25]);

  return (
    <div
      role="region"
      aria-label="Location map"
      className="relative w-full h-[220px] rounded-2xl border border-outline-variant overflow-hidden bg-surface-container shadow-inner z-0"
    >
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
}
