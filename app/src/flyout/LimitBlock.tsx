import { Gauge } from "../widget/Gauge";
import type { Pace } from "./format";
import styles from "./Flyout.module.css";

type LimitBlockProps = {
  name: string;
  /** Valeur affichée à droite du nom (« 42 % »). */
  value: string;
  percent: number;
  limit: "session" | "weekly";
  detail?: string;
  pace?: Pace;
};

/** Ligne de limite du flyout (Figma 6:324) : nom et valeur, jauge, détail, rythme. */
export function LimitBlock({
  name,
  value,
  percent,
  limit,
  detail,
  pace,
}: LimitBlockProps) {
  return (
    <section className={styles.block}>
      <div className={styles.titleRow}>
        <span>{name}</span>
        <span>{value}</span>
      </div>
      <Gauge limit={limit} percent={percent} size="large" label={name} />
      {detail && <p className={styles.detail}>{detail}</p>}
      {pace && (
        <p className={styles.pace} data-ahead={pace.ahead}>
          {pace.label}
        </p>
      )}
    </section>
  );
}
