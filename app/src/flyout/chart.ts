import type { UsageState } from "../usage/types";

type Sample = UsageState["history"][number];

/** Géométrie de la courbe (Figma 13:698) : 288 × 180. */
export const CHART = {
  width: 288,
  height: 180,
  left: 28,
  right: 282,
  /** Ordonnées des repères 100 % et 0 %. */
  top: 18,
  bottom: 156,
  /** Abscisses du premier et du dernier jour. */
  firstDay: 40,
  lastDay: 276,
} as const;

const DAY_STEP = (CHART.lastDay - CHART.firstDay) / 6;

export type ChartPoint = {
  x: number;
  y: number;
  percent: number;
};

export type ChartSeries = {
  /** Fenêtre hebdo en cours (orange) ou ancienne (gris). */
  current: boolean;
  points: ChartPoint[];
  /** Tracé de la ligne et de l'aire sous la ligne (attribut `d` d'un `<path>`). */
  line: string;
  area: string;
};

/** Changement de fenêtre : chute verticale en pointillés depuis la dernière valeur. */
export type ChartReset = { x: number; top: number };

export type ChartModel = {
  days: string[];
  series: ChartSeries[];
  resets: ChartReset[];
  /** Le dernier point, mis en avant. */
  last: ChartPoint | null;
};

const percentY = (percent: number) =>
  CHART.bottom -
  (Math.min(100, Math.max(0, percent)) / 100) * (CHART.bottom - CHART.top);
const dayX = (index: number) => CHART.firstDay + index * DAY_STEP;

/** Minuit (heure locale) du jour `offset` jours avant aujourd'hui. */
function midnight(now: number, daysAgo: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return date.getTime();
}

const pathOf = (points: { x: number; y: number }[]) =>
  points
    .map((p, i) => `${i === 0 ? "M" : "L"}${round(p.x)} ${round(p.y)}`)
    .join(" ");
const round = (v: number) => Math.round(v * 100) / 100;

/**
 * Courbe « 7 derniers jours · cumul de la limite hebdo » (SPEC §8).
 * - Un point par jour : le dernier échantillon du jour. Un jour sans donnée n'a pas de point.
 * - Un changement de `resetsAt` sépare deux fenêtres : l'ancienne en gris, prolongée jusqu'au
 *   reset, une chute en pointillés, la nouvelle en orange qui repart de 0 %.
 */
export function buildChart(history: Sample[], now: number): ChartModel {
  const starts = Array.from({ length: 7 }, (_, i) => midnight(now, 6 - i));
  const end = midnight(now, -1);
  const days = starts.map((start) =>
    new Date(start).toLocaleDateString("fr-FR", { weekday: "short" }),
  );

  /** Indice du jour qui contient `t` (−1 avant le premier). */
  const dayOf = (t: number) => {
    let index = -1;
    starts.forEach((start, i) => {
      if (t >= start) index = i;
    });
    return index;
  };

  // Dernier échantillon de chaque jour.
  const perDay = new Map<number, Sample>();
  for (const sample of history) {
    if (sample.t < starts[0]! || sample.t >= end) continue;
    const index = dayOf(sample.t);
    const known = perDay.get(index);
    if (!known || sample.t >= known.t) perDay.set(index, sample);
  }
  const daily = [...perDay.entries()].sort(([a], [b]) => a - b);

  // Regroupement par fenêtre hebdo (même `resetsAt`).
  const periods: { resetsAt: number; points: ChartPoint[] }[] = [];
  for (const [index, sample] of daily) {
    const point = {
      x: dayX(index),
      y: percentY(sample.weeklyPercent),
      percent: sample.weeklyPercent,
    };
    const period = periods.at(-1);
    if (period && period.resetsAt === sample.resetsAt)
      period.points.push(point);
    else periods.push({ resetsAt: sample.resetsAt, points: [point] });
  }

  /** Abscisse d'un instant : chaque jour occupe un pas centré sur son point. */
  const timeX = (t: number) => {
    const index = Math.max(0, dayOf(t));
    const start = starts[index]!;
    const length = (starts[index + 1] ?? end) - start;
    const fraction = Math.min(1, Math.max(0, (t - start) / length));
    return dayX(index) + (fraction - 0.5) * DAY_STEP;
  };

  const series: ChartSeries[] = [];
  const resets: ChartReset[] = [];

  periods.forEach((period, i) => {
    const next = periods[i + 1];
    const first = period.points[0]!;
    const last = period.points.at(-1)!;
    const outline: { x: number; y: number }[] = [];

    // Une fenêtre qui suit un reset repart de 0 %, à l'abscisse du reset.
    const previous = periods[i - 1];
    if (previous) outline.push({ x: resets.at(-1)!.x, y: CHART.bottom });
    outline.push(...period.points);

    // Une fenêtre suivie d'un reset se prolonge à plat jusqu'à lui.
    if (next) {
      const x = Math.min(
        next.points[0]!.x,
        Math.max(last.x, timeX(period.resetsAt)),
      );
      outline.push({ x, y: last.y });
      resets.push({ x, top: last.y });
    }

    const startX = previous ? outline[0]!.x : first.x;
    const endX = outline.at(-1)!.x;
    series.push({
      current: !next,
      points: period.points,
      line: pathOf(outline),
      area: `${pathOf([{ x: startX, y: CHART.bottom }, ...outline, { x: endX, y: CHART.bottom }])} Z`,
    });
  });

  return {
    days,
    series,
    resets,
    last: series.at(-1)?.points.at(-1) ?? null,
  };
}
