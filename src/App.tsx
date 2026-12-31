/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {
  ArrowDown,
  ArrowUp,
  CloudSun,
  Compass,
  ExternalLink,
  HardDriveDownload,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MapPinPlus,
  Moon,
  Plus,
  Route as RouteIcon,
  Ruler,
  Sun,
  Trash2,
  TriangleAlert,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import {GpsIssueType, GpsPromptDialog} from './components/GpsPromptDialog';
import {MoonGlyph} from './components/MoonGlyph';
import {OfflinePanel} from './components/OfflinePanel';
import {OfflineVectorChart} from './components/OfflineVectorChart';
import {CameraRequest, RiverGoogleMap} from './components/RiverGoogleMap';
import {RoutesPanel} from './components/RoutesPanel';
import {SaveRouteModal} from './components/SaveRouteModal';
import {WaypointModal} from './components/WaypointModal';
import {WaypointsPanel} from './components/WaypointsPanel';
import {WeatherMoonPanel} from './components/WeatherMoonPanel';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  ActiveTab,
  DistanceUnit,
  GpsReading,
  LatLng,
  MapTool,
  MapViewMode,
  OfflineAreaPack,
  SavedRoute,
  Waypoint,
  WeatherSnapshot,
} from './types';
import {
  bearingToCardinal,
  buildGoogleMapsLink,
  decodeSharedRouteFromHash,
  formatCoords,
  formatDistance,
  formatEta,
  formatSpeed,
  haversineDistanceMeters,
  initialBearingDegrees,
  totalPathDistanceMeters,
} from './utils/geo';
import {getMoonPhaseInfo} from './utils/moon';
import {
  getNativeLocationPermission,
  getNotificationPermission,
  openNativeAppSettings,
  openNativeNotificationSettings,
  requestNativeAndroidPermissions,
  requestNotificationPermission,
  sendCalhaNotification,
} from './utils/notifications';
import {
  fetchLiveWeather,
  getCachedWeather,
  getPressureTrendLabel,
} from './utils/weather';

const STORAGE_WAYPOINTS = 'calha_waypoints_v1';
const STORAGE_ROUTES = 'calha_routes_v1';
const STORAGE_PACKS = 'calha_offline_packs_v1';
const STORAGE_UNIT = 'calha_unit_v1';
const STORAGE_THEME = 'calha_theme_v1';
const STORAGE_LAST_GPS = 'calha_last_gps_v1';

// Default neutral camera center (Rio Negro / Solimões confluence) used only before live GPS fixes
const DEFAULT_CENTER: LatLng = {lat: -3.133, lng: -59.904};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: {id: ActiveTab; label: string; icon: React.ComponentType<{className?: string}>}[] = [
  {id: 'mapa', label: 'Mapa', icon: MapIcon},
  {id: 'clima', label: 'Clima', icon: CloudSun},
  {id: 'pontos', label: 'Pontos', icon: MapPin},
  {id: 'rotas', label: 'Rotas', icon: RouteIcon},
  {id: 'offline', label: 'Offline', icon: HardDriveDownload},
];

const MAP_VIEWS: {id: MapViewMode; label: string}[] = [
  {id: 'hybrid', label: 'Híbrido'},
  {id: 'satellite', label: 'Satélite'},
  {id: 'terrain', label: 'Terreno'},
  {id: 'roadmap', label: 'Mapa'},
];

