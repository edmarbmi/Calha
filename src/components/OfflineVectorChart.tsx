import React, {useMemo, useRef, useState} from 'react';
import {Compass, Minus, Plus} from 'lucide-react';
import {
  DistanceUnit,
  GpsReading,
  LatLng,
  MapTool,
  SavedRoute,
  Waypoint,
  WaypointCategory,
} from '../types';
import {formatDistance, haversineDistanceMeters} from '../utils/geo';

interface OfflineVectorChartProps {
  center: LatLng;
  gps: GpsReading | null;
  waypoints: Waypoint[];
  selectedWaypointId: string | null;
  onSelectWaypoint: (wp: Waypoint | null) => void;
  onMapClickCoord: (coord: LatLng) => void;
  activeTool: MapTool;
  rulerPoints: LatLng[];
  draftRoutePoints: LatLng[];
  recordedPoints: LatLng[];
  activeRoute: SavedRoute | null;
  unit: DistanceUnit;
  isDark: boolean;
}

function getCategoryColor(cat: WaypointCategory): string {
  switch (cat) {
    case 'pesca':
      return '#0891b2';
    case 'ancoradouro':
      return '#0284c7';
    case 'rampa':
      return '#059669';
    case 'perigo':
      return '#e11d48';
    case 'marco':
      return '#475569';
  }
}

