import React from 'react';
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CloudRain,
  RefreshCw,
  TriangleAlert,
  Wind,
} from 'lucide-react';
import {HourlyWeatherPoint, PressureTrend, WeatherSnapshot} from '../types';
import {
  getMoonPhaseInfo,
  getSolunarWindows,
  getUpcomingKeyPhases,
} from '../utils/moon';
import {
  getFishingPressureNote,
  getPressureTrendLabel,
} from '../utils/weather';
import {MoonGlyph} from './MoonGlyph';

interface WeatherMoonPanelProps {
  weather: WeatherSnapshot | null;
  loading: boolean;
  error: string | null;
  isOnline: boolean;
  onRefresh: () => void;
}

function TrendIcon({trend}: {trend: PressureTrend}) {
  const cls = 'h-4 w-4';
  switch (trend) {
    case 'caindo_rapido':
      return <ArrowDown className={`${cls} text-rose-600 dark:text-rose-400`} />;
    case 'caindo':
      return <ArrowDownRight className={`${cls} text-amber-600 dark:text-amber-400`} />;
    case 'estavel':
      return <ArrowRight className={`${cls} text-slate-500 dark:text-slate-400`} />;
    case 'subindo':
      return <ArrowUpRight className={`${cls} text-emerald-600 dark:text-emerald-400`} />;
    case 'subindo_rapido':
      return <ArrowUp className={`${cls} text-cyan-600 dark:text-cyan-400`} />;
  }
}

