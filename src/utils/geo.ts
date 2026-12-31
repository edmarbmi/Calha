import {DistanceUnit, LatLng, SavedRoute} from '../types';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function totalPathDistanceMeters(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

export function initialBearingDegrees(from: LatLng, to: LatLng): number {
  const phi1 = toRad(from.lat);
  const phi2 = toRad(to.lat);
  const dLambda = toRad(to.lng - from.lng);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const CARDINALS_PT = ['N', 'NNE', 'NE', 'ENE', 'L', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

export function bearingToCardinal(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  return CARDINALS_PT[idx];
}

export function formatDistance(meters: number, unit: DistanceUnit): string {
  if (unit === 'nm') {
    const nm = meters / 1852;
    if (nm < 0.2) return `${Math.round(meters)} m`;
    return `${nm.toFixed(nm < 10 ? 2 : 1)} MN`;
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toFixed(km < 10 ? 2 : 1)} km`;
}

export function formatSpeed(mps: number | null, unit: DistanceUnit): string {
  if (mps === null || !Number.isFinite(mps) || mps < 0) return '—';
  if (unit === 'nm') {
    return `${(mps * 1.94384).toFixed(1)} nós`;
  }
  return `${(mps * 3.6).toFixed(1)} km/h`;
}

export function formatCoords(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'L' : 'O';
  return `${Math.abs(lat).toFixed(5)}° ${latDir}, ${Math.abs(lng).toFixed(5)}° ${lngDir}`;
}

export function formatEta(meters: number, speedMps: number | null): string {
  const effectiveSpeed = speedMps && speedMps > 0.8 ? speedMps : 25 / 3.6; // fallback 25 km/h boat cruise
  const minutes = Math.round(meters / effectiveSpeed / 60);
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportRouteToGpx(route: SavedRoute): string {
  const trkpts = route.points
    .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"></trkpt>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Calha Navegação Fluvial GPS" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(route.name)}</name>
    <time>${route.createdAt}</time>
  </metadata>
  <trk>
    <name>${escapeXml(route.name)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}

export function parseGpxToPoints(xmlText: string): {name: string; points: LatLng[]} | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const nameEl = doc.querySelector('trk > name') || doc.querySelector('metadata > name') || doc.querySelector('rte > name');
    const name = nameEl?.textContent?.trim() || 'Rota importada';
    const nodeList = doc.querySelectorAll('trkpt, rtept, wpt');
    const points: LatLng[] = [];
    nodeList.forEach((node) => {
      const lat = parseFloat(node.getAttribute('lat') || '');
      const lng = parseFloat(node.getAttribute('lon') || '');
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        points.push({lat, lng});
      }
    });
    if (points.length < 2) return null;
    return {name, points};
  } catch {
    return null;
  }
}

export function buildRouteShareUrl(route: SavedRoute): string {
  const payload = {
    n: route.name,
    p: route.points.map((pt) => [Number(pt.lat.toFixed(5)), Number(pt.lng.toFixed(5))]),
    d: Math.round(route.distanceMeters),
  };
  const json = JSON.stringify(payload);
  const encoded = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = window.location.origin + window.location.pathname;
  return `${base}#rota=${encoded}`;
}

export function decodeSharedRouteFromHash(): SavedRoute | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.includes('rota=')) return null;
    const raw = hash.split('rota=')[1].split('&')[0];
    if (!raw) return null;
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(base64)));
    const parsed = JSON.parse(json) as {n?: string; p?: [number, number][]; d?: number};
    if (!Array.isArray(parsed.p) || parsed.p.length < 2) return null;
    const points: LatLng[] = parsed.p
      .filter((pair) => Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
      .map((pair) => ({lat: pair[0], lng: pair[1]}));
    if (points.length < 2) return null;
    return {
      id: `shared-${Date.now()}`,
      name: (parsed.n || 'Rota compartilhada').slice(0, 80),
      points,
      distanceMeters: parsed.d || totalPathDistanceMeters(points),
      createdAt: new Date().toISOString(),
      source: 'compartilhada',
    };
  } catch {
    return null;
  }
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
