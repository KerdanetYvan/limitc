import { describe, expect, it } from "vitest";
import { formatCountdown, formatPercent, formatWeekdayTime } from "./format";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = new Date(2026, 10, 28, 10, 0).getTime();

describe("formatPercent", () => {
  it("arrondit et sépare le % par une espace insécable", () => {
    expect(formatPercent(42)).toBe("42\u00a0%");
    expect(formatPercent(68.5)).toBe("69\u00a0%");
    expect(formatPercent(0)).toBe("0\u00a0%");
  });
});

describe("formatCountdown", () => {
  it("affiche heures et minutes, comme la maquette", () => {
    expect(formatCountdown(NOW + 2 * HOUR + 14 * MINUTE, NOW)).toBe(
      "dans 2\u00a0h\u00a014",
    );
    expect(formatCountdown(NOW + 3 * HOUR + 5 * MINUTE, NOW)).toBe(
      "dans 3\u00a0h\u00a005",
    );
  });

  it("passe en minutes sous l'heure", () => {
    expect(formatCountdown(NOW + 14 * MINUTE, NOW)).toBe("dans 14\u00a0min");
  });

  it("arrondit à la minute supérieure et n'affiche jamais 0", () => {
    expect(formatCountdown(NOW + 30_000, NOW)).toBe("dans 1\u00a0min");
    expect(formatCountdown(NOW - MINUTE, NOW)).toBe("dans 1\u00a0min");
  });
});

describe("formatWeekdayTime", () => {
  it("donne le jour et l'heure locale", () => {
    // 1er décembre 2026 : un mardi.
    expect(formatWeekdayTime(new Date(2026, 11, 1, 9, 0).getTime())).toBe(
      "mardi à 09:00",
    );
  });
});
