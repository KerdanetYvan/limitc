import { describe, expect, it } from "vitest";
import { EMPTY_USAGE, type Limit, type UsageState } from "../usage/types";
import { widgetView } from "./widgetView";

const MINUTE = 60_000;
const NOW = new Date(2026, 10, 28, 10, 0).getTime();
const TUESDAY_9 = new Date(2026, 11, 1, 9, 0).getTime();

const session = (percent: number): Limit => ({
  percent,
  resetsAt: NOW + 134 * MINUTE,
});
const weekly = (percent: number): Limit => ({ percent, resetsAt: TUESDAY_9 });
const usage = (part: Partial<UsageState>): UsageState => ({
  ...EMPTY_USAGE,
  ...part,
});

describe("widgetView", () => {
  it("affiche les jauges dans le cas normal", () => {
    expect(
      widgetView(usage({ session: session(42), weekly: weekly(68) }), NOW),
    ).toEqual({ kind: "gauges", session: session(42), weekly: weekly(68) });
  });

  it("garde une seule ligne quand une limite est absente", () => {
    expect(widgetView(usage({ weekly: weekly(68) }), NOW)).toEqual({
      kind: "gauges",
      session: null,
      weekly: weekly(68),
    });
  });

  it("session épuisée : compte à rebours de la session", () => {
    expect(
      widgetView(usage({ session: session(100), weekly: weekly(68) }), NOW),
    ).toEqual({
      kind: "exhausted",
      limit: "session",
      resetLabel: "dans 2\u00a0h\u00a014",
    });
  });

  it("hebdo épuisée : jour et heure de la réinitialisation", () => {
    expect(
      widgetView(usage({ session: session(42), weekly: weekly(100) }), NOW),
    ).toEqual({
      kind: "exhausted",
      limit: "weekly",
      resetLabel: "mardi à 09:00",
    });
  });

  it("les deux épuisées : affichage hebdo", () => {
    expect(
      widgetView(usage({ session: session(100), weekly: weekly(100) }), NOW),
    ).toMatchObject({ kind: "exhausted", limit: "weekly" });
  });

  it("au-delà de 100 % compte comme épuisée", () => {
    expect(widgetView(usage({ session: session(104) }), NOW)).toMatchObject({
      kind: "exhausted",
      limit: "session",
    });
  });

  it("aucune limite connue : en attente de Claude Code", () => {
    expect(widgetView(EMPTY_USAGE, NOW)).toEqual({ kind: "waiting" });
  });
});