const PressureChart: React.FC<{hourly: HourlyWeatherPoint[]}> = ({hourly}) => {
  if (hourly.length < 2) return null;
  const slice = hourly.slice(0, 18);
  const pressures = slice.map((p) => p.pressureHpa);
  const minP = Math.floor(Math.min(...pressures) - 1);
  const maxP = Math.ceil(Math.max(...pressures) + 1);
  const range = Math.max(2, maxP - minP);

  const w = 320;
  const h = 92;
  const padX = 8;
  const padY = 12;

  const pts = slice.map((pt, i) => {
    const x = padX + (i / (slice.length - 1)) * (w - padX * 2);
    const y = padY + (1 - (pt.pressureHpa - minP) / range) * (h - padY * 2 - 14);
    return {x, y, pt};
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${h - 14} L${pts[0].x.toFixed(1)},${h - 14} Z`;

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full overflow-visible">
        <defs>
          <linearGradient id="calhaPressureFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0891b2" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0891b2" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#calhaPressureFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#0891b2"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {pts
          .filter((_, idx) => idx === 0 || idx === 6 || idx === 12 || idx === pts.length - 1)
          .map((p) => (
            <g key={p.pt.timeIso}>
              <circle cx={p.x} cy={p.y} r={3} fill="#0891b2" />
              <text
                x={p.x}
                y={h - 1}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] dark:fill-slate-400"
                fontFamily="JetBrains Mono, monospace"
              >
                {p.pt.label}
              </text>
            </g>
          ))}
      </svg>
      <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
        <span>Mín. {minP.toFixed(0)} hPa</span>
        <span>Máx. {maxP.toFixed(0)} hPa</span>
      </div>
    </div>
  );
};

export const WeatherMoonPanel: React.FC<WeatherMoonPanelProps> = ({
  weather,
  loading,
  error,
  isOnline,
  onRefresh,
}) => {
  const now = new Date();
  const moon = getMoonPhaseInfo(now);
  const solunar = getSolunarWindows(now);
  const upcoming = getUpcomingKeyPhases(now);

  return (
    <div className="space-y-6 pb-8">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Clima e fase lunar
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {weather
              ? `${weather.source === 'google' ? 'Google Weather API' : 'Open-Meteo'} · Atualizado às ${new Date(
                  weather.fetchedAt,
                ).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}${
                  !isOnline ? ' · Cache offline' : ''
                }`
              : 'Consultando condições meteorológicas'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || !isOnline}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
          {error}
        </div>
      )}

      {/* Storm Alerts */}
      {weather && weather.alerts.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold text-rose-700 dark:text-rose-400">
            Alertas ativos ({weather.alerts.length})
          </h3>
          {weather.alerts.map((alert) => (
            <div
              key={alert.id}
              className={`rounded-xl border p-3.5 ${
                alert.severity === 'SEVERE' || alert.severity === 'EXTREME'
                  ? 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800/80 dark:bg-rose-950/45 dark:text-rose-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold">{alert.title}</div>
                  {alert.description && (
                    <p className="text-xs leading-relaxed opacity-90">{alert.description}</p>
                  )}
                  {alert.instruction && (
                    <p className="text-xs font-medium leading-relaxed">{alert.instruction}</p>
                  )}
                  {alert.sourceName && alert.sourceUri && (
                    <p className="pt-1 text-[11px] opacity-80">
                      Fonte:{' '}
                      <a
                        href={alert.sourceUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                      >
                        {alert.sourceName}
                      </a>
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Current Weather Summary */}
      {weather ? (
        <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="font-display text-4xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {weather.tempC.toFixed(1)}°C
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {weather.conditionText} · Sensação {weather.feelsLikeC.toFixed(1)}°C
              </div>
            </div>
            <div className="text-right text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <div>Umidade {weather.humidityPercent}%</div>
              <div className="mt-1">Chuva {weather.precipProbPercent}%</div>
              {weather.thunderstormProbPercent > 0 && (
                <div className="mt-1 text-amber-700 dark:text-amber-300">
                  Trovoada {weather.thunderstormProbPercent}%
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-slate-800/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Wind className="h-3.5 w-3.5" />
                Vento e rajadas
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums dark:text-white">
                {weather.windKmh.toFixed(0)} km/h {weather.windCardinal}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                Rajadas até {weather.gustKmh.toFixed(0)} km/h
              </div>
            </div>

            <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-slate-800/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <CloudRain className="h-3.5 w-3.5" />
                Precipitação
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums dark:text-white">
                {weather.precipMm.toFixed(1)} mm
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                Nuvens {weather.cloudCoverPercent}%
              </div>
            </div>
          </div>

          {/* Barometric Pressure Block */}
          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pressão atmosférica
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                <TrendIcon trend={weather.pressureTrend} />
                {getPressureTrendLabel(weather.pressureTrend)}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-white">
                {weather.pressureHpa.toFixed(1)}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">hPa</span>
              <span className="ml-auto font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {weather.pressureDelta3h >= 0 ? '+' : ''}
                {weather.pressureDelta3h.toFixed(1)} hPa em 3h
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {getFishingPressureNote(weather.pressureHpa, weather.pressureTrend)}
            </p>
            <PressureChart hourly={weather.hourly} />
          </div>

          {/* Hourly Wind & Rain Outlook */}
          {weather.hourly.length > 0 && (
            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Previsão por hora
              </h3>
              <div className="calha-scroll mt-3 flex gap-2.5 overflow-x-auto pb-2">
                {weather.hourly.slice(0, 12).map((hr) => (
                  <div
                    key={hr.timeIso}
                    className="flex min-w-[68px] shrink-0 flex-col items-center rounded-xl bg-slate-100/80 px-2 py-2.5 text-center dark:bg-slate-800/70"
                  >
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {hr.label}
                    </span>
                    <span className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                      {Math.round(hr.tempC)}°
                    </span>
                    <span className="mt-1 text-[10px] text-cyan-700 tabular-nums dark:text-cyan-300">
                      {hr.precipProb}% chuva
                    </span>
                    <span className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                      {Math.round(hr.windKmh)} km/h
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="border-t border-slate-200 pt-5 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {loading ? 'Carregando meteorologia em tempo real…' : 'Sem dados meteorológicos salvos para esta região ainda.'}
        </div>
      )}

      {/* Moon Phase & Solunar (100% Offline Astronomical Calculation) */}
      <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <MoonGlyph fraction={moon.fraction} size={64} className="shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {moon.name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {moon.illuminationPercent}% iluminada · Idade {moon.ageDays.toFixed(1)} dias ·{' '}
              {moon.isWaxing ? 'Crescente' : 'Minguante'}
            </p>
            <p className="mt-1 text-xs font-medium text-cyan-700 dark:text-cyan-300">
              Atividade de pesca: {moon.fishingRating}
            </p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {moon.fishingAdvice}
        </p>

        {/* Solunar feeding windows */}
        <div>
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Janelas solunares estimadas hoje
          </h4>
          <div className="mt-2 divide-y divide-slate-200/80 dark:divide-slate-800">
            {solunar.map((w) => (
              <div key={`${w.type}-${w.start}`} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{w.type}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{w.label}</span>
                </div>
                <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                  {w.start}–{w.end}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming key phases */}
        <div>
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Próximas fases lunares
          </h4>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {upcoming.map((p) => (
              <div key={p.name} className="flex items-baseline justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">{p.name}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                  {p.date.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
