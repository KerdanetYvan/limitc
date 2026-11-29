import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useNow } from "./hooks/useNow";
import { EMPTY_USAGE } from "./usage/types";
import { useUsage } from "./usage/useUsage";
import { useUpdate } from "./update/useUpdate";
import { Widget } from "./widget/Widget";
import { widgetView } from "./widget/widgetView";
import styles from "./App.module.css";

/** Envoyé par Rust : Explorer ne transmet pas la souris à la page (voir taskbar/input.rs). */
export const POINTER_EVENT = "widget://pointer";
export type PointerAction = "enter" | "leave" | "click";

export function App() {
  const now = useNow();
  const usage = useUsage() ?? EMPTY_USAGE;
  const update = useUpdate();
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const unlisten = listen<PointerAction>(POINTER_EVENT, ({ payload }) => {
      if (payload === "enter") setHovered(true);
      else if (payload === "leave") setHovered(false);
    });
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  return (
    <div className={styles.host}>
      <Widget
        view={widgetView(usage, now)}
        hovered={hovered}
        updateAvailable={update?.dot ?? false}
      />
    </div>
  );
}
