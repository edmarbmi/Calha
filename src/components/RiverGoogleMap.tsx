import React, {useEffect, useRef} from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Anchor,
  Fish,
  Flag,
  Navigation,
  TriangleAlert,
} from 'lucide-react';
import {
  GpsReading,
  LatLng,
  MapTool,
  MapViewMode,
  SavedRoute,
  Waypoint,
  WaypointCategory,
} from '../types';

export interface CameraRequest {
  center: LatLng;
  zoom?: number;
  boundsPoints?: LatLng[];
  nonce: number;
}

interface RiverGoogleMapProps {
  center: LatLng;
  mapView: MapViewMode;
  activeTool: MapTool;
  gps: GpsReading | null;
  waypoints: Waypoint[];
  selectedWaypointId: string | null;
  onSelectWaypoint: (wp: Waypoint | null) => void;
  onMapClickCoord: (coord: LatLng) => void;
  rulerPoints: LatLng[];
  draftRoutePoints: LatLng[];
  isRecording: boolean;
  recordedPoints: LatLng[];
  activeRoute: SavedRoute | null;
  cameraRequest: CameraRequest | null;
  isDark: boolean;
}

const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function getCategoryStyle(category: WaypointCategory): {
  bg: string;
  ring: string;
  label: string;
} {
  switch (category) {
    case 'pesca':
      return {bg: 'bg-cyan-700', ring: 'border-cyan-200', label: 'Ponto de pesca'};
    case 'ancoradouro':
      return {bg: 'bg-sky-700', ring: 'border-sky-200', label: 'Ancoradouro'};
    case 'rampa':
      return {bg: 'bg-emerald-700', ring: 'border-emerald-200', label: 'Rampa / Embarque'};
    case 'perigo':
      return {bg: 'bg-rose-700', ring: 'border-rose-200', label: 'Perigo / Obstáculo'};
    case 'marco':
      return {bg: 'bg-slate-700', ring: 'border-slate-200', label: 'Marco'};
  }
}

function CategoryIcon({category}: {category: WaypointCategory}) {
  const cls = 'h-3.5 w-3.5 text-white';
  switch (category) {
    case 'pesca':
      return <Fish className={cls} />;
    case 'ancoradouro':
      return <Anchor className={cls} />;
    case 'rampa':
      return <Navigation className={cls} />;
    case 'perigo':
      return <TriangleAlert className={cls} />;
    case 'marco':
      return <Flag className={cls} />;
  }
}

/**
 * Manages imperative Google Maps Polylines via useRef to prevent leaks and avoid state loops.
 */
