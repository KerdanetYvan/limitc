import styles from "./WeeklyChart.module.css";

const DAY = 24 * 60 * 60_000;

/** Géométrie de la courbe (Figma 13:698) : 288 × 180. */
export const CHART = {
  width: 288,
  height: 180,
  left: 28,
  right: 282,
  /** Ordonnées des repères 100 %, 50 % et 0 %. */
  top: 18,
  bottom: 156,
  /** Abscisse du premier et du dernier jour. */
  firstDay: 40,
  lastDay: 276,
} as const;

const dayX = (index: number) =>
  CHART.firstDay + (index * (CHART.lastDay - CHART.firstDay)) / 6;
const percentY = (percent: number) =>
  CHART.bottom - (percent / 100) * (CHART.bottom - CHART.top);

/** Les 7 derniers jours, aujourd'hui compris, en abrégé (« dim. »). */
export function lastSevenDays(now: number): string[] {
  return Array.from({ length: 7 }, (_, i) =>
    new Date(now - (6 - i) * DAY).toLocaleDateString("fr-FR", {
      weekday: "short",
    }),
  );
}

/**
 * Courbe « 7 derniers jours · cumul de la limite hebdo » (SPEC §8), en SVG fait main.
 * Phase 4 : axes et jours. Les points, les aires et le reset arrivent en phase 5.
 */
export function WeeklyChart({ now }: { now: number }) {
  return (
    <svg
      className={styles.chart}
      width={CHART.width}
      height={CHART.height}
      viewBox={`0 0 ${CHART.width} ${CHART.height}`}
      role="img"
      aria-label="Cumul de la limite hebdo sur les 7 derniers jours"
    >
      {[100, 50, 0].map((percent) => (
        <g key={percent}>
          <line
            className={styles.grid}
            x1={CHART.left}
            x2={CHART.right}
            y1={percentY(percent)}
            y2={percentY(percent)}
          />
          <text
            className={styles.axis}
            x={CHART.left - 4}
            y={percentY(percent) + 3}
            textAnchor="end"
          >
            {percent}&nbsp;%
          </text>
        </g>
      ))}
      {lastSevenDays(now).map((day, i) => (
        <text
          key={i}
          className={styles.axis}
          x={dayX(i)}
          y={CHART.bottom + 17}
          textAnchor="middle"
        >
          {day}
        </text>
      ))}
    </svg>
  );
}
