import {
  HourlyWeatherPoint,
  PressureTrend,
  WeatherAlertItem,
  WeatherSnapshot,
} from '../types';
import {bearingToCardinal} from './geo';

const GMP_ATTRIBUTION_HEADER = 'gmp_mcp_codeassist_v1_aistudio';
const WEATHER_CACHE_KEY = 'calha_weather_cache_v1';

export function getCachedWeather(): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WeatherSnapshot;
  } catch {
    return null;
  }
}

export function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function computePressureTrend(delta3h: number): PressureTrend {
  if (delta3h <= -3.0) return 'caindo_rapido';
  if (delta3h <= -1.0) return 'caindo';
  if (delta3h >= 3.0) return 'subindo_rapido';
  if (delta3h >= 1.0) return 'subindo';
  return 'estavel';
}

export function getPressureTrendLabel(trend: PressureTrend): string {
  switch (trend) {
    case 'caindo_rapido':
      return 'Caindo rápido';
    case 'caindo':
      return 'Caindo';
    case 'estavel':
      return 'Estável';
    case 'subindo':
      return 'Subindo';
    case 'subindo_rapido':
      return 'Subindo rápido';
  }
}

function getFishingPressureNote(pressureHpa: number, trend: PressureTrend): string {
  if (trend === 'caindo_rapido') return 'Frente fria ou tempestade se aproximando. Atenção à segurança no rio.';
  if (trend === 'caindo') return 'Pressão em queda leve; frequentemente aumenta a atividade antes da chuva.';
  if (pressureHpa >= 1018) return 'Pressão alta e tempo mais firme; ideal para navegação e visibilidade.';
  if (pressureHpa <= 1008) return 'Pressão baixa; redobre atenção a ventos e mudanças bruscas.';
  return 'Pressão dentro da faixa normal para navegação fluvial.';
}

export {getFishingPressureNote};

function buildDerivedStormAlerts(
  currentPressure: number,
  delta3h: number,
  windKmh: number,
  gustKmh: number,
  thunderProb: number,
  hasStormCode: boolean,
): WeatherAlertItem[] {
  const alerts: WeatherAlertItem[] = [];

  if (hasStormCode || thunderProb >= 65) {
    alerts.push({
      id: 'telemetry-thunder-severe',
      title: 'Alerta de tempestade elétrica',
      severity: 'SEVERE',
      areaName: 'Posição atual',
      description: `Probabilidade de tempestade em ${thunderProb}% com rajadas de até ${Math.round(gustKmh)} km/h.`,
      instruction: 'Evite áreas abertas do rio, recolha varas de carbono e procure abrigo seguro em terra firme.',
      isDerivedFromTelemetry: true,
    });
  } else if (thunderProb >= 40) {
    alerts.push({
      id: 'telemetry-thunder-watch',
      title: 'Risco de trovoadas nas próximas horas',
      severity: 'MODERATE',
      areaName: 'Posição atual',
      description: `Probabilidade de trovoada em ${thunderProb}%. Monitoramento recomendado.`,
      instruction: 'Mantenha rota de retorno definida até a rampa ou ancoradouro mais próximo.',
      isDerivedFromTelemetry: true,
    });
  }

  if (gustKmh >= 45 || windKmh >= 35) {
    alerts.push({
      id: 'telemetry-wind',
      title: 'Rajadas fortes de vento no rio',
      severity: gustKmh >= 60 ? 'SEVERE' : 'MODERATE',
      areaName: 'Posição atual',
      description: `Vento de ${Math.round(windKmh)} km/h com rajadas de até ${Math.round(gustKmh)} km/h. Ondulação elevada em trechos abertos.`,
      instruction: 'Reduza a velocidade, navegue próximo à margem abrigada e verifique coletes salva-vidas.',
      isDerivedFromTelemetry: true,
    });
  }

  if (delta3h <= -3.5 || currentPressure <= 1002) {
    alerts.push({
      id: 'telemetry-pressure-drop',
      title: 'Queda acentuada da pressão atmosférica',
      severity: delta3h <= -5 ? 'SEVERE' : 'MODERATE',
      areaName: 'Posição atual',
      description: `Variação de ${delta3h.toFixed(1)} hPa nas últimas horas (atual: ${currentPressure.toFixed(1)} hPa).`,
      instruction: 'Indicativo clássico de entrada de frente fria ou temporal repentino.',
      isDerivedFromTelemetry: true,
    });
  }

  return alerts;
}

