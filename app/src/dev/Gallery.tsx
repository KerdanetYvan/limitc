import { useNow } from "../hooks/useNow";
import { DEMO_LABELS, DEMO_STATES, demoUsage } from "../usage/demo";
import { Widget } from "../widget/Widget";
import { widgetView } from "../widget/widgetView";
import styles from "./Gallery.module.css";

const THEMES = ["dark", "light"] as const;

/**
 * Développement seulement (`?gallery`) : tous les états du widget, dans les deux thèmes,
 * au repos et au survol, sur le fond de la barre des tâches. Sert à comparer avec Figma.
 */
export function Gallery() {
  const now = useNow();
  return (
    <main className={styles.gallery}>
      {THEMES.map((theme) => (
        <section key={theme} data-theme={theme} className={styles.column}>
          <h2 className={styles.title}>
            {theme === "dark" ? "Sombre" : "Clair"}
          </h2>
          {DEMO_STATES.map((state) => {
            const view = widgetView(demoUsage(state, now), now);
            return (
              <div key={state} className={styles.row}>
                <span className={styles.caption}>{DEMO_LABELS[state]}</span>
                <div className={styles.taskbar}>
                  <Widget view={view} hovered={false} updateAvailable={false} />
                </div>
                <div className={styles.taskbar}>
                  <Widget view={view} hovered updateAvailable />
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}
