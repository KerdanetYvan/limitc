import { Banner } from "../flyout/Banner";
import { Flyout } from "../flyout/Flyout";
import type { UpdateState } from "../update/types";
import { UpdatePanel } from "../update/UpdatePanel";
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
 * `?gallery=update` : les états du panneau de mise à jour et les bandeaux du flyout.
 * Sert à comparer avec Figma.
 */
export function Gallery({ page }: { page: string }) {
  const now = useNow();

  if (page === "update") {
    const base: UpdateState = {
      currentVersion: "1.0.0",
      available: {
        version: "1.1.0",
        notes: [
          "- Courbe hebdomadaire plus précise",
          "- Correction après redémarrage de l'Explorateur",
        ].join("\n"),
      },
      dot: true,
      panel: "available",
      progress: 60,
      failure: "install",
      checkedAt: now,
      autoCheck: true,
    };
    const panels: UpdateState["panel"][] = [
      "available",
      "downloading",
      "failed",
      "upToDate",
    ];
    const noop = () => {};
    const actions = {
      install: noop,
      check: noop,
      later: noop,
      close: noop,
      openRelease: noop,
    };
    return (
      <main className={styles.flyouts}>
        {THEMES.map((theme) => (
          <section key={theme} data-theme={theme} className={styles.flyoutRow}>
            <h2 className={styles.title}>{themeName(theme)}</h2>
            {panels.map((panel) => (
              <UpdatePanel
                key={panel}
                update={{ ...base, panel }}
                now={now}
                actions={actions}
              />
            ))}
            <Flyout
              usage={demoUsage("gauges", now)}
              now={now}
              tab="now"
              onTabChange={noop}
              banners={
                <>
                  <Banner
                    message="Version 1.1.0 disponible"
                    action="Mettre à jour"
                    onAction={noop}
                  />
                  <Banner
                    message="Plugin à mettre à jour"
                    action="Copier la commande"
                    onAction={noop}
                  />
                </>
              }
            />
          </section>
        ))}
      </main>
    );
  }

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
