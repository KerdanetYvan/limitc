import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_USAGE, type UsageState } from "./usage/types";

type Listener = (event: { payload: unknown }) => void;
const listeners = new Map<string, Listener>();
let initial: UsageState = EMPTY_USAGE;

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((name: string, cb: Listener) => {
    listeners.set(name, cb);
    return Promise.resolve(() => listeners.delete(name));
  }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((command: string) =>
    command === "get_usage"
      ? Promise.resolve(initial)
      : Promise.reject(new Error(command)),
  ),
}));

import { App, POINTER_EVENT } from "./App";
import { USAGE_EVENT } from "./usage/useUsage";

const emit = (name: string, payload: unknown) =>
  act(() => listeners.get(name)?.({ payload }));

const IN_TWO_HOURS = Date.now() + 2 * 3_600_000;
const withLimits: UsageState = {
  ...EMPTY_USAGE,
  updatedAt: Date.now(),
  session: { percent: 42, resetsAt: IN_TWO_HOURS },
  weekly: { percent: 68, resetsAt: IN_TWO_HOURS + 86_400_000 },
};

describe("App", () => {
  beforeEach(() => {
    listeners.clear();
    initial = EMPTY_USAGE;
  });
  afterEach(cleanup);

  it("attend Claude Code tant qu'aucune limite n'est connue", async () => {
    render(<App />);
    expect(await screen.findByText("Claude Code")).toBeTruthy();
  });

  it("affiche l'état demandé à Rust au chargement", async () => {
    initial = withLimits;
    render(<App />);
    expect(await screen.findByText("42 %")).toBeTruthy();
  });

  it("se met à jour à chaque usage://update", async () => {
    render(<App />);
    await screen.findByText("Claude Code");
    emit(USAGE_EVENT, withLimits);
    expect(screen.getByText("68 %")).toBeTruthy();
  });

  it("suit le survol signalé par Rust", () => {
    const { container } = render(<App />);
    const widget = () =>
      container.querySelector<HTMLElement>("[data-hovered]")!;
    emit(POINTER_EVENT, "enter");
    expect(widget().dataset.hovered).toBe("true");
    emit(POINTER_EVENT, "leave");
    expect(widget().dataset.hovered).toBe("false");
  });
});