export const OfflineVectorChart: React.FC<OfflineVectorChartProps> = ({
  center,
  gps,
  waypoints,
  selectedWaypointId,
  onSelectWaypoint,
  onMapClickCoord,
  activeTool,
  rulerPoints,
  draftRoutePoints,
  recordedPoints,
  activeRoute,
  unit,
  isDark,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [panOffset, setPanOffset] = useState<{lat: number; lng: number}>({lat: 0, lng: 0});
  // Span in degrees vertically
  const [latSpan, setLatSpan] = useState<number>(0.12);
  const dragRef = useRef<{startX: number; startY: number; startLat: number; startLng: number; moved: boolean} | null>(null);

  const viewCenter = useMemo(
    () => ({
      lat: center.lat + panOffset.lat,
      lng: center.lng + panOffset.lng,
    }),
    [center.lat, center.lng, panOffset.lat, panOffset.lng],
  );

  const cosLat = Math.max(0.2, Math.cos((viewCenter.lat * Math.PI) / 180));
  const width = 1000;
  const height = 700;
  const lngSpan = (latSpan * (width / height)) / cosLat;

  const project = (pt: LatLng): {x: number; y: number} => {
    const x = ((pt.lng - (viewCenter.lng - lngSpan / 2)) / lngSpan) * width;
    const y = (((viewCenter.lat + latSpan / 2) - pt.lat) / latSpan) * height;
    return {x, y};
  };

  const unproject = (x: number, y: number): LatLng => {
    const lng = viewCenter.lng - lngSpan / 2 + (x / width) * lngSpan;
    const lat = viewCenter.lat + latSpan / 2 - (y / height) * latSpan;
    return {lat, lng};
  };

  // Grid line spacing rounded to a clean degree increment
  const gridStep = useMemo(() => {
    const raw = latSpan / 6;
    const nice = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2];
    return nice.find((n) => n >= raw) || 2;
  }, [latSpan]);

  const latLines = useMemo(() => {
    const start = Math.floor((viewCenter.lat - latSpan / 2) / gridStep) * gridStep;
    const lines: number[] = [];
    for (let v = start; v <= viewCenter.lat + latSpan / 2 + gridStep; v += gridStep) {
      lines.push(Number(v.toFixed(5)));
    }
    return lines;
  }, [viewCenter.lat, latSpan, gridStep]);

  const lngLines = useMemo(() => {
    const start = Math.floor((viewCenter.lng - lngSpan / 2) / gridStep) * gridStep;
    const lines: number[] = [];
    for (let v = start; v <= viewCenter.lng + lngSpan / 2 + gridStep; v += gridStep) {
      lines.push(Number(v.toFixed(5)));
    }
    return lines;
  }, [viewCenter.lng, lngSpan, gridStep]);

  // Scale bar meters for 160px on SVG width
  const scaleMeters = useMemo(() => {
    const a = unproject(0, height / 2);
    const b = unproject(160, height / 2);
    return haversineDistanceMeters(a, b);
  }, [viewCenter, latSpan, lngSpan]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startLat: panOffset.lat,
      startLng: panOffset.lng,
      moved: false,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !containerRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dLng = -(dx / rect.width) * lngSpan;
    const dLat = (dy / rect.height) * latSpan;
    setPanOffset({
      lat: dragRef.current.startLat + dLat,
      lng: dragRef.current.startLng + dLng,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const svgY = ((e.clientY - rect.top) / rect.height) * height;
    const coord = unproject(svgX, svgY);
    if (activeTool === 'navegar') {
      onSelectWaypoint(null);
      return;
    }
    onMapClickCoord(coord);
  };

  const toPolylineStr = (pts: LatLng[]) =>
    pts
      .map((p) => {
        const s = project(p);
        return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
      })
      .join(' ');

  const bgFill = isDark ? '#0d1923' : '#e8f1f5';
  const gridStroke = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.11)';
  const labelFill = isDark ? '#94a3b8' : '#475569';
  const textFill = isDark ? '#f1f5f9' : '#0f172a';

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden" style={{backgroundColor: bgFill}}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className={`h-full w-full touch-none ${
          activeTool === 'navegar' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Latitude grid lines */}
        {latLines.map((lat) => {
          const y = project({lat, lng: viewCenter.lng}).y;
          return (
            <g key={`lat-${lat}`}>
              <line x1={0} y1={y} x2={width} y2={y} stroke={gridStroke} strokeWidth={1} />
              <text x={12} y={y - 5} fill={labelFill} fontSize={11} fontFamily="JetBrains Mono, monospace">
                {lat.toFixed(3)}°
              </text>
            </g>
          );
        })}

        {/* Longitude grid lines */}
        {lngLines.map((lng) => {
          const x = project({lat: viewCenter.lat, lng}).x;
          return (
            <g key={`lng-${lng}`}>
              <line x1={x} y1={0} x2={x} y2={height} stroke={gridStroke} strokeWidth={1} />
              <text x={x + 5} y={height - 14} fill={labelFill} fontSize={11} fontFamily="JetBrains Mono, monospace">
                {lng.toFixed(3)}°
              </text>
            </g>
          );
        })}

        {/* Center crosshair */}
        <g stroke={isDark ? 'rgba(34,211,238,0.22)' : 'rgba(14,116,144,0.22)'} strokeWidth={1}>
          <line x1={width / 2 - 14} y1={height / 2} x2={width / 2 + 14} y2={height / 2} />
          <line x1={width / 2} y1={height / 2 - 14} x2={width / 2} y2={height / 2 + 14} />
        </g>

        {/* Active saved route */}
        {activeRoute && activeRoute.points.length >= 2 && (
          <polyline
            points={toPolylineStr(activeRoute.points)}
            fill="none"
            stroke={isDark ? '#22d3ee' : '#0e7490'}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Draft manual route */}
        {draftRoutePoints.length >= 2 && (
          <polyline
            points={toPolylineStr(draftRoutePoints)}
            fill="none"
            stroke="#06b6d4"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Recorded GPS Track */}
        {recordedPoints.length >= 2 && (
          <polyline
            points={toPolylineStr(recordedPoints)}
            fill="none"
            stroke="#e11d48"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Ruler path */}
        {rulerPoints.length >= 2 && (
          <polyline
            points={toPolylineStr(rulerPoints)}
            fill="none"
            stroke="#f59e0b"
            strokeWidth={3}
            strokeDasharray="10 7"
          />
        )}

        {/* Ruler points */}
        {rulerPoints.map((pt, idx) => {
          const s = project(pt);
          return (
            <g key={`r-${idx}`} transform={`translate(${s.x}, ${s.y})`}>
              <circle r={9} fill="#f59e0b" stroke="#ffffff" strokeWidth={2} />
              <text textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontSize={10} fontWeight="700">
                {idx + 1}
              </text>
            </g>
          );
        })}

        {/* Waypoints */}
        {waypoints.map((wp) => {
          const s = project(wp);
          const isSelected = wp.id === selectedWaypointId;
          const color = getCategoryColor(wp.category);
          return (
            <g
              key={wp.id}
              transform={`translate(${s.x}, ${s.y})`}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectWaypoint(wp);
              }}
            >
              {isSelected && <circle r={17} fill="none" stroke="#22d3ee" strokeWidth={2.5} />}
              <circle r={11} fill={color} stroke="#ffffff" strokeWidth={2} />
              <text
                y={22}
                textAnchor="middle"
                fill={textFill}
                fontSize={12}
                fontWeight="600"
                style={{paintOrder: 'stroke', stroke: bgFill, strokeWidth: 3}}
              >
                {wp.name.length > 18 ? `${wp.name.slice(0, 17)}…` : wp.name}
              </text>
            </g>
          );
        })}

        {/* Live GPS Boat Position */}
        {gps && (() => {
          const s = project(gps);
          const rot = gps.headingDeg ?? 0;
          return (
            <g transform={`translate(${s.x}, ${s.y})`}>
              <circle r={24} fill="#0891b2" fillOpacity={0.14} stroke="#0891b2" strokeOpacity={0.5} strokeWidth={1} />
              <g transform={`rotate(${rot})`}>
                <circle r={12} fill="#0e7490" stroke="#ffffff" strokeWidth={2} />
                <polygon points="0,-8 6,6 0,3 -6,6" fill="#ffffff" />
              </g>
            </g>
          );
        })()}
      </svg>

      {/* Top-right label */}
      <div className="pointer-events-none absolute right-4 top-4 flex items-center gap-2 rounded-lg border border-slate-300/60 bg-white/85 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-200">
        <Compass className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
        <span>Carta Vetorial Offline</span>
        <span aria-hidden="true">·</span>
        <span>Somente GPS</span>
      </div>

      {/* Offline zoom controls + scale bar */}
      <div className="absolute bottom-24 left-4 flex items-center gap-3 lg:bottom-6">
        <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => setLatSpan((s) => Math.max(0.01, s * 0.6))}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Aproximar carta offline"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLatSpan((s) => Math.min(4, s * 1.6))}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Afastar carta offline"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200">
          <div className="mb-1 h-1.5 w-24 border-x-2 border-b-2 border-slate-700 dark:border-slate-300" />
          <span className="font-mono tabular-nums">{formatDistance(scaleMeters, unit)}</span>
        </div>

        {(panOffset.lat !== 0 || panOffset.lng !== 0) && (
          <button
            type="button"
            onClick={() => setPanOffset({lat: 0, lng: 0})}
            className="rounded-lg border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-cyan-700 shadow-sm backdrop-blur-md hover:bg-white dark:border-slate-700 dark:bg-slate-900/90 dark:text-cyan-300"
          >
            Centralizar
          </button>
        )}
      </div>
    </div>
  );
};
