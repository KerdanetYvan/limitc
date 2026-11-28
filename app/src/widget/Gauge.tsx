import styles from "./Gauge.module.css";

type GaugeProps = {
  /** Couleur de remplissage : `usage-session` ou `usage-weekly`. */
  limit: "session" | "weekly";
  percent: number;
};

/** Jauge remplie de gauche à droite (Figma 6:282). À 100 % : couleur `usage-critical`. */
export function Gauge({ limit, percent }: GaugeProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div
      className={styles.track}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <div
        className={styles.fill}
        data-limit={limit}
        data-critical={clamped >= 100}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