const MapOverlaysController: React.FC<{
  rulerPoints: LatLng[];
  draftRoutePoints: LatLng[];
  recordedPoints: LatLng[];
  activeRoute: SavedRoute | null;
  cameraRequest: CameraRequest | null;
  gps: GpsReading | null;
}> = ({rulerPoints, draftRoutePoints, recordedPoints, activeRoute, cameraRequest, gps}) => {
  const map = useMap();
  const rulerLineRef = useRef<google.maps.Polyline | null>(null);
  const draftLineRef = useRef<google.maps.Polyline | null>(null);
  const recordedLineRef = useRef<google.maps.Polyline | null>(null);
  const activeRouteLineRef = useRef<google.maps.Polyline | null>(null);
  const gpsCircleRef = useRef<google.maps.Circle | null>(null);
  const lastNonceRef = useRef<number>(-1);

  // Camera pan / fitBounds controller
  useEffect(() => {
    if (!map || !cameraRequest || cameraRequest.nonce === lastNonceRef.current) return;
    lastNonceRef.current = cameraRequest.nonce;

    if (cameraRequest.boundsPoints && cameraRequest.boundsPoints.length >= 2) {
      const bounds = new google.maps.LatLngBounds();
      cameraRequest.boundsPoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, {top: 90, right: 70, bottom: 110, left: 70});
    } else {
      map.panTo(cameraRequest.center);
      if (typeof cameraRequest.zoom === 'number') {
        map.setZoom(cameraRequest.zoom);
      }
    }
  }, [map, cameraRequest]);

  // Ruler Polyline
  useEffect(() => {
    if (!map) return;
    if (!rulerLineRef.current) {
      rulerLineRef.current = new google.maps.Polyline({
        map,
        strokeColor: '#f59e0b',
        strokeOpacity: 0.95,
        strokeWeight: 3,
        geodesic: true,
        icons: [
          {
            icon: {path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3},
            offset: '0',
            repeat: '14px',
          },
        ],
      });
    }
    rulerLineRef.current.setPath(rulerPoints);
    rulerLineRef.current.setMap(rulerPoints.length >= 2 ? map : null);
  }, [map, rulerPoints]);

  // Manual Draft Route Polyline
  useEffect(() => {
    if (!map) return;
    if (!draftLineRef.current) {
      draftLineRef.current = new google.maps.Polyline({
        map,
        strokeColor: '#06b6d4',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        geodesic: true,
      });
    }
    draftLineRef.current.setPath(draftRoutePoints);
    draftLineRef.current.setMap(draftRoutePoints.length >= 2 ? map : null);
  }, [map, draftRoutePoints]);

  // Live Recorded GPS Track Polyline
  useEffect(() => {
    if (!map) return;
    if (!recordedLineRef.current) {
      recordedLineRef.current = new google.maps.Polyline({
        map,
        strokeColor: '#e11d48',
        strokeOpacity: 0.95,
        strokeWeight: 4,
        geodesic: true,
      });
    }
    recordedLineRef.current.setPath(recordedPoints);
    recordedLineRef.current.setMap(recordedPoints.length >= 2 ? map : null);
  }, [map, recordedPoints]);

  // Active Saved Route Polyline
  useEffect(() => {
    if (!map) return;
    if (!activeRouteLineRef.current) {
      activeRouteLineRef.current = new google.maps.Polyline({
        map,
        strokeColor: '#0e7490',
        strokeOpacity: 0.95,
        strokeWeight: 5,
        geodesic: true,
      });
    }
    const pts = activeRoute?.points || [];
    activeRouteLineRef.current.setPath(pts);
    activeRouteLineRef.current.setMap(pts.length >= 2 ? map : null);
  }, [map, activeRoute]);

  // GPS Accuracy Circle
  useEffect(() => {
    if (!map) return;
    if (!gps || !gps.accuracyMeters || gps.accuracyMeters <= 0) {
      if (gpsCircleRef.current) gpsCircleRef.current.setMap(null);
      return;
    }
    if (!gpsCircleRef.current) {
      gpsCircleRef.current = new google.maps.Circle({
        map,
        fillColor: '#0891b2',
        fillOpacity: 0.14,
        strokeColor: '#0891b2',
        strokeOpacity: 0.45,
        strokeWeight: 1,
        clickable: false,
      });
    }
    gpsCircleRef.current.setCenter({lat: gps.lat, lng: gps.lng});
    gpsCircleRef.current.setRadius(Math.min(gps.accuracyMeters, 500));
    gpsCircleRef.current.setMap(map);
  }, [map, gps]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      rulerLineRef.current?.setMap(null);
      draftLineRef.current?.setMap(null);
      recordedLineRef.current?.setMap(null);
      activeRouteLineRef.current?.setMap(null);
      gpsCircleRef.current?.setMap(null);
    };
  }, []);

  return null;
};