export default function App() {
  const isOnline = useOnlineStatus();
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('mapa');
  const [mapTool, setMapTool] = useState<MapTool>('navegar');
  const [mapView, setMapView] = useState<MapViewMode>('hybrid');
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [manualOfflineChart, setManualOfflineChart] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    return saved === 'dark';
  });

  const [unit, setUnit] = useState<DistanceUnit>(() => {
    const saved = localStorage.getItem(STORAGE_UNIT);
    return saved === 'nm' ? 'nm' : 'km';
  });

  const [waypoints, setWaypoints] = useState<Waypoint[]>(() => loadJson(STORAGE_WAYPOINTS, []));
  const [routes, setRoutes] = useState<SavedRoute[]>(() => loadJson(STORAGE_ROUTES, []));
  const [packs, setPacks] = useState<OfflineAreaPack[]>(() => loadJson(STORAGE_PACKS, []));

  const lastSavedGps = useMemo(() => loadJson<LatLng | null>(STORAGE_LAST_GPS, null), []);
  const [gps, setGps] = useState<GpsReading | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsIssue, setGpsIssue] = useState<GpsIssueType | null>(null);
  const [gpsPromptDismissed, setGpsPromptDismissed] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown'>(
    () => getNativeLocationPermission() || 'unknown',
  );
  const [notificationPermission, setNotificationPermission] = useState<'granted' | 'default' | 'denied' | 'unsupported'>(
    () => getNotificationPermission(),
  );
  const notifiedAlertIdsRef = useRef<Record<string, boolean>>({});
  const [center, setCenter] = useState<LatLng>(lastSavedGps || DEFAULT_CENTER);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);
  const nonceRef = useRef(1);
  const watchIdRef = useRef<number | null>(null);
  const initialGpsCenteredRef = useRef(false);

  const [weather, setWeather] = useState<WeatherSnapshot | null>(() => getCachedWeather());
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const lastWeatherCoordRef = useRef<LatLng | null>(null);

  const [selectedWaypointId, setSelectedWaypointId] = useState<string | null>(null);
  const [pendingWaypointCoord, setPendingWaypointCoord] = useState<LatLng | null>(null);

  const [rulerPoints, setRulerPoints] = useState<LatLng[]>([]);
  const [draftRoutePoints, setDraftRoutePoints] = useState<LatLng[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedPoints, setRecordedPoints] = useState<LatLng[]>([]);
  const [pendingSaveRoute, setPendingSaveRoute] = useState<'draft' | 'recorded' | null>(null);
  const [activeRouteId, setActiveRouteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showOfflineChart = !isOnline || manualOfflineChart || !mapsApiKey;
  const moon = useMemo(() => getMoonPhaseInfo(new Date()), []);

  const selectedWaypoint = useMemo(
    () => waypoints.find((w) => w.id === selectedWaypointId) || null,
    [waypoints, selectedWaypointId],
  );

  const activeRoute = useMemo(
    () => routes.find((r) => r.id === activeRouteId) || null,
    [routes, activeRouteId],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
  }, [isDark]);

  // Persist user data locally for offline reliability
  useEffect(() => {
    localStorage.setItem(STORAGE_WAYPOINTS, JSON.stringify(waypoints));
  }, [waypoints]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ROUTES, JSON.stringify(routes));
  }, [routes]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PACKS, JSON.stringify(packs));
  }, [packs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_UNIT, unit);
  }, [unit]);

  // Listen to global Google Maps quota exceeded event (Case A)
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const requestCamera = useCallback((target: LatLng, zoom?: number, boundsPoints?: LatLng[]) => {
    nonceRef.current += 1;
    setCenter(target);
    setCameraRequest({center: target, zoom, boundsPoints, nonce: nonceRef.current});
  }, []);

  // Import shared route from URL hash on startup
  useEffect(() => {
    const shared = decodeSharedRouteFromHash();
    if (!shared) return;
    setRoutes((prev) => {
      const exists = prev.some((r) => r.name === shared.name && r.points.length === shared.points.length);
      return exists ? prev : [shared, ...prev];
    });
    setActiveRouteId(shared.id);
    requestCamera(shared.points[0], undefined, shared.points);
    showToast(`Rota compartilhada carregada: ${shared.name}`);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [requestCamera, showToast]);

  // Live GPS Tracking (Strictly GPS — no sonar; never blocks on stale Permissions API 'denied')
  const applyGpsPosition = useCallback(
    (pos: GeolocationPosition) => {
      setGpsPermission('granted');
      setGpsIssue(null);
      setGpsPromptDismissed(false);
      setGpsError(null);
      const reading: GpsReading = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
        speedMps: Number.isFinite(pos.coords.speed) ? pos.coords.speed : null,
        headingDeg: Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
        altitudeMeters: Number.isFinite(pos.coords.altitude) ? pos.coords.altitude : null,
        timestamp: pos.timestamp,
      };
      setGps(reading);
      try {
        localStorage.setItem(STORAGE_LAST_GPS, JSON.stringify({lat: reading.lat, lng: reading.lng}));
      } catch {
        // Ignore storage quota errors
      }

      if (!initialGpsCenteredRef.current) {
        initialGpsCenteredRef.current = true;
        requestCamera({lat: reading.lat, lng: reading.lng}, 14);
      }
    },
    [requestCamera],
  );

  const handleGpsError = useCallback(
    (err: GeolocationPositionError, allowFallback: boolean, onFallbackFail?: () => void) => {
      const msg = (err.message || '').toLowerCase();
      if (msg.includes('permissions policy') || msg.includes('disabled in this document')) {
        setGpsPermission('denied');
        setGpsIssue('policy');
        setGpsError('Localização bloqueada pela janela de visualização.');
        return;
      }

      if (err.code === err.PERMISSION_DENIED) {
        setGpsPermission('denied');
        setGpsIssue('denied');
        setGpsError('Permissão de GPS bloqueada no navegador ou Android.');
        return;
      }

      // Automatic low-accuracy network/fused fallback on Android when GPS lock takes longer
      if (allowFallback && (err.code === err.POSITION_UNAVAILABLE || err.code === err.TIMEOUT)) {
        setGpsError('Aguardando sinal de localização…');
        navigator.geolocation.getCurrentPosition(
          applyGpsPosition,
          () => {
            setGpsIssue('disabled');
            setGpsError('GPS desligado ou sem sinal de satélite.');
            onFallbackFail?.();
          },
          {
            enableHighAccuracy: false,
            maximumAge: 60000,
            timeout: 20000,
          },
        );
        return;
      }

      setGpsIssue('disabled');
      setGpsError('GPS desligado ou sem sinal de satélite.');
      onFallbackFail?.();
    },
    [applyGpsPosition],
  );

  const startGpsWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsPermission('unsupported');
      setGpsIssue('unsupported');
      setGpsError('Este aparelho não oferece suporte a GPS.');
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    // Immediate synchronous request triggers WebView prompt and preserves user gesture context
    navigator.geolocation.getCurrentPosition(
      applyGpsPosition,
      (err) => handleGpsError(err, true),
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 12000,
      },
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      applyGpsPosition,
      (err) => handleGpsError(err, false),
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 20000,
      },
    );
  }, [applyGpsPosition, handleGpsError]);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsPermission('unsupported');
      setGpsIssue('unsupported');
      setGpsError('Este aparelho não oferece suporte a GPS.');
      return;
    }

    let permStatus: PermissionStatus | null = null;
    let active = true;

    startGpsWatch();

    const observePermission = async () => {
      const nativeState = getNativeLocationPermission();
      if (nativeState) {
        setGpsPermission(nativeState);
      }

      if ('permissions' in navigator && navigator.permissions?.query) {
        try {
          permStatus = await navigator.permissions.query({name: 'geolocation'});
          if (!active) return;
          setGpsPermission(getNativeLocationPermission() || permStatus.state);

          permStatus.onchange = () => {
            if (!active || !permStatus) return;
            const nextState = getNativeLocationPermission() || permStatus.state;
            setGpsPermission(nextState);
            if (nextState === 'granted' || nextState === 'prompt') {
              setGpsIssue(null);
              setGpsPromptDismissed(false);
              startGpsWatch();
            } else if (nextState === 'denied') {
              setGpsIssue('denied');
              setGpsError('Permissão de GPS bloqueada no navegador ou Android.');
            }
          };
        } catch {
          // Permissions API unavailable in some Android WebViews
        }
      }
    };

    const handleNativeGrant = () => {
      const nativeLoc = getNativeLocationPermission();
      if (nativeLoc) setGpsPermission(nativeLoc);
      setNotificationPermission(getNotificationPermission());
      setGpsIssue(null);
      setGpsPromptDismissed(false);
      startGpsWatch();
    };

    observePermission();
    window.addEventListener('calha-permission-granted', handleNativeGrant);

    return () => {
      active = false;
      window.removeEventListener('calha-permission-granted', handleNativeGrant);
      if (permStatus) permStatus.onchange = null;
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [startGpsWatch]);

  // Always re-check GPS & notification permissions when returning from background or Android Settings
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const nativeLoc = getNativeLocationPermission();
        if (nativeLoc) setGpsPermission(nativeLoc);
        setNotificationPermission(getNotificationPermission());
        if (gpsPermission !== 'unsupported') {
          startGpsWatch();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [gpsPermission, startGpsWatch]);

  // Append live GPS points when recording track
  useEffect(() => {
    if (!isRecording || !gps) return;
    const nextPt: LatLng = {lat: gps.lat, lng: gps.lng};
    setRecordedPoints((prev) => {
      if (prev.length === 0) return [nextPt];
      const last = prev[prev.length - 1];
      if (haversineDistanceMeters(last, nextPt) < 12) return prev; // filter tiny GPS jitter
      return [...prev, nextPt];
    });
  }, [isRecording, gps]);

  // Load real-time weather
  const loadWeatherFor = useCallback(
    async (coord: LatLng, force = false) => {
      if (!isOnline) return;
      if (
        !force &&
        lastWeatherCoordRef.current &&
        haversineDistanceMeters(lastWeatherCoordRef.current, coord) < 3000
      ) {
        return;
      }
      lastWeatherCoordRef.current = coord;
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const snapshot = await fetchLiveWeather(coord.lat, coord.lng);
        setWeather(snapshot);
        if (getNotificationPermission() === 'granted') {
          snapshot.alerts.forEach((alert) => {
            if (!notifiedAlertIdsRef.current[alert.id]) {
              notifiedAlertIdsRef.current[alert.id] = true;
              void sendCalhaNotification(
                `Calha · ${alert.title}`,
                alert.description || alert.instruction || 'Verifique os detalhes meteorológicos no aplicativo.',
                `calha-storm-${alert.id}`,
              );
            }
          });
        }
      } catch (err) {
        setWeatherError(
          err instanceof Error
            ? err.message
            : 'Não foi possível atualizar a meteorologia agora.',
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    [isOnline],
  );

  // Trigger weather fetch on mount and when GPS first acquires
  useEffect(() => {
    const target = gps ? {lat: gps.lat, lng: gps.lng} : center;
    loadWeatherFor(target, false);
  }, [gps?.lat ? Math.round(gps.lat * 20) : 0, gps?.lng ? Math.round(gps.lng * 20) : 0, isOnline, loadWeatherFor]);

  // Ruler metrics
  const rulerTotalMeters = useMemo(() => totalPathDistanceMeters(rulerPoints), [rulerPoints]);
  const rulerLastSegment = useMemo(() => {
    if (rulerPoints.length < 2) return null;
    const a = rulerPoints[rulerPoints.length - 2];
    const b = rulerPoints[rulerPoints.length - 1];
    return {
      dist: haversineDistanceMeters(a, b),
      bearing: initialBearingDegrees(a, b),
    };
  }, [rulerPoints]);

  const recordedDistanceMeters = useMemo(
    () => totalPathDistanceMeters(recordedPoints),
    [recordedPoints],
  );
  const draftRouteDistanceMeters = useMemo(
    () => totalPathDistanceMeters(draftRoutePoints),
    [draftRoutePoints],
  );

  // Handle map clicks depending on active tool
  const handleMapClickCoord = useCallback(
    (coord: LatLng) => {
      if (mapTool === 'regua') {
        setRulerPoints((prev) => [...prev, coord]);
        return;
      }
      if (mapTool === 'ponto') {
        setPendingWaypointCoord(coord);
        setMapTool('navegar');
        return;
      }
      if (mapTool === 'rota') {
        setDraftRoutePoints((prev) => [...prev, coord]);
      }
    },
    [mapTool],
  );

  const handleCenterOnGps = () => {
    if (gps) {
      requestCamera({lat: gps.lat, lng: gps.lng}, 15);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsPermission('unsupported');
      setGpsIssue('unsupported');
      showToast('Este aparelho não oferece suporte a GPS.');
      return;
    }
    setGpsPromptDismissed(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyGpsPosition(pos);
        requestCamera({lat: pos.coords.latitude, lng: pos.coords.longitude}, 15);
      },
      (err) => {
        handleGpsError(err, true, () => {
          showToast('Ative o GPS do dispositivo para centralizar sua posição.');
        });
        if (err.code === err.PERMISSION_DENIED) {
          showToast('Libere a permissão de Localização nas configurações.');
        }
      },
      {enableHighAccuracy: true, maximumAge: 15000, timeout: 10000},
    );
  };

  const handleSaveWaypoint = (wp: Waypoint) => {
    setWaypoints((prev) => [wp, ...prev]);
    setPendingWaypointCoord(null);
    setSelectedWaypointId(wp.id);
    requestCamera({lat: wp.lat, lng: wp.lng}, 15);
    showToast(`Ponto "${wp.name}" salvo.`);
  };

  const handleDeleteWaypoint = (id: string) => {
    setWaypoints((prev) => prev.filter((w) => w.id !== id));
    if (selectedWaypointId === id) setSelectedWaypointId(null);
    showToast('Ponto removido.');
  };

  const handleMeasureToWaypoint = (wp: Waypoint) => {
    const start = gps ? {lat: gps.lat, lng: gps.lng} : center;
    setRulerPoints([start, {lat: wp.lat, lng: wp.lng}]);
    setMapTool('regua');
    setActiveTab('mapa');
    requestCamera(start, undefined, [start, {lat: wp.lat, lng: wp.lng}]);
  };

  const handleSaveRouteModal = (name: string) => {
    if (!pendingSaveRoute) return;
    const pts = pendingSaveRoute === 'recorded' ? recordedPoints : draftRoutePoints;
    if (pts.length < 2) {
      setPendingSaveRoute(null);
      return;
    }
    const newRoute: SavedRoute = {
      id: `rt-${Date.now()}`,
      name,
      points: pts,
      distanceMeters: totalPathDistanceMeters(pts),
      createdAt: new Date().toISOString(),
      source: pendingSaveRoute === 'recorded' ? 'gravada' : 'desenhada',
    };
    setRoutes((prev) => [newRoute, ...prev]);
    setActiveRouteId(newRoute.id);
    if (pendingSaveRoute === 'recorded') {
      setIsRecording(false);
      setRecordedPoints([]);
    } else {
      setDraftRoutePoints([]);
      setMapTool('navegar');
    }
    setPendingSaveRoute(null);
    showToast(`Rota "${name}" salva.`);
  };

  const handleCreatePack = (name: string, radiusKm: number) => {
    const pack: OfflineAreaPack = {
      id: `pack-${Date.now()}`,
      name,
      center: gps ? {lat: gps.lat, lng: gps.lng} : center,
      radiusKm,
      savedAt: new Date().toISOString(),
      waypointCount: waypoints.length,
      routeCount: routes.length,
      weatherSaved: Boolean(weather),
    };
    setPacks((prev) => [pack, ...prev]);
    showToast(`Área "${name}" salva para uso offline.`);
  };

  const handleImportBackup = (data: {waypoints?: Waypoint[]; routes?: SavedRoute[]}) => {
    if (Array.isArray(data.waypoints)) setWaypoints(data.waypoints);
    if (Array.isArray(data.routes)) setRoutes(data.routes);
    showToast('Registros restaurados.');
  };

  const handleRequestAllPermissions = useCallback(() => {
    setGpsPromptDismissed(false);
    if (requestNativeAndroidPermissions()) {
      startGpsWatch();
      showToast('Solicitação de permissões do Android enviada.');
      return;
    }
    startGpsWatch();
    if (gpsPermission === 'denied' && openNativeAppSettings()) {
      showToast('Abrindo configurações de localização do Android.');
      return;
    }
    if (notificationPermission === 'denied' && openNativeNotificationSettings()) {
      showToast('Abrindo configurações de notificação do Android.');
      return;
    }
    void requestNotificationPermission().then((result) => {
      setNotificationPermission(result);
    });
    showToast('Solicitação de permissões enviada.');
  }, [startGpsWatch, gpsPermission, notificationPermission, showToast]);

  const pressureIsDropping =
    weather?.pressureTrend === 'caindo' || weather?.pressureTrend === 'caindo_rapido';
  const pressureIsRising =
    weather?.pressureTrend === 'subindo' || weather?.pressureTrend === 'subindo_rapido';

  const hasSevereAlert = weather?.alerts.some(
    (a) => a.severity === 'SEVERE' || a.severity === 'EXTREME',
  );

  const selectedWpMetrics = useMemo(() => {
    if (!selectedWaypoint) return null;
    const origin = gps ? {lat: gps.lat, lng: gps.lng} : center;
    return {
      dist: haversineDistanceMeters(origin, {lat: selectedWaypoint.lat, lng: selectedWaypoint.lng}),
      bearing: initialBearingDegrees(origin, {lat: selectedWaypoint.lat, lng: selectedWaypoint.lng}),
    };
  }, [selectedWaypoint, gps, center]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0b1218] dark:text-slate-100">
      {/* Tier 1/2 Google Maps Quota Notice (Case A) */}
      {quotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar — Exact 3-Zone Contract */}
      <header className="pt-safe z-30 flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:h-14 lg:gap-8 lg:px-6 dark:border-slate-800 dark:bg-[#111b24]">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('mapa')}
          className="font-display shrink-0 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-white"
        >
          Calha
        </button>

        {/* Zone 2: 5 concise single-line nav links (desktop) */}
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative shrink-0 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'text-cyan-700 dark:text-cyan-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-cyan-700 dark:bg-cyan-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setPendingWaypointCoord(gps ? {lat: gps.lat, lng: gps.lng} : center)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-cyan-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-cyan-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Salvar ponto
          </button>
        </div>
      </header>

      {/* Mobile Top Navigation Menu (Directly below top bar) */}
      <nav
        aria-label="Menu principal"
        className="z-30 grid h-11 shrink-0 grid-cols-5 items-stretch border-b border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-[#111b24]"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex items-center justify-center px-1 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'text-cyan-700 dark:text-cyan-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span>{item.label}</span>
              {active && (
                <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-cyan-700 dark:bg-cyan-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Main Content Area: Full-screen Map + Docked Side Panel (Desktop) / Bottom Sheet (Mobile) */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Docked Panel */}
        {activeTab !== 'mapa' && (
          <aside className="calha-scroll hidden w-[396px] shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-5 lg:block dark:border-slate-800 dark:bg-[#111b24]">
            {activeTab === 'clima' && (
              <WeatherMoonPanel
                weather={weather}
                loading={weatherLoading}
                error={weatherError}
                isOnline={isOnline}
                onRefresh={() => loadWeatherFor(gps ? {lat: gps.lat, lng: gps.lng} : center, true)}
              />
            )}
            {activeTab === 'pontos' && (
              <WaypointsPanel
                waypoints={waypoints}
                gps={gps}
                referenceCenter={center}
                unit={unit}
                onAddNew={() => setPendingWaypointCoord(gps ? {lat: gps.lat, lng: gps.lng} : center)}
                onFocusWaypoint={(wp) => {
                  setSelectedWaypointId(wp.id);
                  requestCamera({lat: wp.lat, lng: wp.lng}, 15);
                }}
                onMeasureToWaypoint={handleMeasureToWaypoint}
                onDeleteWaypoint={handleDeleteWaypoint}
              />
            )}
            {activeTab === 'rotas' && (
              <RoutesPanel
                routes={routes}
                activeRouteId={activeRouteId}
                gps={gps}
                unit={unit}
                isRecording={isRecording}
                recordedCount={recordedPoints.length}
                recordedDistanceMeters={recordedDistanceMeters}
                draftRouteCount={draftRoutePoints.length}
                draftRouteDistanceMeters={draftRouteDistanceMeters}
                onStartRecording={() => {
                  setRecordedPoints(gps ? [{lat: gps.lat, lng: gps.lng}] : []);
                  setIsRecording(true);
                  showToast('Gravação GPS iniciada.');
                }}
                onStopAndSaveRecording={() => {
                  if (recordedPoints.length < 2) {
                    setIsRecording(false);
                    setRecordedPoints([]);
                    showToast('Trajeto muito curto para salvar.');
                    return;
                  }
                  setPendingSaveRoute('recorded');
                }}
                onStartDrawingRoute={() => {
                  setMapTool('rota');
                  showToast('Toque no mapa para adicionar pontos da rota.');
                }}
                onSaveDraftRoute={() => setPendingSaveRoute('draft')}
                onCancelDraftRoute={() => {
                  setDraftRoutePoints([]);
                  setMapTool('navegar');
                }}
                onSelectRoute={(route) => {
                  setActiveRouteId(route ? route.id : null);
                  if (route && route.points.length >= 2) {
                    requestCamera(route.points[0], undefined, route.points);
                  }
                }}
                onDeleteRoute={(id) => {
                  setRoutes((prev) => prev.filter((r) => r.id !== id));
                  if (activeRouteId === id) setActiveRouteId(null);
                  showToast('Rota removida.');
                }}
                onImportRoute={(rt) => {
                  setRoutes((prev) => [rt, ...prev]);
                  setActiveRouteId(rt.id);
                  requestCamera(rt.points[0], undefined, rt.points);
                  showToast(`Rota "${rt.name}" importada.`);
                }}
              />
            )}
            {activeTab === 'offline' && (
              <OfflinePanel
                isOnline={isOnline}
                useOfflineChart={manualOfflineChart}
                onToggleOfflineChart={(v) => setManualOfflineChart(v)}
                center={gps ? {lat: gps.lat, lng: gps.lng} : center}
                waypoints={waypoints}
                routes={routes}
                weather={weather}
                packs={packs}
                unit={unit}
                onChangeUnit={setUnit}
                onCreatePack={handleCreatePack}
                onFocusPack={(pack) => {
                  requestCamera(pack.center, 12);
                  setActiveTab('mapa');
                }}
                onDeletePack={(id) => setPacks((prev) => prev.filter((p) => p.id !== id))}
                onImportBackup={handleImportBackup}
                gpsPermission={gpsPermission}
                notificationPermission={notificationPermission}
                onRequestAllPermissions={handleRequestAllPermissions}
              />
            )}
          </aside>
        )}

        {/* Map Canvas Viewport (Always fills remaining space, never collapsed) */}
        <div className="relative min-h-0 min-w-0 flex-1">
          {showOfflineChart ? (
            <OfflineVectorChart
              center={center}
              gps={gps}
              waypoints={waypoints}
              selectedWaypointId={selectedWaypointId}
              onSelectWaypoint={(wp) => setSelectedWaypointId(wp ? wp.id : null)}
              onMapClickCoord={handleMapClickCoord}
              activeTool={mapTool}
              rulerPoints={rulerPoints}
              draftRoutePoints={draftRoutePoints}
              recordedPoints={recordedPoints}
              activeRoute={activeRoute}
              unit={unit}
              isDark={isDark}
            />
          ) : (
            <APIProvider apiKey={mapsApiKey} language="pt-BR" region="BR" libraries={['marker']}>
              <RiverGoogleMap
                center={center}
                mapView={mapView}
                activeTool={mapTool}
                gps={gps}
                waypoints={waypoints}
                selectedWaypointId={selectedWaypointId}
                onSelectWaypoint={(wp) => setSelectedWaypointId(wp ? wp.id : null)}
                onMapClickCoord={handleMapClickCoord}
                rulerPoints={rulerPoints}
                draftRoutePoints={draftRoutePoints}
                isRecording={isRecording}
                recordedPoints={recordedPoints}
                activeRoute={activeRoute}
                cameraRequest={cameraRequest}
                isDark={isDark}
              />
            </APIProvider>
          )}

          {/* Top-Left Floating Compact Telemetry Strip (GPS, Pressure, Moon) */}
          <div className="pointer-events-none absolute left-3 right-16 top-3 z-20 flex flex-col items-start gap-2 sm:right-auto sm:max-w-[540px]">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'clima' ? 'mapa' : 'clima')}
              className="pointer-events-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-slate-200/90 bg-white/92 px-3 py-2 text-left text-xs text-slate-800 shadow-sm backdrop-blur-md transition-colors hover:bg-white dark:border-slate-700/90 dark:bg-slate-900/90 dark:text-slate-100"
            >
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                <Compass className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" />
                {gps ? formatSpeed(gps.speedMps, unit) : 'GPS'}
                {gps?.headingDeg !== null && gps?.headingDeg !== undefined
                  ? ` ${Math.round(gps.headingDeg)}°`
                  : ''}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                {weather ? `${weather.pressureHpa.toFixed(0)} hPa` : '— hPa'}
                {pressureIsDropping && (
                  <ArrowDown className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                )}
                {pressureIsRising && (
                  <ArrowUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                )}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <MoonGlyph fraction={moon.fraction} size={16} />
                <span>{moon.name}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {moon.illuminationPercent}%
                </span>
              </span>
              {!isOnline && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </span>
                </>
              )}
            </button>

            {/* Real-time GPS coordinates line */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-white/85 px-2.5 py-1 font-mono text-[10px] text-slate-600 tabular-nums shadow-xs backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/82 dark:text-slate-300">
              <span>
                {gps
                  ? `${formatCoords(gps.lat, gps.lng)}${
                      gps.accuracyMeters ? ` · ±${Math.round(gps.accuracyMeters)} m` : ''
                    }`
                  : gpsError || `Centro: ${formatCoords(center.lat, center.lng)}`}
                {weather && ` · ${getPressureTrendLabel(weather.pressureTrend)}`}
              </span>
              {!gps && (gpsPermission === 'denied' || gpsIssue === 'disabled') && (
                <button
                  type="button"
                  onClick={() => {
                    setGpsPromptDismissed(false);
                    if (gpsPermission === 'denied') {
                      requestNativeAndroidPermissions();
                    }
                    startGpsWatch();
                  }}
                  className="font-sans text-[10px] font-semibold text-cyan-700 underline hover:text-cyan-800 dark:text-cyan-400"
                >
                  {gpsIssue === 'disabled' ? 'Ligar GPS' : 'Ativar GPS'}
                </button>
              )}
            </div>

            {/* Active Storm Alert Banner (Only rendered when real alerts exist) */}
            {weather && weather.alerts.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('clima')}
                className={`pointer-events-auto inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium shadow-sm backdrop-blur-md ${
                  hasSevereAlert
                    ? 'border-rose-300 bg-rose-50/95 text-rose-900 dark:border-rose-800 dark:bg-rose-950/90 dark:text-rose-100'
                    : 'border-amber-300 bg-amber-50/95 text-amber-900 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-100'
                }`}
              >
                <TriangleAlert className="h-4 w-4 shrink-0" />
                <span className="truncate">{weather.alerts[0].title}</span>
              </button>
            )}
          </div>

          {/* Right Floating Tool Dock (44px touch targets) */}
          <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
            <div className="flex flex-col gap-1 rounded-xl border border-slate-200/90 bg-white/92 p-1 shadow-sm backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/90">
              <button
                type="button"
                onClick={handleCenterOnGps}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                title="Centralizar no GPS"
                aria-label="Centralizar no GPS"
              >
                <LocateFixed className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setMapTool((t) => (t === 'regua' ? 'navegar' : 'regua'))}
                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                  mapTool === 'regua'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                title="Régua de distância"
                aria-label="Régua de distância"
              >
                <Ruler className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setMapTool((t) => (t === 'ponto' ? 'navegar' : 'ponto'))}
                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                  mapTool === 'ponto'
                    ? 'bg-cyan-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                title="Marcar ponto no mapa"
                aria-label="Marcar ponto no mapa"
              >
                <MapPinPlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setMapTool((t) => (t === 'rota' ? 'navegar' : 'rota'))}
                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                  mapTool === 'rota'
                    ? 'bg-cyan-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                title="Desenhar rota"
                aria-label="Desenhar rota"
              >
                <RouteIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex flex-col gap-1 rounded-xl border border-slate-200/90 bg-white/92 p-1 shadow-sm backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/90">
              {!showOfflineChart && (
                <button
                  type="button"
                  onClick={() => setShowLayerMenu((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  title="Camada do mapa"
                  aria-label="Camada do mapa"
                >
                  <Layers className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setManualOfflineChart((v) => !v)}
                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                  manualOfflineChart
                    ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                title={manualOfflineChart ? 'Voltar ao Google Maps' : 'Abrir Carta Vetorial Offline'}
                aria-label="Alternar carta offline"
              >
                <WifiOff className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                title={isDark ? 'Modo dia' : 'Modo noite'}
                aria-label="Alternar modo dia e noite"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {showLayerMenu && !showOfflineChart && (
                <div className="absolute right-12 top-0 w-32 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  {MAP_VIEWS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setMapView(v.id);
                        setShowLayerMenu(false);
                      }}
                      className={`block w-full rounded-lg px-3 py-2 text-left text-xs font-medium ${
                        mapView === v.id
                          ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Active Tool Hint / Ruler Bar */}
          {(mapTool === 'regua' || rulerPoints.length > 0) && (
            <div className="absolute bottom-4 left-3 right-3 z-20 mx-auto max-w-lg rounded-2xl border border-amber-300 bg-white/95 p-3 shadow-lg backdrop-blur-md lg:bottom-5 dark:border-amber-700/70 dark:bg-slate-900/95">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Régua de distância
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {formatDistance(rulerTotalMeters, unit)}
                    </span>
                    {rulerLastSegment && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Rumo {Math.round(rulerLastSegment.bearing)}°{' '}
                          {bearingToCardinal(rulerLastSegment.bearing)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatEta(rulerTotalMeters, gps?.speedMps ?? null)}</span>
                      </>
                    )}
                    {rulerPoints.length === 0 && (
                      <span>Toque em dois ou mais pontos no mapa</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {rulerPoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRulerPoints((p) => p.slice(0, -1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      aria-label="Desfazer último ponto da régua"
                    >
                      <Undo2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRulerPoints([]);
                      setMapTool('navegar');
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Fechar régua"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Manual Route Draft Bar */}
          {mapTool === 'rota' && (
            <div className="absolute bottom-4 left-3 right-3 z-20 mx-auto max-w-lg rounded-2xl border border-cyan-300 bg-white/95 p-3 shadow-lg backdrop-blur-md lg:bottom-5 dark:border-cyan-700/70 dark:bg-slate-900/95">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Desenhando rota
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                    {draftRoutePoints.length} pontos · {formatDistance(draftRouteDistanceMeters, unit)}
                    {draftRoutePoints.length === 0 && ' · Toque no mapa'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={draftRoutePoints.length < 2}
                    onClick={() => setPendingSaveRoute('draft')}
                    className="min-h-[36px] rounded-lg bg-cyan-700 px-3 text-xs font-medium text-white disabled:opacity-40"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftRoutePoints([]);
                      setMapTool('navegar');
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Cancelar desenho"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Point Placement Prompt */}
          {mapTool === 'ponto' && (
            <div className="pointer-events-none absolute bottom-4 left-3 right-3 z-20 mx-auto max-w-sm rounded-xl border border-cyan-300 bg-white/95 px-4 py-2.5 text-center text-xs font-medium text-slate-900 shadow-lg backdrop-blur-md lg:bottom-5 dark:border-cyan-700 dark:bg-slate-900/95 dark:text-white">
              Toque no mapa para registrar um ponto de pesca ou marco
            </div>
          )}

          {/* Selected Waypoint Quick Card */}
          {selectedWaypoint && mapTool === 'navegar' && rulerPoints.length === 0 && (
            <div className="absolute bottom-4 left-3 right-3 z-20 mx-auto max-w-md rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur-md lg:bottom-5 dark:border-slate-700 dark:bg-slate-900/95">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedWaypoint.name}
                  </h3>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {selectedWpMetrics
                      ? `${formatDistance(selectedWpMetrics.dist, unit)} · ${Math.round(
                          selectedWpMetrics.bearing,
                        )}° ${bearingToCardinal(selectedWpMetrics.bearing)}`
                      : formatCoords(selectedWaypoint.lat, selectedWaypoint.lng)}
                  </div>
                  {(selectedWaypoint.species || selectedWaypoint.bait) && (
                    <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      {selectedWaypoint.species ? `Espécie: ${selectedWaypoint.species}` : ''}
                      {selectedWaypoint.species && selectedWaypoint.bait ? ' · ' : ''}
                      {selectedWaypoint.bait ? `Isca: ${selectedWaypoint.bait}` : ''}
                    </div>
                  )}
                  {selectedWaypoint.notes && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {selectedWaypoint.notes}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedWaypointId(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Fechar detalhes"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => handleMeasureToWaypoint(selectedWaypoint)}
                  className="inline-flex items-center gap-1 text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Traçar distância
                </button>
                <a
                  href={buildGoogleMapsLink(selectedWaypoint.lat, selectedWaypoint.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Google Maps
                </a>
                <button
                  type="button"
                  onClick={() => handleDeleteWaypoint(selectedWaypoint.id)}
                  className="ml-auto inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </button>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div className="pointer-events-none absolute left-1/2 top-28 z-40 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
              {toast}
            </div>
          )}
        </div>

        {/* Mobile Bottom Sheet Drawer */}
        {activeTab !== 'mapa' && (
          <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex max-h-[78vh] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl lg:hidden dark:border-slate-700 dark:bg-[#111b24]">
            <div className="flex shrink-0 items-center justify-center py-2.5">
              <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('mapa')}
              className="absolute right-3 top-2 flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Voltar ao mapa"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="calha-scroll flex-1 overflow-y-auto px-4 pt-1">
              {activeTab === 'clima' && (
                <WeatherMoonPanel
                  weather={weather}
                  loading={weatherLoading}
                  error={weatherError}
                  isOnline={isOnline}
                  onRefresh={() => loadWeatherFor(gps ? {lat: gps.lat, lng: gps.lng} : center, true)}
                />
              )}
              {activeTab === 'pontos' && (
                <WaypointsPanel
                  waypoints={waypoints}
                  gps={gps}
                  referenceCenter={center}
                  unit={unit}
                  onAddNew={() => setPendingWaypointCoord(gps ? {lat: gps.lat, lng: gps.lng} : center)}
                  onFocusWaypoint={(wp) => {
                    setSelectedWaypointId(wp.id);
                    requestCamera({lat: wp.lat, lng: wp.lng}, 15);
                    setActiveTab('mapa');
                  }}
                  onMeasureToWaypoint={handleMeasureToWaypoint}
                  onDeleteWaypoint={handleDeleteWaypoint}
                />
              )}
              {activeTab === 'rotas' && (
                <RoutesPanel
                  routes={routes}
                  activeRouteId={activeRouteId}
                  gps={gps}
                  unit={unit}
                  isRecording={isRecording}
                  recordedCount={recordedPoints.length}
                  recordedDistanceMeters={recordedDistanceMeters}
                  draftRouteCount={draftRoutePoints.length}
                  draftRouteDistanceMeters={draftRouteDistanceMeters}
                  onStartRecording={() => {
                    setRecordedPoints(gps ? [{lat: gps.lat, lng: gps.lng}] : []);
                    setIsRecording(true);
                    setActiveTab('mapa');
                    showToast('Gravação GPS iniciada.');
                  }}
                  onStopAndSaveRecording={() => {
                    if (recordedPoints.length < 2) {
                      setIsRecording(false);
                      setRecordedPoints([]);
                      showToast('Trajeto muito curto para salvar.');
                      return;
                    }
                    setPendingSaveRoute('recorded');
                  }}
                  onStartDrawingRoute={() => {
                    setMapTool('rota');
                    setActiveTab('mapa');
                    showToast('Toque no mapa para adicionar pontos da rota.');
                  }}
                  onSaveDraftRoute={() => setPendingSaveRoute('draft')}
                  onCancelDraftRoute={() => {
                    setDraftRoutePoints([]);
                    setMapTool('navegar');
                  }}
                  onSelectRoute={(route) => {
                    setActiveRouteId(route ? route.id : null);
                    if (route && route.points.length >= 2) {
                      requestCamera(route.points[0], undefined, route.points);
                      setActiveTab('mapa');
                    }
                  }}
                  onDeleteRoute={(id) => {
                    setRoutes((prev) => prev.filter((r) => r.id !== id));
                    if (activeRouteId === id) setActiveRouteId(null);
                    showToast('Rota removida.');
                  }}
                  onImportRoute={(rt) => {
                    setRoutes((prev) => [rt, ...prev]);
                    setActiveRouteId(rt.id);
                    requestCamera(rt.points[0], undefined, rt.points);
                    setActiveTab('mapa');
                    showToast(`Rota "${rt.name}" importada.`);
                  }}
                />
              )}
              {activeTab === 'offline' && (
                <OfflinePanel
                  isOnline={isOnline}
                  useOfflineChart={manualOfflineChart}
                  onToggleOfflineChart={(v) => {
                    setManualOfflineChart(v);
                    setActiveTab('mapa');
                  }}
                  center={gps ? {lat: gps.lat, lng: gps.lng} : center}
                  waypoints={waypoints}
                  routes={routes}
                  weather={weather}
                  packs={packs}
                  unit={unit}
                  onChangeUnit={setUnit}
                  onCreatePack={handleCreatePack}
                  onFocusPack={(pack) => {
                    requestCamera(pack.center, 12);
                    setActiveTab('mapa');
                  }}
                  onDeletePack={(id) => setPacks((prev) => prev.filter((p) => p.id !== id))}
                  onImportBackup={handleImportBackup}
                  gpsPermission={gpsPermission}
                  notificationPermission={notificationPermission}
                  onRequestAllPermissions={handleRequestAllPermissions}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Save Waypoint / Fishing Spot Modal */}
      {pendingWaypointCoord && (
        <WaypointModal
          initialCoord={pendingWaypointCoord}
          currentPressure={weather?.pressureHpa}
          currentMoonPhase={`${moon.name} (${moon.illuminationPercent}%)`}
          onSave={handleSaveWaypoint}
          onClose={() => setPendingWaypointCoord(null)}
        />
      )}

      {/* Save Route Modal */}
      {pendingSaveRoute && (
        <SaveRouteModal
          pointCount={pendingSaveRoute === 'recorded' ? recordedPoints.length : draftRoutePoints.length}
          distanceMeters={
            pendingSaveRoute === 'recorded' ? recordedDistanceMeters : draftRouteDistanceMeters
          }
          unit={unit}
          sourceLabel={pendingSaveRoute === 'recorded' ? 'Gravação GPS' : 'Rota desenhada'}
          onSave={handleSaveRouteModal}
          onClose={() => setPendingSaveRoute(null)}
        />
      )}

      {/* GPS Disabled / Permission Prompt Message */}
      {!gps && gpsIssue && !gpsPromptDismissed && (
        <GpsPromptDialog
          issue={gpsIssue}
          onRetry={() => {
            setGpsPromptDismissed(false);
            setGpsError('Verificando sinal de GPS…');
            if (gpsIssue === 'denied') {
              requestNativeAndroidPermissions();
            }
            startGpsWatch();
          }}
          onClose={() => setGpsPromptDismissed(true)}
        />
      )}
    </div>
  );
}