function wmoCodeToText(code: number): {text: string; isStorm: boolean; thunderProb: number} {
  if (code === 0) return {text: 'Céu limpo', isStorm: false, thunderProb: 0};
  if (code === 1) return {text: 'Predominantemente limpo', isStorm: false, thunderProb: 0};
  if (code === 2) return {text: 'Parcialmente nublado', isStorm: false, thunderProb: 5};
  if (code === 3) return {text: 'Nublado', isStorm: false, thunderProb: 10};
  if (code === 45 || code === 48) return {text: 'Neblina sobre o rio', isStorm: false, thunderProb: 0};
  if (code >= 51 && code <= 57) return {text: 'Garoa', isStorm: false, thunderProb: 10};
  if (code >= 61 && code <= 65) return {text: 'Chuva', isStorm: false, thunderProb: code === 65 ? 35 : 15};
  if (code >= 80 && code <= 82) return {text: 'Pancadas de chuva', isStorm: false, thunderProb: code === 82 ? 50 : 25};
  if (code === 95) return {text: 'Tempestade com trovoadas', isStorm: true, thunderProb: 80};
  if (code === 96 || code === 99) return {text: 'Tempestade severa com granizo', isStorm: true, thunderProb: 95};
  return {text: 'Tempo variável', isStorm: false, thunderProb: 5};
}

