import { forwardRef } from "react";
import { formatAge } from "../flyout/format";
import { Button } from "../ui/Button";
import { Gauge } from "../widget/Gauge";
import { plainNotes } from "./notes";
import type { UpdateState } from "./types";
import styles from "./UpdatePanel.module.css";

export type UpdateActions = {
  install: () => void;
  check: () => void;
  later: () => void;
  close: () => void;
  openRelease: () => void;
};

type UpdatePanelProps = {
  update: UpdateState;
  now: number;
  actions: UpdateActions;
};

/** Panneau de mise à jour (Figma 22:982), affiché dans le flyout. */
export const UpdatePanel = forwardRef<HTMLDivElement, UpdatePanelProps>(
  function UpdatePanel({ update, now, actions }, ref) {
    const target = update.available?.version ?? update.currentVersion;

    return (
      <div ref={ref} className={styles.panel}>
        {update.panel === "available" && update.available && (
          <>
            <Header
              title="Mise à jour disponible"
              subtitle={`Version ${update.currentVersion} → ${target}`}
            />
            <hr className={styles.separator} />
            <section className={styles.notes}>
              <h2 className={styles.notesTitle}>Nouveautés</h2>
              <p className={styles.notesText}>
                {plainNotes(update.available.notes) || "—"}
              </p>
            </section>
            <div className={styles.actions}>
              <Button onClick={actions.install}>Installer et redémarrer</Button>
              <Button variant="secondary" onClick={actions.later}>
                Plus tard
              </Button>
            </div>
          </>
        )}

        {update.panel === "downloading" && (
          <>
            <Header title="Téléchargement…" subtitle={`Version ${target}`} />
            <hr className={styles.separator} />
            <div className={styles.progress}>
              <Gauge
                limit="session"
                percent={update.progress ?? 0}
                size="large"
                critical={false}
                label="Téléchargement de la mise à jour"
              />
              <p className={styles.secondary}>
                {Math.round(update.progress ?? 0)}&nbsp;% · LimitC redémarrera à
                la fin.
              </p>
            </div>
          </>
        )}

        {update.panel === "failed" && (
          <>
            <Header
              title={
                update.failure === "check"
                  ? "Vérification impossible"
                  : "La mise à jour a échoué"
              }
              subtitle="Vérifie ta connexion, puis réessaie."
            />
            <hr className={styles.separator} />
            <div className={styles.actions}>
              <Button
                onClick={
                  update.failure === "check" ? actions.check : actions.install
                }
              >
                Réessayer
              </Button>
              <Button variant="secondary" onClick={actions.openRelease}>
                Voir sur GitHub
              </Button>
            </div>
          </>
        )}

        {update.panel === "upToDate" && (
          <>
            <Header
              title="LimitC est à jour"
              subtitle={`Version ${update.currentVersion} · vérifié ${formatAge(update.checkedAt, now)}`}
            />
            <hr className={styles.separator} />
            <div className={styles.actions}>
              <Button variant="secondary" onClick={actions.close}>
                Fermer
              </Button>
            </div>
          </>
        )}
      </div>
    );
  },
);

function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.secondary}>{subtitle}</p>
    </header>
  );
}
