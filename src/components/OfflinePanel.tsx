import React, {useRef, useState} from 'react';
import {
  Compass,
  Download,
  HardDrive,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {
  DistanceUnit,
  LatLng,
  OfflineAreaPack,
  SavedRoute,
  Waypoint,
  WeatherSnapshot,
} from '../types';
import {formatCoords} from '../utils/geo';

interface OfflinePanelProps {
  isOnline: boolean;
  useOfflineChart: boolean;
  onToggleOfflineChart: (val: boolean) => void;
  center: LatLng;
  waypoints: Waypoint[];
  routes: SavedRoute[];
  weather: WeatherSnapshot | null;
  packs: OfflineAreaPack[];
  unit: DistanceUnit;
  onChangeUnit: (u: DistanceUnit) => void;
  onCreatePack: (name: string, radiusKm: number) => void;
  onFocusPack: (pack: OfflineAreaPack) => void;
  onDeletePack: (id: string) => void;
  onImportBackup: (data: {waypoints?: Waypoint[]; routes?: SavedRoute[]}) => void;
  gpsPermission: 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';
  notificationPermission: 'granted' | 'default' | 'denied' | 'unsupported';
  onRequestAllPermissions: () => void;
}

export const OfflinePanel: React.FC<OfflinePanelProps> = ({
  isOnline,
  useOfflineChart,
  onToggleOfflineChart,
  center,
  waypoints,
  routes,
  weather,
  packs,
  unit,
  onChangeUnit,
  onCreatePack,
  onFocusPack,
  onDeletePack,
  onImportBackup,
  gpsPermission,
  notificationPermission,
  onRequestAllPermissions,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [packName, setPackName] = useState('');
  const [radiusKm, setRadiusKm] = useState(15);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSavePack = (e: React.FormEvent) => {
    e.preventDefault();
    const label = packName.trim() || `Trecho ${new Date().toLocaleDateString('pt-BR')}`;
    onCreatePack(label, radiusKm);
    setPackName('');
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        app: 'Calha',
        exportedAt: new Date().toISOString(),
        waypoints,
        routes,
        packs,
        weatherCache: weather,
      },
      null,
      2,
    );
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calha-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        waypoints?: Waypoint[];
        routes?: SavedRoute[];
      };
      onImportBackup(parsed);
      setBackupMessage('Backup restaurado com sucesso.');
    } catch {
      setBackupMessage('Arquivo de backup inválido.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Modo offline e ajustes
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Prepare seus pontos, rotas e último boletim meteorológico para navegar em áreas sem sinal.
        </p>
      </div>

      {/* Connectivity & Chart Mode */}
      <div className="rounded-xl bg-slate-100/80 p-4 dark:bg-slate-800/70">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
            <span>{isOnline ? 'Conectado' : 'Sem internet'}</span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Somente GPS
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Quando não há sinal no rio, use a Carta Vetorial Offline: ela exibe sua posição GPS real, bússola, grade de coordenadas, pontos de pesca, rotas e régua de distância sem depender de internet.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onToggleOfflineChart(false)}
            className={`min-h-[38px] rounded-md text-xs font-medium transition-colors ${
              !useOfflineChart
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Google Maps
          </button>
          <button
            type="button"
            onClick={() => onToggleOfflineChart(true)}
            className={`min-h-[38px] rounded-md text-xs font-medium transition-colors ${
              useOfflineChart
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Carta Offline
          </button>
        </div>
      </div>

      {/* PWA Install UI */}
      {!isInstalled && (isInstallable || isIOS) && (
        <section className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-4 dark:border-cyan-800/70 dark:bg-cyan-950/30">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Instalar no celular
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Instale o Calha na tela inicial para abrir mesmo sem conexão durante suas pescarias.
              </p>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Instalar aplicativo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((s) => !s)}
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-cyan-700 px-3 py-1.5 text-xs font-medium text-cyan-800 dark:border-cyan-400 dark:text-cyan-300"
                >
                  Como instalar no iPhone / iPad
                </button>
              )}
              {showIOSGuide && (
                <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  1. Toque no ícone <strong>Compartilhar</strong> na barra do Safari.
                  <br />
                  2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Permissions Status & One-Tap Request */}
      <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Permissões do aplicativo
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Necessárias para GPS, rotas e alertas de tempestade
            </p>
          </div>
          {(gpsPermission !== 'granted' || notificationPermission !== 'granted') && (
            <button
              type="button"
              onClick={onRequestAllPermissions}
              className="min-h-[36px] shrink-0 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-800 whitespace-nowrap"
            >
              Permitir
            </button>
          )}
        </div>
        <div className="mt-3 divide-y divide-slate-200/80 text-xs dark:divide-slate-800">
          <div className="flex items-center justify-between py-2">
            <span className="text-slate-700 dark:text-slate-300">Localização GPS</span>
            <span
              className={`font-medium ${
                gpsPermission === 'granted'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : gpsPermission === 'denied'
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {gpsPermission === 'granted'
                ? 'Permitida'
                : gpsPermission === 'denied'
                  ? 'Bloqueada'
                  : gpsPermission === 'unsupported'
                    ? 'Indisponível'
                    : 'Pendente'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-slate-700 dark:text-slate-300">Notificações</span>
            <span
              className={`font-medium ${
                notificationPermission === 'granted'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : notificationPermission === 'denied'
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {notificationPermission === 'granted'
                ? 'Permitida'
                : notificationPermission === 'denied'
                  ? 'Bloqueada'
                  : notificationPermission === 'unsupported'
                    ? 'Indisponível'
                    : 'Pendente'}
            </span>
          </div>
        </div>
        {(gpsPermission === 'denied' ||
          notificationPermission === 'denied' ||
          notificationPermission === 'unsupported') && (
          <p className="mt-2 rounded-lg bg-slate-100/80 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            Para habilitar Localização e Notificações no Android: gere o APK novamente usando <code>android/app/src/main/AndroidManifest.xml</code> (<code>ACCESS_FINE_LOCATION</code>, <code>ACCESS_COARSE_LOCATION</code> e <code>POST_NOTIFICATIONS</code>) e <code>MainActivity.java</code>. Em apps do PWABuilder, libere também em <strong>Configurações → Apps → Chrome → Permissões</strong>.
          </p>
        )}
      </section>

      {/* Units preference */}
      <section className="flex items-center justify-between border-t border-slate-200 pt-5 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Unidade de distância
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Usada na régua, rotas e velocidade GPS
          </p>
        </div>
        <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => onChangeUnit('km')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
              unit === 'km'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            km
          </button>
          <button
            type="button"
            onClick={() => onChangeUnit('nm')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
              unit === 'nm'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            MN / nós
          </button>
        </div>
      </section>

      {/* Save Offline Area Pack */}
      <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Salvar área para navegação offline
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Armazena pontos, rotas e último boletim meteorológico na região atual ({formatCoords(center.lat, center.lng)}).
        </p>

        <form onSubmit={handleSavePack} className="mt-3 space-y-2.5">
          <input
            type="text"
            value={packName}
            onChange={(e) => setPackName(e.target.value)}
            placeholder="Nome do trecho (ex.: Alto Rio Paraná)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
          />
          <div className="flex items-center gap-3">
            <label className="flex-1 text-xs text-slate-600 dark:text-slate-300">
              Raio de referência: <strong className="font-mono tabular-nums">{radiusKm} km</strong>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="mt-1 w-full accent-cyan-700"
              />
            </label>
            <button
              type="submit"
              className="min-h-[42px] shrink-0 rounded-xl bg-cyan-700 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-800 whitespace-nowrap"
            >
              Salvar área
            </button>
          </div>
        </form>

        {packs.length > 0 && (
          <div className="mt-4 divide-y divide-slate-200/80 dark:divide-slate-800">
            {packs.map((pack) => (
              <div key={pack.id} className="flex items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onFocusPack(pack)}
                    className="block max-w-full truncate text-left text-sm font-medium text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300"
                  >
                    {pack.name}
                  </button>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    Raio {pack.radiusKm} km · {pack.waypointCount} pts · {pack.routeCount} rotas
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onFocusPack(pack)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-cyan-700 hover:bg-slate-100 dark:text-cyan-400 dark:hover:bg-slate-800"
                    aria-label={`Abrir ${pack.name} na carta`}
                  >
                    <Compass className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePack(pack.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-slate-100 dark:text-rose-400 dark:hover:bg-slate-800"
                    aria-label={`Remover ${pack.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full Local Backup */}
      <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Backup dos registros
        </h3>
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Restaurar JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
        {backupMessage && (
          <p className="mt-2 text-xs text-cyan-700 dark:text-cyan-300">{backupMessage}</p>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          O Google Maps online é exibido conforme os Termos de Uso da plataforma; a Carta Vetorial Offline mantém suas próprias coordenadas, rotas e pontos salvos sem download em massa de imagens de mapa.
        </p>
      </section>
    </div>
  );
};
