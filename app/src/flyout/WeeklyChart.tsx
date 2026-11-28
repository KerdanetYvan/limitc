import type { UsageState } from "../usage/types";
import { CHART, buildChart } from "./chart";
import styles from "./WeeklyChart.module.css";

const percentY = (percent: number) =>
  CHART.bottom - (percent / 100) * (CHART.bottom - CHART.top);

type WeeklyChartProps = {
  history: UsageState["history"];
  now: number;
};

/**
 * Courbe « 7 derniers jours · cumul de la limite hebdo » (SPEC §8, Figma 13:698), en SVG fait
 * main : repères 0 / 50 / 100 %, un point par jour, l'ancienne fenêtre en gris, la chute du reset
 * en pointillés, la fenêtre en cours en orange, les aires à 15 %.
 */
export function WeeklyChart({ history, now }: WeeklyChartProps) {
  const chart = buildChart(history, now);
  const dayX = (i: number) =>
    CHART.firstDay + (i * (CHART.lastDay - CHART.firstDay)) / 6;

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
      {chart.days.map((day, i) => (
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

      {chart.series.map((series, i) => (
        <path
          key={`area-${i}`}
          className={styles.area}
          data-current={series.current}
          d={series.area}
        />
      ))}
      {chart.resets.map((reset, i) => (
        <g key={`reset-${i}`}>
          <line
            className={styles.reset}
            x1={reset.x}
            x2={reset.x}
            y1={reset.top}
            y2={CHART.bottom}
          />
          <text className={styles.axis} x={reset.x + 4} y={reset.top - 9}>
            Reset
          </text>
        </g>
      ))}
      {chart.series.map((series, i) => (
        <path
          key={`line-${i}`}
          className={styles.line}
          data-current={series.current}
          d={series.line}
        />
      ))}
      {chart.series.flatMap((series, i) =>
        series.points.map((point, j) => {
          const isLast = point === chart.last;
          return (
            <g key={`point-${i}-${j}`}>
              <circle
                className={styles.point}
                data-current={series.current}
                cx={point.x}
                cy={point.y}
                r={isLast ? 4 : 2.5}
              />
              <text
                className={isLast ? styles.lastLabel : styles.axis}
                x={point.x}
                y={point.y - 8}
                textAnchor="middle"
              >
                {Math.round(point.percent)}&nbsp;%
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
}
