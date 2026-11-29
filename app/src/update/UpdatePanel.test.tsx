import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateState } from "./types";
import { UpdatePanel, type UpdateActions } from "./UpdatePanel";

const NOW = 1_800_000_000_000;
const base: UpdateState = {
  currentVersion: "0.0.2",
  available: { version: "0.0.3", notes: "### Added\n\n- **app:** Thing (#1)" },
  dot: true,
  panel: "available",
  progress: null,
  failure: null,
  checkedAt: null,
  autoCheck: true,
};

const actions = (): UpdateActions => ({
  install: vi.fn(),
  check: vi.fn(),
  later: vi.fn(),
  close: vi.fn(),
  openRelease: vi.fn(),
});

const draw = (update: Partial<UpdateState>, a = actions()) => {
  render(<UpdatePanel update={{ ...base, ...update }} now={NOW} actions={a} />);
  return a;
};

describe("UpdatePanel (SPEC §14)", () => {
  afterEach(cleanup);

  it("disponible : versions, notes en texte brut, installer ou plus tard", () => {
    const a = draw({ panel: "available" });
    expect(screen.getByText("Version 0.0.2 → 0.0.3")).toBeTruthy();
    expect(screen.getByText(/• app: Thing \(#1\)/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Installer et redémarrer" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Plus tard" }));
    expect(a.install).toHaveBeenCalled();
    expect(a.later).toHaveBeenCalled();
  });

  it("téléchargement : progression, qui reste orange à 100 %", () => {
    draw({ panel: "downloading", progress: 100 });
    expect(
      screen.getByText(/100 % · LimitC redémarrera à la fin\./),
    ).toBeTruthy();
    const meter = screen.getByRole("meter");
    expect(
      meter.querySelector("[data-critical]")?.getAttribute("data-critical"),
    ).toBe("false");
  });

  it("échec de l'installation : réessaie l'installation", () => {
    const a = draw({ panel: "failed", failure: "install" });
    expect(screen.getByText("La mise à jour a échoué")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir sur GitHub" }));
    expect(a.install).toHaveBeenCalled();
    expect(a.openRelease).toHaveBeenCalled();
  });

  it("échec de la vérification : « Vérification impossible », réessaie la vérification", () => {
    const a = draw({ panel: "failed", failure: "check" });
    expect(screen.getByText("Vérification impossible")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(a.check).toHaveBeenCalled();
    expect(a.install).not.toHaveBeenCalled();
  });

  it("à jour : version et âge de la vérification, puis fermer", () => {
    const a = draw({
      panel: "upToDate",
      available: null,
      checkedAt: NOW - 10_000,
    });
    expect(screen.getByText("LimitC est à jour")).toBeTruthy();
    expect(
      screen.getByText("Version 0.0.2 · vérifié à l'instant"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(a.close).toHaveBeenCalled();
  });
});
