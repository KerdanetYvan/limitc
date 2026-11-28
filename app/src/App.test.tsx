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

describe("App (phase 0)", () => {
  beforeEach(() => listeners.clear());
  afterEach(cleanup);

  it("compte les clics signalés par Rust", () => {
    render(<App />);
    pointer("click");
    expect(screen.getByText(/1 clic/)).toBeTruthy();
  });

  it("suit le survol signalé par Rust", () => {
    render(<App />);
    const widget = screen.getByText(/LimitC/);
    pointer("enter");
    expect(widget.dataset.hovered).toBe("true");
    pointer("leave");
    expect(widget.dataset.hovered).toBe("false");
  });
});
