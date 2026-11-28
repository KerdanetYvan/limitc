import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_USAGE, type UsageState } from "../usage/types";
import { Flyout, type FlyoutTab } from "./Flyout";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = new Date(2026, 10, 28, 8, 56).getTime();

const usage: UsageState = {
  ...EMPTY_USAGE,
  updatedAt: NOW - MINUTE,
  session: { percent: 42, resetsAt: NOW + 134 * MINUTE },
  weekly: { percent: 68, resetsAt: NOW + 3 * DAY },
  current: { model: "claude-sonnet-5-5", contextPercent: 62 },
};

const draw = (
  state: UsageState,
  tab: FlyoutTab = "now",
  onTabChange = vi.fn(),
) =>
  render(
    <Flyout usage={state} now={NOW} tab={tab} onTabChange={onTabChange} />,
  );

describe("Flyout", () => {
  afterEach(cleanup);

  it("onglet Maintenant : session, hebdo, rythme et session en cours", () => {
    draw(usage);
    expect(screen.getByText("Ton usage")).toBeTruthy();
    expect(screen.getByText("Session (5 h)")).toBeTruthy();
    expect(screen.getByText("Marge de 13 % sur le rythme")).toBeTruthy();
    expect(screen.getByText("Hebdomadaire")).toBeTruthy();
    expect(
      screen.getByText("En avance de 11 % sur le rythme").dataset.ahead,
    ).toBe("true");
    expect(screen.getByText("Sonnet 5.5")).toBeTruthy();
    expect(screen.getByText("Fenêtre de contexte utilisée")).toBeTruthy();
    expect(screen.getByText("il y a 1 min")).toBeTruthy();
  });

  it("masque « Forfait Pro », faute de source officielle", () => {
    draw(usage);
    expect(screen.queryByText(/Forfait/)).toBeNull();
  });

  it("masque la session en cours quand il n'y en a pas", () => {
    draw({ ...usage, current: null });
    expect(screen.queryByText("Session en cours")).toBeNull();
  });

  it("ne montre ni détail ni rythme pour une fenêtre expirée", () => {
    draw({ ...usage, session: { percent: 0, resetsAt: NOW - MINUTE } });
    expect(screen.queryByText(/Marge de 13/)).toBeNull();
    expect(screen.getByText("Session (5 h)")).toBeTruthy();
  });

  it("onglet Vue d'ensemble : Fable masquée si absente, courbe présente", () => {
    draw(usage, "overview");
    expect(screen.queryByText("Hebdomadaire — Fable")).toBeNull();
    expect(
      screen.getByText("7 derniers jours · cumul de la limite hebdo"),
    ).toBeTruthy();
    expect(screen.getByRole("img", { name: /7 derniers jours/ })).toBeTruthy();
  });

  it("onglet Vue d'ensemble : affiche la limite Fable quand elle existe", () => {
    draw(
      { ...usage, weeklyFable: { percent: 23, resetsAt: NOW + 3 * DAY } },
      "overview",
    );
    expect(screen.getByText("Hebdomadaire — Fable")).toBeTruthy();
    expect(screen.getByText("Marge de 34 % sur le rythme")).toBeTruthy();
  });

  it("change d'onglet au clic", () => {
    const onTabChange = vi.fn();
    draw(usage, "now", onTabChange);
    fireEvent.click(screen.getByRole("tab", { name: "Vue d'ensemble" }));
    expect(onTabChange).toHaveBeenCalledWith("overview");
  });
});
