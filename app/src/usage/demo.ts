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

/** Données fictives de la phase 2 : un état par situation de la maquette. */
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
  const base = { ...EMPTY_USAGE, updatedAt: now - 2 * MINUTE };

  switch (state) {
    case "gauges":
      return {
        ...base,
        session: session(42),
        weekly: weekly(68),
        weeklyFable: weekly(23),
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
