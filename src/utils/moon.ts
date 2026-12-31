import {MoonPhaseInfo, SolunarWindow} from '../types';

const SYNODIC_MONTH = 29.53058867;
// Known new moon reference: 2000-01-06 18:14 UTC
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

const PHASE_NAMES = [
  'Lua Nova',
  'Crescente Côncava',
  'Quarto Crescente',
  'Crescente Gibosa',
  'Lua Cheia',
  'Minguante Gibosa',
  'Quarto Minguante',
  'Minguante Côncava',
];

function getCycleAge(date: Date): number {
  const diffDays = (date.getTime() - KNOWN_NEW_MOON_MS) / 86400000;
  return ((diffDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
}

export function getMoonPhaseInfo(date: Date = new Date()): MoonPhaseInfo {
  const ageDays = getCycleAge(date);
  const fraction = ageDays / SYNODIC_MONTH;
  const illuminationPercent = Math.round(((1 - Math.cos(fraction * 2 * Math.PI)) / 2) * 100);
  const phaseIndex = Math.floor(((fraction + 1 / 16) % 1) * 8);
  const isWaxing = fraction < 0.5;

  const daysToNew = (SYNODIC_MONTH - ageDays) % SYNODIC_MONTH || SYNODIC_MONTH;
  const rawToFull = SYNODIC_MONTH / 2 - ageDays;
  const daysToFull = rawToFull >= 0 ? rawToFull : rawToFull + SYNODIC_MONTH;

  const nextNewMoon = new Date(date.getTime() + daysToNew * 86400000);
  const nextFullMoon = new Date(date.getTime() + daysToFull * 86400000);

  let fishingRating: MoonPhaseInfo['fishingRating'] = 'Moderada';
  let fishingAdvice = 'Atividade equilibrada; foque nos horários de solunar e nas margens.';

  if (phaseIndex === 0 || phaseIndex === 4) {
    fishingRating = 'Muito alta';
    fishingAdvice = 'Período de transição lunar com maior movimentação de peixes no início da manhã e ao anoitecer.';
  } else if (phaseIndex === 2 || phaseIndex === 6) {
    fishingRating = 'Alta';
    fishingAdvice = 'Boa janela para pesca de superfície e arremessos próximos a estruturas e rebojos.';
  } else if (phaseIndex === 1 || phaseIndex === 3) {
    fishingRating = 'Moderada';
    fishingAdvice = 'Fase crescente favorece busca ativa; acompanhe a tendência da pressão barométrica.';
  } else {
    fishingRating = 'Baixa';
    fishingAdvice = 'Peixes tendem a ficar mais manhosos; priorize iscas lentas e janelas do amanhecer.';
  }

  return {
    ageDays,
    illuminationPercent,
    phaseIndex,
    name: PHASE_NAMES[phaseIndex],
    fraction,
    isWaxing,
    fishingRating,
    fishingAdvice,
    nextFullMoon,
    nextNewMoon,
  };
}

function formatHourMin(hoursFloat: number): string {
  const norm = ((hoursFloat % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.round((norm - h) * 60);
  const adjH = m === 60 ? (h + 1) % 24 : h;
  const adjM = m === 60 ? 0 : m;
  return `${String(adjH).padStart(2, '0')}:${String(adjM).padStart(2, '0')}`;
}

export function getSolunarWindows(date: Date = new Date()): SolunarWindow[] {
  // Approximate lunar transit time shifts ~50.47 minutes later each day from solar noon
  const ageDays = getCycleAge(date);
  const upperTransitHour = (12 + (ageDays / SYNODIC_MONTH) * 24) % 24;
  const lowerTransitHour = (upperTransitHour + 12) % 24;
  const moonriseHour = (upperTransitHour - 6 + 24) % 24;
  const moonsetHour = (upperTransitHour + 6) % 24;

  const windows: SolunarWindow[] = [
    {
      type: 'Principal',
      start: formatHourMin(upperTransitHour - 1),
      end: formatHourMin(upperTransitHour + 1),
      label: 'Passagem superior da lua',
    },
    {
      type: 'Principal',
      start: formatHourMin(lowerTransitHour - 1),
      end: formatHourMin(lowerTransitHour + 1),
      label: 'Passagem inferior da lua',
    },
    {
      type: 'Secundário',
      start: formatHourMin(moonriseHour - 0.5),
      end: formatHourMin(moonriseHour + 0.5),
      label: 'Nascer da lua',
    },
    {
      type: 'Secundário',
      start: formatHourMin(moonsetHour - 0.5),
      end: formatHourMin(moonsetHour + 0.5),
      label: 'Ocaso da lua',
    },
  ];
  return windows.sort((a, b) => a.start.localeCompare(b.start));
}

export function getUpcomingKeyPhases(date: Date = new Date()): {name: string; date: Date; daysAway: number}[] {
  const age = getCycleAge(date);
  const targets = [
    {name: 'Lua Nova', ageTarget: 0},
    {name: 'Quarto Crescente', ageTarget: SYNODIC_MONTH * 0.25},
    {name: 'Lua Cheia', ageTarget: SYNODIC_MONTH * 0.5},
    {name: 'Quarto Minguante', ageTarget: SYNODIC_MONTH * 0.75},
  ];
  return targets
    .map((t) => {
      let diff = t.ageTarget - age;
      if (diff <= 0.05) diff += SYNODIC_MONTH;
      return {
        name: t.name,
        date: new Date(date.getTime() + diff * 86400000),
        daysAway: Math.round(diff),
      };
    })
    .sort((a, b) => a.daysAway - b.daysAway);
}
