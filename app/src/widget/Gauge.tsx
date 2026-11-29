import styles from "./Gauge.module.css";

type GaugeProps = {
  /** Couleur de remplissage : `usage-session` ou `usage-weekly`. */
  limit: "session" | "weekly";
  percent: number;
  /** `compact` : 6 px, dans le widget ; `large` : 8 px sur toute la largeur, dans le flyout. */
  size?: "compact" | "large";
  /** Nom lu par les lecteurs d'écran. */
  label?: string;
  /** `false` : reste orange à 100 % (barre de progression, SPEC §14). */
  critical?: boolean;
};

/** Jauge remplie de gauche à droite (Figma 6:282). À 100 % : couleur `usage-critical`. */
export function Gauge({
  limit,
  percent,
  size = "compact",
  label,
  critical = true,
}: GaugeProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div
      className={styles.track}
      data-size={size}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <div
        className={styles.fill}
        data-limit={limit}
        data-critical={critical && clamped >= 100}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
