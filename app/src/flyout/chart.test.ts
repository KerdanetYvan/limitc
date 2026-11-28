import { describe, expect, it } from "vitest";
import { CHART, buildChart } from "./chart";

/** Samedi 28 novembre 2026, 18 h : les 7 jours vont du dimanche 22 au samedi 28. */
const NOW = new Date(2026, 10, 28, 18, 0).getTime();
const at = (day: number, hour: number) =>
  new Date(2026, 10, day, hour, 0).getTime();

const OLD_RESET = at(23, 21); // lundi 21 h
const NEW_RESET = at(30, 21); // lundi suivant 21 h
const sample = (t: number, weeklyPercent: number, resetsAt: number) => ({
  t,
  weeklyPercent,
  resetsAt,
});

/** L'exemple de la maquette (Figma 13:698). */
const FIGMA_HISTORY = [
  sample(at(22, 10), 60, OLD_RESET),
  sample(at(22, 20), 74, OLD_RESET), // dernier du dimanche
  sample(at(23, 18), 83, OLD_RESET),
  sample(at(24, 19), 14, NEW_RESET),
  sample(at(25, 19), 32, NEW_RESET),
  sample(at(26, 19), 48, NEW_RESET),
  sample(at(27, 19), 62, NEW_RESET),
  sample(at(28, 17), 68, NEW_RESET),
];

const yOf = (percent: number) =>
  CHART.bottom - (percent / 100) * (CHART.bottom - CHART.top);

describe("buildChart", () => {
  it("donne les 7 derniers jours, aujourd'hui en dernier", () => {
    expect(buildChart([], NOW).days).toEqual([
      "dim.",
      "lun.",
      "mar.",
      "mer.",
      "jeu.",
      "ven.",
      "sam.",
    ]);
  });

  it("sans historique : ni point ni courbe", () => {
    const chart = buildChart([], NOW);
    expect(chart.series).toEqual([]);
    expect(chart.last).toBeNull();
  });

  it("garde le dernier échantillon de chaque jour", () => {
    const chart = buildChart(FIGMA_HISTORY, NOW);
    expect(chart.series[0]!.points.map((p) => p.percent)).toEqual([74, 83]);
  });

  it("sépare l'ancienne fenêtre (grise) de la nouvelle (orange) au reset", () => {
    const chart = buildChart(FIGMA_HISTORY, NOW);
    expect(chart.series.map((s) => s.current)).toEqual([false, true]);
    expect(chart.series[1]!.points.map((p) => p.percent)).toEqual([
      14, 32, 48, 62, 68,
    ]);
    expect(chart.last?.percent).toBe(68);
  });

  it("place le reset entre lundi et mardi, depuis la dernière valeur", () => {
    const chart = buildChart(FIGMA_HISTORY, NOW);
    expect(chart.resets).toHaveLength(1);
    const reset = chart.resets[0]!;
    const monday = chart.series[0]!.points[1]!.x;
    const tuesday = chart.series[1]!.points[0]!.x;
    expect(reset.x).toBeGreaterThan(monday);
    expect(reset.x).toBeLessThan(tuesday);
    expect(reset.top).toBeCloseTo(yOf(83));
  });

  it("prolonge l'ancienne fenêtre à plat et fait repartir la nouvelle de 0 %", () => {
    const chart = buildChart(FIGMA_HISTORY, NOW);
    const reset = chart.resets[0]!;
    const old = chart.series[0]!.line;
    const current = chart.series[1]!.line;
    expect(old.endsWith(`L${round(reset.x)} ${round(yOf(83))}`)).toBe(true);
    expect(current.startsWith(`M${round(reset.x)} ${CHART.bottom}`)).toBe(true);
  });

  it("n'invente pas de point pour un jour sans donnée", () => {
    const chart = buildChart(
      [sample(at(22, 12), 10, NEW_RESET), sample(at(25, 12), 40, NEW_RESET)],
      NOW,
    );
    expect(chart.series).toHaveLength(1);
    expect(chart.series[0]!.points).toHaveLength(2);
  });

  it("ignore les échantillons de plus de 7 jours", () => {
    const chart = buildChart([sample(at(20, 12), 50, OLD_RESET)], NOW);
    expect(chart.series).toEqual([]);
  });
});

const round = (v: number) => Math.round(v * 100) / 100;
