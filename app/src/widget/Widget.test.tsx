import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Widget } from "./Widget";
import type { WidgetView } from "./widgetView";

const draw = (view: WidgetView, updateAvailable = false) =>
  render(
    <Widget view={view} hovered={false} updateAvailable={updateAvailable} />,
  );

describe("Widget", () => {
  afterEach(cleanup);

  it("affiche les lignes « 5 h » et « 7 j » avec leurs valeurs", () => {
    draw({
      kind: "gauges",
      session: { percent: 42, resetsAt: 0 },
      weekly: { percent: 68, resetsAt: 0 },
    });
    // Testing Library ramène l'espace insécable à une espace normale.
    expect(screen.getByText("5 h")).toBeTruthy();
    expect(screen.getByText("42 %")).toBeTruthy();
    expect(screen.getByText("7 j")).toBeTruthy();
    expect(screen.getByText("68 %")).toBeTruthy();
    const meters = screen.getAllByRole("meter");
    expect(meters.map((m) => m.getAttribute("aria-valuenow"))).toEqual([
      "42",
      "68",
    ]);
  });

  it("masque la ligne d'une limite absente", () => {
    draw({
      kind: "gauges",
      session: null,
      weekly: { percent: 68, resetsAt: 0 },
    });
    expect(screen.queryByText("5 h")).toBeNull();
    expect(screen.getByText("7 j")).toBeTruthy();
  });

  it("affiche la réinitialisation quand une limite est épuisée", () => {
    draw({
      kind: "exhausted",
      limit: "weekly",
      resetLabel: "mardi à 09:00",
    });
    expect(screen.getByText("Réinitialisation")).toBeTruthy();
    expect(screen.getByText("mardi à 09:00")).toBeTruthy();
    expect(screen.queryByRole("meter")).toBeNull();
  });

  it("affiche l'attente de Claude Code", () => {
    draw({ kind: "waiting" });
    expect(screen.getByText("En attente de")).toBeTruthy();
    expect(screen.getByText("Claude Code")).toBeTruthy();
  });

  it("affiche la pastille de mise à jour seulement quand il y en a une", () => {
    draw({ kind: "waiting" });
    expect(screen.queryByLabelText("Mise à jour disponible")).toBeNull();
    cleanup();
    draw({ kind: "waiting" }, true);
    expect(screen.getByLabelText("Mise à jour disponible")).toBeTruthy();
  });
});
