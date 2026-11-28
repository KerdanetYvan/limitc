import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_USAGE, type UsageState } from "../usage/types";
import { Onboarding, steps } from "./Onboarding";

const withSessions: UsageState = { ...EMPTY_USAGE, hasSessions: true };
const withLimits: UsageState = {
  ...withSessions,
  updatedAt: 1,
  session: { percent: 5, resetsAt: 2 },
};

const draw = (usage: UsageState, copied = false, onCopy = vi.fn()) =>
  render(
    <Onboarding
      usage={usage}
      copied={copied}
      onCopy={onCopy}
      onHelp={vi.fn()}
    />,
  );

describe("steps (SPEC §9)", () => {
  it("le widget est toujours fait ; le plugin est en cours tant qu'aucun relevé", () => {
    expect(steps(EMPTY_USAGE)).toEqual(["done", "current", "todo"]);
  });

  it("un fichier de session existe : plugin fait, message en cours", () => {
    expect(steps(withSessions)).toEqual(["done", "done", "current"]);
  });

  it("un relevé contient des limites : tout est fait", () => {
    expect(steps(withLimits)).toEqual(["done", "done", "done"]);
  });
});

describe("Onboarding", () => {
  afterEach(cleanup);

  it("montre la commande d'installation tant que le plugin manque", () => {
    draw(EMPTY_USAGE);
    expect(
      screen.getByText("Encore deux étapes pour voir tes limites."),
    ).toBeTruthy();
    expect(screen.getByText(/claude plugin install limitc/)).toBeTruthy();
    expect(screen.getByText(/--marketplace KerdanetYvan\/limitc/)).toBeTruthy();
  });

  it("copie la commande et le confirme", () => {
    const onCopy = vi.fn();
    draw(EMPTY_USAGE, false, onCopy);
    fireEvent.click(screen.getByRole("button", { name: "Copier la commande" }));
    expect(onCopy).toHaveBeenCalled();
    cleanup();
    draw(EMPTY_USAGE, true);
    expect(
      screen.getByRole("button", { name: "Commande copiée" }),
    ).toBeTruthy();
  });

  it("masque la commande une fois le plugin installé", () => {
    draw(withSessions);
    expect(
      screen.getByText("Encore une étape pour voir tes limites."),
    ).toBeTruthy();
    expect(screen.queryByText(/claude plugin install/)).toBeNull();
  });
});
