import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useNow } from "./hooks/useNow";
import { DEMO_STATES, demoUsage } from "./usage/demo";
import { Widget } from "./widget/Widget";
import { widgetView } from "./widget/widgetView";
import styles from "./App.module.css";

/** Envoyé par Rust : Explorer ne transmet pas la souris à la page (voir taskbar/input.rs). */
export const POINTER_EVENT = "widget://pointer";
export type PointerAction = "enter" | "leave" | "click";

/**
 * Phase 2 : données fictives. Chaque clic passe à l'état suivant, d'abord sans puis avec la
 * pastille de mise à jour. Les vraies données arrivent en phase 3.
 */
const DEMO_STEPS = DEMO_STATES.length * 2;

export function App() {
  const now = useNow();
  const [hovered, setHovered] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const unlisten = listen<PointerAction>(POINTER_EVENT, ({ payload }) => {
      if (payload === "enter") setHovered(true);
      else if (payload === "leave") setHovered(false);
      else if (payload === "click") setStep((n) => (n + 1) % DEMO_STEPS);
    });
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  const demoState = DEMO_STATES[step % DEMO_STATES.length]!;
  const view = widgetView(demoUsage(demoState, now), now);

  return (
    <div className={styles.host}>
      <Widget
        view={view}
        hovered={hovered}
        updateAvailable={step >= DEMO_STATES.length}
      />
    </div>
  );
}
