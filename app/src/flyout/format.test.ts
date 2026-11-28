import { describe, expect, it } from "vitest";
import {
  WINDOW,
  formatAge,
  modelName,
  pace,
  sessionResetDetail,
  weeklyResetDetail,
} from "./format";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = new Date(2026, 10, 28, 8, 56).getTime();

describe("pace (exemples de la SPEC §8)", () => {
  it("68 % hebdo à 3 j du reset : en avance de 11 %", () => {
    expect(pace(68, NOW + 3 * DAY, WINDOW.weekly, NOW)).toEqual({
      ahead: true,
      label: "En avance de 11\u00a0% sur le rythme",
    });
  });

  it("42 % de session à 2 h 14 du reset : marge de 13 %", () => {
    expect(pace(42, NOW + 134 * MINUTE, WINDOW.session, NOW)).toEqual({
      ahead: false,
      label: "Marge de 13\u00a0% sur le rythme",
    });
  });

  it("pile sur le rythme : marge de 0 %", () => {
    expect(pace(50, NOW + 2.5 * HOUR, WINDOW.session, NOW).label).toBe(
      "Marge de 0\u00a0% sur le rythme",
    );
  });
});

describe("lignes de réinitialisation", () => {
  it("session : compte à rebours et heure", () => {
    expect(sessionResetDetail(NOW + 134 * MINUTE, NOW)).toBe(
      "Réinitialisation dans 2\u00a0h\u00a014 · à 11:10",
    );
  });

  it("hebdo : jours restants, jour et heure", () => {
    // 28/11/2026 08:56 + 3 j 0 h 04 : mardi 1er décembre à 09:00.
    const tuesday = new Date(2026, 11, 1, 9, 0).getTime();
    expect(weeklyResetDetail(tuesday, NOW)).toBe(
      "Réinitialisation dans 3\u00a0j · mardi à 09:00",
    );
  });

  it("hebdo à moins d'un jour : compte à rebours", () => {
    const soon = NOW + 5 * HOUR;
    expect(weeklyResetDetail(soon, NOW)).toMatch(
      /^Réinitialisation dans 5\u00a0h\u00a000 · /,
    );
  });
});

describe("formatAge", () => {
  it("donne l'âge relatif de la dernière mise à jour", () => {
    expect(formatAge(NOW - 20_000, NOW)).toBe("à l'instant");
    expect(formatAge(NOW - MINUTE, NOW)).toBe("il y a 1\u00a0min");
    expect(formatAge(NOW - 3 * HOUR, NOW)).toBe("il y a 3\u00a0h");
    expect(formatAge(NOW - 2 * DAY, NOW)).toBe("il y a 2\u00a0j");
    expect(formatAge(null, NOW)).toBe("—");
  });
});

describe("modelName", () => {
  it("convertit l'identifiant du modèle en nom affiché", () => {
    expect(modelName("claude-opus-5-5")).toBe("Opus 5.5");
    expect(modelName("claude-sonnet-5-5")).toBe("Sonnet 5.5");
    expect(modelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
    expect(modelName("claude-opus-5-5[1m]")).toBe("Opus 5.5");
    expect(modelName("claude-3-5-sonnet-20241022")).toBe("Sonnet 3.5");
    expect(modelName("autre-modele")).toBe("autre-modele");
  });
});