export const RiverGoogleMap: React.FC<RiverGoogleMapProps> = ({
  center,
  mapView,
  activeTool,
  gps,
  waypoints,
  selectedWaypointId,
  onSelectWaypoint,
  onMapClickCoord,
  rulerPoints,
  draftRoutePoints,
  recordedPoints,
  activeRoute,
  cameraRequest,
  isDark,
}) => {
  const handleMapClick = (e: MapMouseEvent) => {
    const latLng = e.detail?.latLng;
    if (!latLng) return;
    if (activeTool === 'navegar') {
      onSelectWaypoint(null);
      return;
    }
    onMapClickCoord({lat: latLng.lat, lng: latLng.lng});
  };

  const cursorClass =
    activeTool === 'regua' || activeTool === 'ponto' || activeTool === 'rota'
      ? 'cursor-crosshair'
      : '';

  return (
    <div className={`relative h-full w-full ${cursorClass}`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
        defaultCenter={center}
        defaultZoom={13}
        mapTypeId={mapView}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={activeTool === 'navegar'}
        colorScheme={isDark && mapView === 'roadmap' ? 'DARK' : 'LIGHT'}
        onClick={handleMapClick}
        className="h-full w-full"
      >
        <MapOverlaysController
          rulerPoints={rulerPoints}
          draftRoutePoints={draftRoutePoints}
          recordedPoints={recordedPoints}
          activeRoute={activeRoute}
          cameraRequest={cameraRequest}
          gps={gps}
        />

        {/* Waypoints & Fishing Spots */}
        {waypoints.map((wp) => {
          const style = getCategoryStyle(wp.category);
          const isSelected = wp.id === selectedWaypointId;
          return (
            <AdvancedMarker
              key={wp.id}
              position={{lat: wp.lat, lng: wp.lng}}
              title={`${wp.name} (${style.label})`}
              zIndex={isSelected ? 50 : 20}
              onClick={() => onSelectWaypoint(wp)}
            >
              <div className="group flex flex-col items-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-md transition-transform ${style.bg} ${style.ring} ${
                    isSelected ? 'scale-125 ring-2 ring-cyan-400' : 'group-hover:scale-110'
                  }`}
                >
                  <CategoryIcon category={wp.category} />
                </div>
                <span className="mt-1 max-w-[110px] truncate rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm">
                  {wp.name}
                </span>
              </div>
            </AdvancedMarker>
          );
        })}

        {/* Ruler vertex markers */}
        {rulerPoints.map((pt, idx) => (
          <AdvancedMarker
            key={`ruler-${idx}-${pt.lat}-${pt.lng}`}
            position={pt}
            zIndex={40}
          >
            <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-[9px] font-bold text-slate-950 shadow">
              {idx + 1}
            </div>
          </AdvancedMarker>
        ))}

        {/* Manual draft route vertex markers */}
        {draftRoutePoints.map((pt, idx) => (
          <AdvancedMarker
            key={`draft-${idx}-${pt.lat}-${pt.lng}`}
            position={pt}
            zIndex={38}
          >
            <div className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-cyan-500 shadow" />
          </AdvancedMarker>
        ))}

        {/* Active route start/end markers */}
        {activeRoute && activeRoute.points.length >= 2 && (
          <>
            <AdvancedMarker position={activeRoute.points[0]} zIndex={35} title="Início da rota">
              <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-[9px] font-bold text-white shadow">
                A
              </div>
            </AdvancedMarker>
            <AdvancedMarker
              position={activeRoute.points[activeRoute.points.length - 1]}
              zIndex={35}
              title="Fim da rota"
            >
              <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-[9px] font-bold text-white shadow">
                B
              </div>
            </AdvancedMarker>
          </>
        )}

        {/* Live GPS Boat Position Marker */}
        {gps && (
          <AdvancedMarker
            position={{lat: gps.lat, lng: gps.lng}}
            zIndex={60}
            title="Sua posição GPS atual"
          >
            <div className="relative flex h-9 w-9 items-center justify-center">
              <div
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-cyan-600 shadow-lg"
                style={{
                  transform:
                    gps.headingDeg !== null ? `rotate(${gps.headingDeg}deg)` : undefined,
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="white" aria-hidden="true">
                  <polygon points="12,2 20,20 12,16 4,20" />
                </svg>
              </div>
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
};
