import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import styles from "./App.module.css";

/** Envoyé par Rust : Explorer ne transmet pas la souris à la page (voir taskbar/input.rs). */
export const POINTER_EVENT = "widget://pointer";
export type PointerAction = "enter" | "leave" | "click";

/** Phase 0 : un rectangle qui prouve que le widget vit dans la barre et réagit à la souris. */
export function App() {
  const [clicks, setClicks] = useState(0);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const unlisten = listen<PointerAction>(POINTER_EVENT, ({ payload }) => {
      if (payload === "enter") setHovered(true);
      else if (payload === "leave") setHovered(false);
      else if (payload === "click") setClicks((n) => n + 1);
    });
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  return (
    <div className={styles.host}>
      <div
        className={styles.widget}
        data-hovered={hovered}
        data-alt={clicks % 2 === 1}
      >
        LimitC · {clicks} clic{clicks > 1 ? "s" : ""}
      </div>
    </div>
  );
}
