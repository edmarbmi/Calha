import React, {useRef, useState} from 'react';
import {
  Check,
  Download,
  Navigation,
  PenTool,
  Radio,
  Share2,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {DistanceUnit, GpsReading, SavedRoute} from '../types';
import {
  buildRouteShareUrl,
  exportRouteToGpx,
  formatDistance,
  formatEta,
  parseGpxToPoints,
  totalPathDistanceMeters,
} from '../utils/geo';

interface RoutesPanelProps {
  routes: SavedRoute[];
  activeRouteId: string | null;
  gps: GpsReading | null;
  unit: DistanceUnit;
  isRecording: boolean;
  recordedCount: number;
  recordedDistanceMeters: number;
  draftRouteCount: number;
  draftRouteDistanceMeters: number;
  onStartRecording: () => void;
  onStopAndSaveRecording: () => void;
  onStartDrawingRoute: () => void;
  onSaveDraftRoute: () => void;
  onCancelDraftRoute: () => void;
  onSelectRoute: (route: SavedRoute | null) => void;
  onDeleteRoute: (id: string) => void;
  onImportRoute: (route: SavedRoute) => void;
}

export const RoutesPanel: React.FC<RoutesPanelProps> = ({
  routes,
  activeRouteId,
  gps,
  unit,
  isRecording,
  recordedCount,
  recordedDistanceMeters,
  draftRouteCount,
  draftRouteDistanceMeters,
  onStartRecording,
  onStopAndSaveRecording,
  onStartDrawingRoute,
  onSaveDraftRoute,
  onCancelDraftRoute,
  onSelectRoute,
  onDeleteRoute,
  onImportRoute,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleShare = async (route: SavedRoute) => {
    const shareUrl = buildRouteShareUrl(route);
    const shareText = `Rota fluvial "${route.name}" (${formatDistance(route.distanceMeters, unit)}) no Calha GPS.`;
    if (navigator.share) {
      try {
        await navigator.share({title: route.name, text: shareText, url: shareUrl});
        return;
      } catch {
        // User canceled or unsupported; fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(route.id);
      setTimeout(() => setCopiedId((prev) => (prev === route.id ? null : prev)), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadGpx = (route: SavedRoute) => {
    const xml = exportRouteToGpx(route);
    const blob = new Blob([xml], {type: 'application/gpx+xml;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${route.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'rota'}.gpx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const parsed = parseGpxToPoints(text);
    if (!parsed) {
      setImportError('Não foi possível ler este arquivo GPX. Verifique se contém ao menos 2 coordenadas.');
      return;
    }
    onImportRoute({
      id: `gpx-${Date.now()}`,
      name: parsed.name,
      points: parsed.points,
      distanceMeters: totalPathDistanceMeters(parsed.points),
      createdAt: new Date().toISOString(),
      source: 'importada',
    });
  };

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Rotas e compartilhamento
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Grave seu trajeto via GPS, desenhe no mapa, compartilhe por link ou exporte em GPX.
        </p>
      </div>

      {/* Primary Recording / Drawing Controls */}
      <div className="grid grid-cols-1 gap-2.5">
        {!isRecording ? (
          <button
            type="button"
            onClick={onStartRecording}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cyan-800"
          >
            <Radio className="h-4 w-4" />
            Gravar trajeto por GPS
          </button>
        ) : (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 dark:border-rose-800 dark:bg-rose-950/40">
            <div className="flex items-center justify-between text-xs font-medium text-rose-800 dark:text-rose-200">
              <span>Gravação GPS ativa</span>
              <span className="font-mono tabular-nums">
                {recordedCount} pts · {formatDistance(recordedDistanceMeters, unit)}
              </span>
            </div>
            <button
              type="button"
              onClick={onStopAndSaveRecording}
              className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Finalizar e salvar rota
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onStartDrawingRoute}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <PenTool className="h-3.5 w-3.5" />
            Desenhar rota
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar GPX
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".gpx,application/gpx+xml,text/xml"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {draftRouteCount > 0 && (
          <div className="rounded-xl border border-cyan-300 bg-cyan-50 p-3 dark:border-cyan-800 dark:bg-cyan-950/40">
            <div className="flex items-center justify-between text-xs text-cyan-900 dark:text-cyan-200">
              <span>Rascunho em andamento</span>
              <span className="font-mono tabular-nums">
                {draftRouteCount} pts · {formatDistance(draftRouteDistanceMeters, unit)}
              </span>
            </div>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={onSaveDraftRoute}
                disabled={draftRouteCount < 2}
                className="min-h-[38px] flex-1 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                Salvar rota
              </button>
              <button
                type="button"
                onClick={onCancelDraftRoute}
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                Limpar
              </button>
            </div>
          </div>
        )}

        {importError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{importError}</p>
        )}
      </div>

      {/* Saved Routes List */}
      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rotas salvas ({routes.length})
          </h3>
          {activeRouteId && (
            <button
              type="button"
              onClick={() => onSelectRoute(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Ocultar do mapa
            </button>
          )}
        </div>

        {routes.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Nenhuma rota salva
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Desenhe pontos no mapa, grave seu trajeto GPS ou importe um arquivo GPX de outros pescadores.
            </p>
          </div>
        ) : (
          <div className="mt-2 divide-y divide-slate-200/80 dark:divide-slate-800">
            {routes.map((route) => {
              const isActive = route.id === activeRouteId;
              return (
                <div key={route.id} className="py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRoute(route)}
                      className={`text-left text-sm font-semibold hover:text-cyan-700 dark:hover:text-cyan-300 ${
                        isActive ? 'text-cyan-700 dark:text-cyan-400' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {route.name}
                    </button>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap dark:text-slate-200">
                      {formatDistance(route.distanceMeters, unit)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {route.points.length} pontos · Estimativa {formatEta(route.distanceMeters, gps?.speedMps ?? null)} ·{' '}
                    {new Date(route.createdAt).toLocaleDateString('pt-BR')}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => onSelectRoute(route)}
                      className="inline-flex items-center gap-1 text-cyan-700 hover:underline dark:text-cyan-400"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {isActive ? 'Exibindo' : 'Mostrar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShare(route)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300"
                    >
                      {copiedId === route.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Link copiado
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5" />
                          Compartilhar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadGpx(route)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      GPX
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoute(route.id)}
                      className="ml-auto inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                      aria-label={`Excluir rota ${route.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
