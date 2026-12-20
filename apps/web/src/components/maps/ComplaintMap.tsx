import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { MapPin } from 'lucide-react';
import { CHENNAI_CENTER, type MapComplaintPoint } from '@civicpulse/shared';
import { severityHex } from '../../lib/utils';

const DEFAULT_STYLE =
  import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

export function ComplaintMap({
  points,
  height = '420px',
  center = [CHENNAI_CENTER.longitude, CHENNAI_CENTER.latitude],
  zoom = 11.4,
  onSelectComplaint,
}: {
  points: MapComplaintPoint[];
  height?: string;
  center?: [number, number];
  zoom?: number;
  onSelectComplaint?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: DEFAULT_STYLE,
        center,
        zoom,
        attributionControl: { compact: true },
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('error', () => {
        // Only trip fallback if style never loads
        if (!map.isStyleLoaded()) {
          setMapFailed(true);
        }
      });

      mapRef.current = map;
      return () => {
        markersRef.current.forEach((m) => m.remove());
        markersRef.current = [];
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setMapFailed(true);
    }
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapFailed) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const pt of points) {
      const color = severityHex(pt.severityLevel);
      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', `${pt.id}: ${pt.title}`);
      el.style.width = pt.severityLevel === 'Critical' ? '22px' : '18px';
      el.style.height = pt.severityLevel === 'Critical' ? '22px' : '18px';
      el.style.borderRadius = '9999px';
      el.style.backgroundColor = color;
      el.style.border = '3px solid #ffffff';
      el.style.boxShadow = '0 2px 8px rgba(20,38,61,0.35)';
      el.style.cursor = 'pointer';

      const popupContent = document.createElement('div');
      popupContent.style.minWidth = '200px';
      const idEl = document.createElement('div');
      idEl.textContent = `${pt.id} · ${pt.severityLevel} (${pt.priorityScore}/100)`;
      idEl.style.cssText = `font-size:11px;font-weight:700;color:${color};font-family:JetBrains Mono,monospace;`;
      const titleEl = document.createElement('div');
      titleEl.textContent = pt.title;
      titleEl.style.cssText = 'font-size:13px;font-weight:600;color:#172033;margin-top:4px;';
      const metaEl = document.createElement('div');
      metaEl.textContent = `${pt.category} · ${pt.locality} · ${pt.status.replace('_', ' ')}`;
      metaEl.style.cssText = 'font-size:11px;color:#64748B;margin-top:3px;';
      popupContent.append(idEl, titleEl, metaEl);

      if (onSelectComplaint) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Open complaint →';
        btn.style.cssText =
          'margin-top:8px;font-size:11px;font-weight:600;color:#2563EB;background:none;border:none;padding:0;cursor:pointer;';
        btn.onclick = () => onSelectComplaint(pt.id);
        popupContent.append(btn);
      }

      const popup = new maplibregl.Popup({ offset: 14 }).setDOMContent(popupContent);
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pt.longitude, pt.latitude])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
    }

    if (points.length === 1) {
      map.setCenter([points[0].longitude, points[0].latitude]);
      map.setZoom(14);
    }
  }, [points, mapFailed, onSelectComplaint]);

  if (mapFailed) {
    return (
      <div
        style={{ height }}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between p-5 overflow-y-auto"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <MapPin className="h-4 w-4 shrink-0" />
          <span>
            Map tile style is currently unreachable (check <code className="civic-mono">VITE_MAP_STYLE_URL</code>). Showing stored coordinates below.
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
          {points.map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => onSelectComplaint?.(pt.id)}
              className="text-left rounded-lg border border-slate-200 bg-white p-3 hover:border-[#2563EB] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="civic-mono text-xs font-semibold text-[#14263D]">{pt.id}</span>
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: severityHex(pt.severityLevel) }}
                />
              </div>
              <p className="text-xs font-medium text-[#172033] mt-1 line-clamp-1">{pt.title}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {pt.locality} ({pt.latitude.toFixed(4)}, {pt.longitude.toFixed(4)})
              </p>
            </button>
          ))}
          {points.length === 0 && (
            <p className="text-sm text-[#64748B] col-span-full py-6 text-center">
              No complaints with coordinates match the current filter.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
    />
  );
}

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [failed, setFailed] = useState(false);

  const lat = latitude ?? CHENNAI_CENTER.latitude;
  const lng = longitude ?? CHENNAI_CENTER.longitude;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: DEFAULT_STYLE,
        center: [lng, lat],
        zoom: 12.2,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('error', () => {
        if (!map.isStyleLoaded()) setFailed(true);
      });
      map.on('click', (e) => {
        onChange(
          Math.round(e.lngLat.lat * 100000) / 100000,
          Math.round(e.lngLat.lng * 100000) / 100000,
        );
      });
      mapRef.current = map;
      return () => {
        markerRef.current?.remove();
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || failed) return;
    if (latitude === null || longitude === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ color: '#F58220', draggable: true })
        .setLngLat([longitude, latitude])
        .addTo(map);
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current?.getLngLat();
        if (pos) {
          onChange(
            Math.round(pos.lat * 100000) / 100000,
            Math.round(pos.lng * 100000) / 100000,
          );
        }
      });
    } else {
      markerRef.current.setLngLat([longitude, latitude]);
    }
    map.easeTo({ center: [longitude, latitude] });
  }, [latitude, longitude, failed, onChange]);

  if (failed) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-[#64748B]">
        Interactive map tiles are unavailable offline. Use the locality buttons or enter latitude/longitude manually below.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
    />
  );
}
