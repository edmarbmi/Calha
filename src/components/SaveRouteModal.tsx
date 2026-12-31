import React, {useState} from 'react';
import {X} from 'lucide-react';
import {DistanceUnit} from '../types';
import {formatDistance} from '../utils/geo';

interface SaveRouteModalProps {
  pointCount: number;
  distanceMeters: number;
  unit: DistanceUnit;
  sourceLabel: string;
  onSave: (name: string) => void;
  onClose: () => void;
}

export const SaveRouteModal: React.FC<SaveRouteModalProps> = ({
  pointCount,
  distanceMeters,
  unit,
  sourceLabel,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || `Rota ${new Date().toLocaleDateString('pt-BR')}`;
    onSave(finalName);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Salvar rota"
    >
      <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Salvar rota
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {sourceLabel} · {pointCount} pontos · {formatDistance(distanceMeters, unit)}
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nome da rota
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Subida até o canal da ilha"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex gap-2.5">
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
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
