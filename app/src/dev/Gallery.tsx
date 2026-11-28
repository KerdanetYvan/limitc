import { Flyout } from "../flyout/Flyout";
import { Onboarding } from "../onboarding/Onboarding";
import { EMPTY_USAGE } from "../usage/types";
import { useNow } from "../hooks/useNow";
import { DEMO_LABELS, DEMO_STATES, demoUsage } from "../usage/demo";
import { Widget } from "../widget/Widget";
import { widgetView } from "../widget/widgetView";
import styles from "./Gallery.module.css";

const THEMES = ["dark", "light"] as const;
const themeName = (theme: (typeof THEMES)[number]) =>
  theme === "dark" ? "Sombre" : "Clair";

/**
 * Développement seulement. `?gallery` : tous les états du widget, dans les deux thèmes, au
 * repos et au survol, sur le fond de la barre des tâches. `?gallery=flyout` : le flyout, ses
 * deux onglets, dans les deux thèmes. `?gallery=onboarding` : les étapes du premier lancement.
 * Sert à comparer avec Figma.
 */
export function Gallery({ page }: { page: string }) {
  const now = useNow();

  if (page === "onboarding") {
    const states = [
      EMPTY_USAGE,
      { ...EMPTY_USAGE, hasSessions: true },
      demoUsage("gauges", now),
    ];
    return (
      <main className={styles.flyouts}>
        {THEMES.map((theme) => (
          <section key={theme} data-theme={theme} className={styles.flyoutRow}>
            <h2 className={styles.title}>{themeName(theme)}</h2>
            {states.map((usage, i) => (
              <Onboarding
                key={i}
                usage={usage}
                copied={i === 1}
                onCopy={() => {}}
                onHelp={() => {}}
              />
            ))}
          </section>
        ))}
      </main>
    );
  }

  if (page === "flyout") {
    const usage = demoUsage("gauges", now);
    return (
      <main className={styles.flyouts}>
        {THEMES.map((theme) => (
          <section key={theme} data-theme={theme} className={styles.flyoutRow}>
            <h2 className={styles.title}>{themeName(theme)}</h2>
            <Flyout usage={usage} now={now} tab="now" onTabChange={() => {}} />
            <Flyout
              usage={usage}
              now={now}
              tab="overview"
              onTabChange={() => {}}
            />
          </section>
        ))}
      </main>
    );
  }

  return (
    <main className={styles.gallery}>
      {THEMES.map((theme) => (
        <section key={theme} data-theme={theme} className={styles.column}>
          <h2 className={styles.title}>{themeName(theme)}</h2>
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
