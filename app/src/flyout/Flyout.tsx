import { forwardRef, type ReactNode } from "react";
import type { Limit, UsageState } from "../usage/types";
import { formatPercent } from "../widget/format";
import {
  WINDOW,
  formatAge,
  modelName,
  pace,
  sessionResetDetail,
  weeklyResetDetail,
} from "./format";
import { LimitBlock } from "./LimitBlock";
import { WeeklyChart } from "./WeeklyChart";
import styles from "./Flyout.module.css";

export type FlyoutTab = "now" | "overview";

type FlyoutProps = {
  usage: UsageState;
  now: number;
  tab: FlyoutTab;
  onTabChange: (tab: FlyoutTab) => void;
  /** Bandeaux de mise à jour (app, plugin), au-dessus du pied (SPEC §14). */
  banners?: ReactNode;
};

/** Détail et rythme d'une limite ; rien si sa fenêtre est déjà passée. */
function timing(
  limit: Limit,
  now: number,
  duration: number,
  detail: (resetsAt: number, now: number) => string,
) {
  if (limit.resetsAt <= now) return {};
  return {
    detail: detail(limit.resetsAt, now),
    pace: pace(limit.percent, limit.resetsAt, duration, now),
  };
}

/**
 * Le flyout (Figma 11:742) : titre, onglets « Maintenant » et « Vue d'ensemble », pied avec
 * l'âge de la dernière mise à jour. La mention « Forfait Pro » de la maquette est masquée :
 * aucune source officielle (SPEC §8).
 */
export const Flyout = forwardRef<HTMLDivElement, FlyoutProps>(function Flyout(
  { usage, now, tab, onTabChange, banners },
  ref,
) {
  const { session, weekly, weeklyFable, current } = usage;

  return (
    <div ref={ref} className={styles.panel}>
      <header className={styles.header}>
        <h1 className={styles.title}>Ton usage</h1>
      </header>

      <div className={styles.tabs} role="tablist">
        <Tab
          label="Maintenant"
          active={tab === "now"}
          onSelect={() => onTabChange("now")}
        />
        <Tab
          label="Vue d'ensemble"
          active={tab === "overview"}
          onSelect={() => onTabChange("overview")}
        />
      </div>

      {tab === "now" && (
        <>
          {session && (
            <LimitBlock
              name="Session (5 h)"
              value={formatPercent(session.percent)}
              percent={session.percent}
              limit="session"
              {...timing(session, now, WINDOW.session, sessionResetDetail)}
            />
          )}
          {weekly && (
            <LimitBlock
              name="Hebdomadaire"
              value={formatPercent(weekly.percent)}
              percent={weekly.percent}
              limit="weekly"
              {...timing(weekly, now, WINDOW.weekly, weeklyResetDetail)}
            />
          )}
          {current && (
            <>
              <hr className={styles.separator} />
              <p className={styles.sectionTitle}>Session en cours</p>
              <div className={styles.titleRow}>
                <span>Modèle actif</span>
                <span>{modelName(current.model)}</span>
              </div>
              <LimitBlock
                name="Contexte"
                value={formatPercent(current.contextPercent)}
                percent={current.contextPercent}
                limit="session"
                detail="Fenêtre de contexte utilisée"
              />
            </>
          )}
        </>
      )}

      {tab === "overview" && (
        <>
          {weeklyFable && (
            <>
              <LimitBlock
                name="Hebdomadaire — Fable"
                value={formatPercent(weeklyFable.percent)}
                percent={weeklyFable.percent}
                limit="weekly"
                {...timing(weeklyFable, now, WINDOW.weekly, weeklyResetDetail)}
              />
              <hr className={styles.separator} />
            </>
          )}
          <p className={styles.sectionTitle}>
            7 derniers jours · cumul de la limite hebdo
          </p>
          <WeeklyChart history={usage.history} now={now} />
        </>
      )}

      {banners && <div className={styles.banners}>{banners}</div>}
      <hr className={styles.footerSeparator} />
      <footer className={styles.footer}>
        <span>Dernière mise à jour</span>
        <span>{formatAge(usage.updatedAt, now)}</span>
      </footer>
    </div>
  );
});

function Tab({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={styles.tab}
      onClick={onSelect}
    >
      {label}
    </button>
  );
}
