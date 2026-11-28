import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useNow } from "../hooks/useNow";
import { useUsage } from "../usage/useUsage";
import { Flyout, type FlyoutTab } from "./Flyout";
import styles from "./FlyoutApp.module.css";

const send = (command: string, args?: Record<string, unknown>) =>
  void invoke(command, args).catch(() => {});

/**
 * Fenêtre du flyout. Rust décide quand l'ouvrir et la fermer (survol, épinglage) ; la page lui
 * signale la souris sur le panneau, la touche Échap et la hauteur du panneau.
 */
export function FlyoutApp() {
  const now = useNow();
  const usage = useUsage();
  const [tab, setTab] = useState<FlyoutTab>("now");
  const panel = useRef<HTMLDivElement>(null);

  // La fenêtre prend la hauteur du panneau (au moins 465, plus avec un bandeau).
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      send("flyout_resize", { height: element.offsetHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") send("flyout_close");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={styles.window}>
      <div
        className={styles.hitArea}
        onMouseEnter={() => send("flyout_pointer", { inside: true })}
        onMouseLeave={() => send("flyout_pointer", { inside: false })}
      >
        <Flyout
          ref={panel}
          usage={usage}
          now={now}
          tab={tab}
          onTabChange={setTab}
        />
      </div>
    </div>
  );
}
