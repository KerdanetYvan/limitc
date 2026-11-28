import { EMPTY_USAGE, type UsageState } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Prochain mardi à 09:00, heure locale (exemple de la maquette). */
function nextTuesdayAt9(now: number): number {
  const date = new Date(now);
  date.setHours(9, 0, 0, 0);
  const daysAhead = (2 - date.getDay() + 7) % 7 || 7;
  return date.getTime() + daysAhead * DAY;
}

/**
 * Historique fictif comme la maquette : l'ancienne fenêtre les deux premiers jours (74 %, 83 %),
 * un reset, puis la fenêtre en cours (14 % à 68 %).
 */
function demoHistory(now: number, resetsAt: number): UsageState["history"] {
  const day = (daysAgo: number, hour: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);
    date.setHours(hour, 0, 0, 0);
    return Math.min(date.getTime(), now);
  };
  const oldReset = day(5, 21);
  return [
    { t: day(6, 20), weeklyPercent: 74, resetsAt: oldReset },
    { t: day(5, 18), weeklyPercent: 83, resetsAt: oldReset },
    { t: day(4, 19), weeklyPercent: 14, resetsAt },
    { t: day(3, 19), weeklyPercent: 32, resetsAt },
    { t: day(2, 19), weeklyPercent: 48, resetsAt },
    { t: day(1, 19), weeklyPercent: 62, resetsAt },
    { t: now - 2 * MINUTE, weeklyPercent: 68, resetsAt },
  ];
}

/** Données fictives : un état par situation de la maquette. */
export const DEMO_STATES = [
  "gauges",
  "sessionOnly",
  "sessionExhausted",
  "weeklyExhausted",
  "bothExhausted",
  "waiting",
] as const;

export type DemoState = (typeof DEMO_STATES)[number];

export const DEMO_LABELS: Record<DemoState, string> = {
  gauges: "Jauges",
  sessionOnly: "Jauges, sans limite hebdo",
  sessionExhausted: "Session épuisée",
  weeklyExhausted: "Hebdo épuisée",
  bothExhausted: "Les deux épuisées",
  waiting: "En attente",
};

export function demoUsage(state: DemoState, now: number): UsageState {
  const session = (percent: number) => ({
    percent,
    resetsAt: now + 2 * HOUR + 14 * MINUTE,
  });
  const weekly = (percent: number) => ({
    percent,
    resetsAt: nextTuesdayAt9(now),
  });
  const base = {
    ...EMPTY_USAGE,
    updatedAt: now - 2 * MINUTE,
    hasSessions: true,
  };

  switch (state) {
    case "gauges":
      return {
        ...base,
        session: session(42),
        weekly: weekly(68),
        weeklyFable: weekly(23),
        history: demoHistory(now, nextTuesdayAt9(now)),
        current: { model: "claude-sonnet-5-5", contextPercent: 62 },
      };
    case "sessionOnly":
      return { ...base, session: session(42) };
    case "sessionExhausted":
      return { ...base, session: session(100), weekly: weekly(68) };
    case "weeklyExhausted":
      return { ...base, session: session(42), weekly: weekly(100) };
    case "bothExhausted":
      return { ...base, session: session(100), weekly: weekly(100) };
    case "waiting":
      return EMPTY_USAGE;
  }
}
