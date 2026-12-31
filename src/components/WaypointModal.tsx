import React, {useState} from 'react';
import {X} from 'lucide-react';
import {LatLng, Waypoint, WaypointCategory} from '../types';
import {formatCoords} from '../utils/geo';

interface WaypointModalProps {
  initialCoord: LatLng;
  currentPressure?: number;
  currentMoonPhase?: string;
  onSave: (wp: Waypoint) => void;
  onClose: () => void;
}

const CATEGORY_OPTIONS: {value: WaypointCategory; label: string}[] = [
  {value: 'pesca', label: 'Local de pesca'},
  {value: 'rampa', label: 'Rampa / Embarque'},
  {value: 'ancoradouro', label: 'Ancoradouro'},
  {value: 'perigo', label: 'Perigo / Pedra'},
  {value: 'marco', label: 'Marco'},
];

export const WaypointModal: React.FC<WaypointModalProps> = ({
  initialCoord,
  currentPressure,
  currentMoonPhase,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WaypointCategory>('pesca');
  const [species, setSpecies] = useState('');
  const [bait, setBait] = useState('');
  const [notes, setNotes] = useState('');
  const [latText, setLatText] = useState(initialCoord.lat.toFixed(6));
  const [lngText, setLngText] = useState(initialCoord.lng.toFixed(6));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(latText);
    const lng = parseFloat(lngText);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return;
    }
    onSave({
      id: `wp-${Date.now()}`,
      name: name.trim() || (category === 'pesca' ? 'Ponto de pesca' : 'Ponto no rio'),
      category,
      lat,
      lng,
      createdAt: new Date().toISOString(),
      species: category === 'pesca' && species.trim() ? species.trim() : undefined,
      bait: category === 'pesca' && bait.trim() ? bait.trim() : undefined,
      notes: notes.trim() || undefined,
      pressureAtSave: currentPressure,
      moonPhaseAtSave: currentMoonPhase,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Salvar ponto no mapa"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Registrar ponto no rio
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {formatCoords(parseFloat(latText) || initialCoord.lat, parseFloat(lngText) || initialCoord.lng)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nome do ponto
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Galhada da curva sul"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tipo de registro
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as WaypointCategory)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {category === 'pesca' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Espécie alvo / capturada
                </label>
                <input
                  type="text"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                  placeholder="Ex.: Tucunaré"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Isca utilizada
                </label>
                <input
                  type="text"
                  value={bait}
                  onChange={(e) => setBait(e.target.value)}
                  placeholder="Ex.: Meia-água"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Latitude
              </label>
              <input
                type="number"
                step="any"
                required
                value={latText}
                onChange={(e) => setLatText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Longitude
              </label>
              <input
                type="number"
                step="any"
                required
                value={lngText}
                onChange={(e) => setLngText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Observações
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Correnteza, sombra na margem, acesso..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {(currentPressure || currentMoonPhase) && (
            <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              Salva junto: {currentPressure ? `${currentPressure.toFixed(1)} hPa` : ''}
              {currentPressure && currentMoonPhase ? ' · ' : ''}
              {currentMoonPhase || ''}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl bg-cyan-700 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-800"
            >
              Salvar ponto
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