function dispatchQuotaWarningIfNeeded(status: number, bodyText?: string): void {
  if (status === 429 || (bodyText && bodyText.includes('RESOURCE_EXHAUSTED'))) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

async function fetchGoogleWeather(lat: number, lng: number, apiKey: string): Promise<WeatherSnapshot | null> {
  const headers = {'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER};
  const currentUrl = `https://weather.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(apiKey)}&location.latitude=${lat}&location.longitude=${lng}&unitsSystem=METRIC`;
  const hourlyUrl = `https://weather.googleapis.com/v1/forecast/hours:lookup?key=${encodeURIComponent(apiKey)}&location.latitude=${lat}&location.longitude=${lng}&hours=24&pageSize=24&unitsSystem=METRIC`;
  const alertsUrl = `https://weather.googleapis.com/v1/publicAlerts:lookup?key=${encodeURIComponent(apiKey)}&location.latitude=${lat}&location.longitude=${lng}&languageCode=pt-BR`;

  const currentRes = await fetch(currentUrl, {headers});
  if (!currentRes.ok) {
    const text = await currentRes.text().catch(() => '');
    dispatchQuotaWarningIfNeeded(currentRes.status, text);
    return null;
  }

  const currentData = await currentRes.json();
  const [hourlyRes, alertsRes] = await Promise.all([
    fetch(hourlyUrl, {headers}).catch(() => null),
    fetch(alertsUrl, {headers}).catch(() => null),
  ]);

  if (hourlyRes && !hourlyRes.ok) {
    const t = await hourlyRes.text().catch(() => '');
    dispatchQuotaWarningIfNeeded(hourlyRes.status, t);
  }
  if (alertsRes && !alertsRes.ok) {
    const t = await alertsRes.text().catch(() => '');
    dispatchQuotaWarningIfNeeded(alertsRes.status, t);
  }

  const hourlyData = hourlyRes && hourlyRes.ok ? await hourlyRes.json().catch(() => null) : null;
  const alertsData = alertsRes && alertsRes.ok ? await alertsRes.json().catch(() => null) : null;

  const hourlyRaw: Array<Record<string, unknown>> = hourlyData?.forecastHours || [];
  const hourly: HourlyWeatherPoint[] = hourlyRaw.slice(0, 24).map((h) => {
    const interval = h.interval as {startTime?: string} | undefined;
    const display = h.displayDateTime as {hours?: number} | undefined;
    const temp = h.temperature as {degrees?: number} | undefined;
    const press = h.airPressure as {meanSeaLevelMillibars?: number} | undefined;
    const wind = h.wind as {speed?: {value?: number}; gust?: {value?: number}} | undefined;
    const precip = h.precipitation as {probability?: {percent?: number}} | undefined;
    const cond = h.weatherCondition as {description?: {text?: string}} | undefined;
    const hourNum = typeof display?.hours === 'number' ? display.hours : new Date(interval?.startTime || Date.now()).getHours();

    return {
      timeIso: interval?.startTime || new Date().toISOString(),
      label: `${String(hourNum).padStart(2, '0')}h`,
      tempC: Number(temp?.degrees ?? 0),
      pressureHpa: Number(press?.meanSeaLevelMillibars ?? 1013),
      windKmh: Number(wind?.speed?.value ?? 0),
      gustKmh: Number(wind?.gust?.value ?? wind?.speed?.value ?? 0),
      precipProb: Number(precip?.probability?.percent ?? 0),
      thunderProb: Number(h.thunderstormProbability ?? 0),
      conditionText: cond?.description?.text || 'Estável',
    };
  });

  const pressureHpa = Number(currentData?.airPressure?.meanSeaLevelMillibars ?? 1013.25);
  const futurePress3h = hourly[3]?.pressureHpa ?? hourly[hourly.length - 1]?.pressureHpa ?? pressureHpa;
  const pressureDelta3h = Number((futurePress3h - pressureHpa).toFixed(1));
  const pressureTrend = computePressureTrend(pressureDelta3h);

  const windKmh = Number(currentData?.wind?.speed?.value ?? 0);
  const gustKmh = Number(currentData?.wind?.gust?.value ?? windKmh);
  const windDeg = Number(currentData?.wind?.direction?.degrees ?? 0);
  const thunderProb = Number(currentData?.thunderstormProbability ?? 0);

  const officialAlertsRaw: Array<Record<string, unknown>> = alertsData?.weatherAlerts || [];
  const officialAlerts: WeatherAlertItem[] = officialAlertsRaw.map((a) => {
    const titleObj = a.alertTitle as {text?: string} | undefined;
    const dataSource = a.dataSource as {name?: string; authorityUri?: string} | undefined;
    const instructions = Array.isArray(a.instruction) ? a.instruction.join(' ') : undefined;
    return {
      id: String(a.alertId || Math.random()),
      title: titleObj?.text || 'Alerta meteorológico',
      severity: (a.severity as WeatherAlertItem['severity']) || 'MODERATE',
      areaName: String(a.areaName || 'Região selecionada'),
      description: a.description ? String(a.description) : undefined,
      instruction: instructions,
      sourceName: dataSource?.name,
      sourceUri: dataSource?.authorityUri,
    };
  });

  const derivedAlerts = buildDerivedStormAlerts(
    pressureHpa,
    pressureDelta3h,
    windKmh,
    gustKmh,
    thunderProb,
    thunderProb >= 75,
  );

  const snapshot: WeatherSnapshot = {
    lat,
    lng,
    fetchedAt: new Date().toISOString(),
    source: 'google',
    conditionText: currentData?.weatherCondition?.description?.text || 'Condições atuais',
    tempC: Number(currentData?.temperature?.degrees ?? 0),
    feelsLikeC: Number(currentData?.feelsLikeTemperature?.degrees ?? currentData?.temperature?.degrees ?? 0),
    humidityPercent: Number(currentData?.relativeHumidity ?? 0),
    pressureHpa,
    pressureTrend,
    pressureDelta3h,
    windKmh,
    gustKmh,
    windDeg,
    windCardinal: bearingToCardinal(windDeg),
    precipProbPercent: Number(currentData?.precipitation?.probability?.percent ?? 0),
    precipMm: Number(currentData?.precipitation?.qpf?.quantity ?? 0),
    thunderstormProbPercent: thunderProb,
    cloudCoverPercent: Number(currentData?.cloudCover ?? 0),
    visibilityKm: typeof currentData?.visibility?.distance === 'number' ? currentData.visibility.distance : null,
    hourly,
    alerts: [...officialAlerts, ...derivedAlerts],
  };

  return snapshot;
}

async function fetchOpenMeteoFallback(lat: number, lng: number): Promise<WeatherSnapshot> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,pressure_msl,wind_speed_10m,wind_gusts_10m,cape` +
    `&forecast_days=2&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Erro ao consultar meteorologia (${res.status})`);
  }
  const data = await res.json();
  const c = data.current || {};
  const h = data.hourly || {};
  const times: string[] = h.time || [];

  const nowMs = Date.now();
  let startIdx = times.findIndex((t) => new Date(t).getTime() >= nowMs - 3600000);
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyWeatherPoint[] = times.slice(startIdx, startIdx + 24).map((timeStr, offset) => {
    const idx = startIdx + offset;
    const wCode = Number(h.weather_code?.[idx] ?? 0);
    const decoded = wmoCodeToText(wCode);
    const cape = Number(h.cape?.[idx] ?? 0);
    const thunderFromCape = cape >= 1800 ? 65 : cape >= 900 ? 35 : 0;
    const dt = new Date(timeStr);
    return {
      timeIso: timeStr,
      label: `${String(dt.getHours()).padStart(2, '0')}h`,
      tempC: Number(h.temperature_2m?.[idx] ?? 0),
      pressureHpa: Number(h.pressure_msl?.[idx] ?? 1013),
      windKmh: Number(h.wind_speed_10m?.[idx] ?? 0),
      gustKmh: Number(h.wind_gusts_10m?.[idx] ?? h.wind_speed_10m?.[idx] ?? 0),
      precipProb: Number(h.precipitation_probability?.[idx] ?? 0),
      thunderProb: Math.max(decoded.thunderProb, thunderFromCape),
      conditionText: decoded.text,
    };
  });

  const currentPressure = Number(c.pressure_msl ?? 1013.25);
  const pastIdx = Math.max(0, startIdx - 3);
  const pastPressure = Number(h.pressure_msl?.[pastIdx] ?? currentPressure);
  const next3hPressure = Number(hourly[3]?.pressureHpa ?? currentPressure);
  // Blend past 3h and upcoming 3h delta so sudden drops are caught immediately
  const deltaPast = currentPressure - pastPressure;
  const deltaFuture = next3hPressure - currentPressure;
  const pressureDelta3h = Number((Math.abs(deltaFuture) >= Math.abs(deltaPast) ? deltaFuture : deltaPast).toFixed(1));
  const pressureTrend = computePressureTrend(pressureDelta3h);

  const decodedCurrent = wmoCodeToText(Number(c.weather_code ?? 0));
  const currentCape = Number(h.cape?.[startIdx] ?? 0);
  const maxNearThunder = Math.max(
    decodedCurrent.thunderProb,
    currentCape >= 1800 ? 65 : currentCape >= 900 ? 35 : 0,
    hourly[0]?.thunderProb ?? 0,
    hourly[1]?.thunderProb ?? 0,
  );

  const windKmh = Number(c.wind_speed_10m ?? 0);
  const gustKmh = Number(c.wind_gusts_10m ?? windKmh);
  const windDeg = Number(c.wind_direction_10m ?? 0);

  const alerts = buildDerivedStormAlerts(
    currentPressure,
    pressureDelta3h,
    windKmh,
    gustKmh,
    maxNearThunder,
    decodedCurrent.isStorm,
  );

  return {
    lat,
    lng,
    fetchedAt: new Date().toISOString(),
    source: 'open-meteo',
    conditionText: decodedCurrent.text,
    tempC: Number(c.temperature_2m ?? 0),
    feelsLikeC: Number(c.apparent_temperature ?? c.temperature_2m ?? 0),
    humidityPercent: Number(c.relative_humidity_2m ?? 0),
    pressureHpa: Number(currentPressure.toFixed(1)),
    pressureTrend,
    pressureDelta3h,
    windKmh: Number(windKmh.toFixed(1)),
    gustKmh: Number(gustKmh.toFixed(1)),
    windDeg,
    windCardinal: bearingToCardinal(windDeg),
    precipProbPercent: Number(hourly[0]?.precipProb ?? 0),
    precipMm: Number(c.precipitation ?? 0),
    thunderstormProbPercent: maxNearThunder,
    cloudCoverPercent: Number(c.cloud_cover ?? 0),
    visibilityKm: null,
    hourly,
    alerts,
  };
}

export async function fetchLiveWeather(lat: number, lng: number): Promise<WeatherSnapshot> {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (apiKey) {
    try {
      const googleData = await fetchGoogleWeather(lat, lng, apiKey);
      if (googleData) {
        saveCachedWeather(googleData);
        return googleData;
      }
    } catch {
      // Fall through to Open-Meteo real-time meteorological data
    }
  }

  const fallback = await fetchOpenMeteoFallback(lat, lng);
  saveCachedWeather(fallback);
  return fallback;
}
