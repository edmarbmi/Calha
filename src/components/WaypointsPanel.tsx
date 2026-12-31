import React, {useMemo, useState} from 'react';
import {
  Anchor,
  Compass,
  ExternalLink,
  Fish,
  Flag,
  Navigation,
  Plus,
  Ruler,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import {
  DistanceUnit,
  GpsReading,
  LatLng,
  Waypoint,
  WaypointCategory,
} from '../types';
import {
  bearingToCardinal,
  buildGoogleMapsLink,
  formatCoords,
  formatDistance,
  haversineDistanceMeters,
  initialBearingDegrees,
} from '../utils/geo';

interface WaypointsPanelProps {
  waypoints: Waypoint[];
  gps: GpsReading | null;
  referenceCenter: LatLng;
  unit: DistanceUnit;
  onAddNew: () => void;
  onFocusWaypoint: (wp: Waypoint) => void;
  onMeasureToWaypoint: (wp: Waypoint) => void;
  onDeleteWaypoint: (id: string) => void;
}

const CATEGORIES: {value: 'todos' | WaypointCategory; label: string}[] = [
  {value: 'todos', label: 'Todos'},
  {value: 'pesca', label: 'Pesca'},
  {value: 'rampa', label: 'Rampas'},
  {value: 'ancoradouro', label: 'Abrigos'},
  {value: 'perigo', label: 'Perigos'},
];

function getCatLabel(cat: WaypointCategory): string {
  switch (cat) {
    case 'pesca':
      return 'Ponto de pesca';
    case 'rampa':
      return 'Rampa';
    case 'ancoradouro':
      return 'Ancoradouro';
    case 'perigo':
      return 'Perigo';
    case 'marco':
      return 'Marco';
  }
}

function CatIcon({cat}: {cat: WaypointCategory}) {
  const cls = 'h-4 w-4';
  switch (cat) {
    case 'pesca':
      return <Fish className={`${cls} text-cyan-700 dark:text-cyan-400`} />;
    case 'rampa':
      return <Navigation className={`${cls} text-emerald-700 dark:text-emerald-400`} />;
    case 'ancoradouro':
      return <Anchor className={`${cls} text-sky-700 dark:text-sky-400`} />;
    case 'perigo':
      return <TriangleAlert className={`${cls} text-rose-700 dark:text-rose-400`} />;
    case 'marco':
      return <Flag className={`${cls} text-slate-600 dark:text-slate-300`} />;
  }
}

export const WaypointsPanel: React.FC<WaypointsPanelProps> = ({
  waypoints,
  gps,
  referenceCenter,
  unit,
  onAddNew,
  onFocusWaypoint,
  onMeasureToWaypoint,
  onDeleteWaypoint,
}) => {
  const [filter, setFilter] = useState<'todos' | WaypointCategory>('todos');
  const [query, setQuery] = useState('');

  const origin = gps ? {lat: gps.lat, lng: gps.lng} : referenceCenter;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return waypoints
      .filter((wp) => (filter === 'todos' ? true : wp.category === filter))
      .filter((wp) => {
        if (!q) return true;
        return (
          wp.name.toLowerCase().includes(q) ||
          (wp.species || '').toLowerCase().includes(q) ||
          (wp.notes || '').toLowerCase().includes(q)
        );
      })
      .map((wp) => ({
        wp,
        dist: haversineDistanceMeters(origin, {lat: wp.lat, lng: wp.lng}),
        bearing: initialBearingDegrees(origin, {lat: wp.lat, lng: wp.lng}),
      }))
      .sort((a, b) => a.dist - b.dist);
  }, [waypoints, filter, query, origin.lat, origin.lng]);

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Pontos e pesca
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {waypoints.length} {waypoints.length === 1 ? 'registro salvo' : 'registros salvos'} neste aparelho
          </p>
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-cyan-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo ponto
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome, espécie ou nota"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
        />
      </div>

      {/* Interactive Filter Segmented Control */}
      <div className="calha-scroll flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        {CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setFilter(c.value)}
            className={`min-h-[34px] shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === c.value
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Nenhum ponto registrado ainda
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Use a ferramenta “Marcar ponto” no mapa ou clique em “Novo ponto” para salvar locais de pesca, rampas e perigos.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {filtered.map(({wp, dist, bearing}) => (
            <div key={wp.id} className="py-3.5 first:pt-1">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                  <CatIcon cat={wp.category} />
                </div>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onFocusWaypoint(wp)}
                    className="block max-w-full truncate text-left text-sm font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300"
                  >
                    {wp.name}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    <span>{getCatLabel(wp.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDistance(dist, unit)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {Math.round(bearing)}° {bearingToCardinal(bearing)}
                    </span>
                  </div>
                  {(wp.species || wp.bait) && (
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {wp.species ? `Espécie: ${wp.species}` : ''}
                      {wp.species && wp.bait ? ' · ' : ''}
                      {wp.bait ? `Isca: ${wp.bait}` : ''}
                    </div>
                  )}
                  {(wp.pressureAtSave || wp.moonPhaseAtSave) && (
                    <div className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {wp.pressureAtSave ? `${wp.pressureAtSave.toFixed(1)} hPa` : ''}
                      {wp.pressureAtSave && wp.moonPhaseAtSave ? ' · ' : ''}
                      {wp.moonPhaseAtSave || ''}
                    </div>
                  )}
                  {wp.notes && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{wp.notes}</p>
                  )}
                  <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
                    {formatCoords(wp.lat, wp.lng)}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => onFocusWaypoint(wp)}
                      className="inline-flex items-center gap-1 text-cyan-700 hover:underline dark:text-cyan-400"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      Ver no mapa
                    </button>
                    <button
                      type="button"
                      onClick={() => onMeasureToWaypoint(wp)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300"
                    >
                      <Ruler className="h-3.5 w-3.5" />
                      Traçar distância
                    </button>
                    <a
                      href={buildGoogleMapsLink(wp.lat, wp.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Maps
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteWaypoint(wp.id)}
                      className="ml-auto inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                      aria-label={`Excluir ${wp.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
