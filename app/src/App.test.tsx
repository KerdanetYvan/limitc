import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: { payload: string }) => void;
const listeners = new Map<string, Listener>();

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((name: string, cb: Listener) => {
    listeners.set(name, cb);
    return Promise.resolve(() => listeners.delete(name));
  }),
}));

import { App, POINTER_EVENT } from "./App";

const pointer = (payload: string) =>
  act(() => listeners.get(POINTER_EVENT)?.({ payload }));

describe("App (phase 2, données fictives)", () => {
  beforeEach(() => listeners.clear());
  afterEach(cleanup);

  it("démarre sur les jauges", () => {
    render(<App />);
    expect(screen.getByText("5 h")).toBeTruthy();
    expect(screen.getByText("7 j")).toBeTruthy();
  });

  it("passe à l'état fictif suivant à chaque clic", () => {
    render(<App />);
    pointer("click"); // jauges sans limite hebdo
    expect(screen.queryByText("7 j")).toBeNull();
    pointer("click"); // session épuisée
    expect(screen.getByText("Réinitialisation")).toBeTruthy();
  });

  it("suit le survol signalé par Rust", () => {
    const { container } = render(<App />);
    const widget = () =>
      container.querySelector<HTMLElement>("[data-hovered]")!;
    pointer("enter");
    expect(widget().dataset.hovered).toBe("true");
    pointer("leave");
    expect(widget().dataset.hovered).toBe("false");
  });
});
