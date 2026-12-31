export interface LatLng {
  lat: number;
  lng: number;
}

export type WaypointCategory = 'pesca' | 'ancoradouro' | 'rampa' | 'perigo' | 'marco';

export interface Waypoint {
  id: string;
  name: string;
  category: WaypointCategory;
  lat: number;
  lng: number;
  createdAt: string;
  notes?: string;
  species?: string;
  bait?: string;
  waterCondition?: string;
  pressureAtSave?: number;
  moonPhaseAtSave?: string;
}

export interface SavedRoute {
  id: string;
  name: string;
  points: LatLng[];
  distanceMeters: number;
  createdAt: string;
  notes?: string;
  source: 'gravada' | 'desenhada' | 'importada' | 'compartilhada';
}

export interface WeatherAlertItem {
  id: string;
  title: string;
  severity: 'EXTREME' | 'SEVERE' | 'MODERATE' | 'MINOR' | 'UNKNOWN';
  areaName: string;
  description?: string;
  instruction?: string;
  sourceName?: string;
  sourceUri?: string;
  isDerivedFromTelemetry?: boolean;
}

export interface HourlyWeatherPoint {
  timeIso: string;
  label: string;
  tempC: number;
  pressureHpa: number;
  windKmh: number;
  gustKmh: number;
  precipProb: number;
  thunderProb: number;
  conditionText: string;
}

export type PressureTrend =
  | 'caindo_rapido'
  | 'caindo'
  | 'estavel'
  | 'subindo'
  | 'subindo_rapido';

export interface WeatherSnapshot {
  lat: number;
  lng: number;
  fetchedAt: string;
  source: 'google' | 'open-meteo';
  conditionText: string;
  tempC: number;
  feelsLikeC: number;
  humidityPercent: number;
  pressureHpa: number;
  pressureTrend: PressureTrend;
  pressureDelta3h: number;
  windKmh: number;
  gustKmh: number;
  windDeg: number;
  windCardinal: string;
  precipProbPercent: number;
  precipMm: number;
  thunderstormProbPercent: number;
  cloudCoverPercent: number;
  visibilityKm: number | null;
  hourly: HourlyWeatherPoint[];
  alerts: WeatherAlertItem[];
}

export interface MoonPhaseInfo {
  ageDays: number;
  illuminationPercent: number;
  phaseIndex: number; // 0..7
  name: string;
  fraction: number; // 0..1 synodic cycle
  isWaxing: boolean;
  fishingRating: 'Muito alta' | 'Alta' | 'Moderada' | 'Baixa';
  fishingAdvice: string;
  nextFullMoon: Date;
  nextNewMoon: Date;
}

export interface SolunarWindow {
  type: 'Principal' | 'Secundário';
  start: string;
  end: string;
  label: string;
}

export interface GpsReading {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  speedMps: number | null;
  headingDeg: number | null;
  altitudeMeters: number | null;
  timestamp: number;
}

export interface OfflineAreaPack {
  id: string;
  name: string;
  center: LatLng;
  radiusKm: number;
  savedAt: string;
  waypointCount: number;
  routeCount: number;
  weatherSaved: boolean;
}

export type ActiveTab = 'mapa' | 'clima' | 'pontos' | 'rotas' | 'offline';
export type MapTool = 'navegar' | 'regua' | 'ponto' | 'rota';
export type MapViewMode = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';
export type DistanceUnit = 'km' | 'nm';
