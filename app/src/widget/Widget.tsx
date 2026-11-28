import rotationComete from "../assets/icons/rotation-comete.svg";
import attentePrise from "../assets/icons/attente-prise.svg";
import pastilleMiseAJour from "../assets/icons/pastille-mise-a-jour.svg";
import type { Limit } from "../usage/types";
import { Gauge } from "./Gauge";
import { formatPercent } from "./format";
import type { WidgetView } from "./widgetView";
import styles from "./Widget.module.css";

type WidgetProps = {
  view: WidgetView;
  /** Survol signalé par Rust (`:hover` ne fonctionne pas dans la barre). */
  hovered: boolean;
  /** Pastille « Mise à jour » (Figma 22:880). */
  updateAvailable: boolean;
};

/** Widget de la barre des tâches, variante « Empilé » (Figma 6:323). */
export function Widget({ view, hovered, updateAvailable }: WidgetProps) {
  return (
    <div className={styles.widget} data-kind={view.kind} data-hovered={hovered}>
      {view.kind === "gauges" && (
        <>
          {view.session && (
            <GaugeRow label="5 h" limit="session" value={view.session} />
          )}
          {view.weekly && (
            <GaugeRow label="7 j" limit="weekly" value={view.weekly} />
          )}
        </>
      )}

      {view.kind === "exhausted" && (
        <>
          <span className={styles.exhaustedIcon} aria-hidden="true">
            <ThemedIcon src={rotationComete} />
          </span>
          <span className={styles.text}>
            <span className={styles.caption}>Réinitialisation</span>
            <span className={styles.headline}>{view.resetLabel}</span>
          </span>
        </>
      )}

      {view.kind === "waiting" && (
        <>
          <span className={styles.waitingIcon} aria-hidden="true">
            <ThemedIcon src={attentePrise} />
          </span>
          <span className={styles.text}>
            <span className={styles.caption}>En attente de</span>
            <span className={styles.headline}>Claude Code</span>
          </span>
        </>
      )}

      {updateAvailable && (
        <span
          className={styles.updateDot}
          role="img"
          aria-label="Mise à jour disponible"
        >
          <ThemedIcon src={pastilleMiseAJour} />
        </span>
      )}
    </div>
  );
}

/**
 * Icône Figma colorée par le thème : le SVG, inchangé, sert de masque (sa silhouette) et la
 * couleur vient de `--usage-session`, qui diffère entre les thèmes sombre et clair.
 */
function ThemedIcon({ src }: { src: string }) {
  return (
    <span
      className={styles.themedIcon}
      style={{ maskImage: `url("${src}")` }}
    />
  );
}

function GaugeRow({
  label,
  limit,
  value,
}: {
  label: string;
  limit: "session" | "weekly";
  value: Limit;
}) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <Gauge limit={limit} percent={value.percent} />
      <span className={styles.value}>{formatPercent(value.percent)}</span>
    </div>
  );
}
