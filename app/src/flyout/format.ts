import { formatCountdown, formatWeekdayTime } from "../widget/format";

const NBSP = "\u00a0";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Durée des fenêtres de limite. */
export const WINDOW = { session: 5 * HOUR, weekly: 7 * DAY } as const;

export type Pace = { ahead: boolean; label: string };

/**
 * Rythme (SPEC §8) : compare le pourcentage consommé à la part de la fenêtre déjà écoulée.
 * écoulé = 1 − (resetsAt − maintenant) / durée ; écart = arrondi(pourcentage − écoulé × 100).
 */
export function pace(
  percent: number,
  resetsAt: number,
  duration: number,
  now: number,
): Pace {
  const elapsed = 1 - (resetsAt - now) / duration;
  const gap = Math.round(percent - elapsed * 100);
  return gap > 0
    ? { ahead: true, label: `En avance de ${gap}${NBSP}% sur le rythme` }
    : { ahead: false, label: `Marge de ${-gap}${NBSP}% sur le rythme` };
}

/** « Réinitialisation dans 2 h 14 · à 11:10 » (session). */
export function sessionResetDetail(resetsAt: number, now: number): string {
  const time = new Date(resetsAt).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Réinitialisation ${formatCountdown(resetsAt, now)} · à ${time}`;
}

/** « Réinitialisation dans 3 j · mardi à 09:00 » (hebdo). */
export function weeklyResetDetail(resetsAt: number, now: number): string {
  const remaining = resetsAt - now;
  const delay =
    remaining >= DAY
      ? `dans ${Math.floor(remaining / DAY)}${NBSP}j`
      : formatCountdown(resetsAt, now);
  return `Réinitialisation ${delay} · ${formatWeekdayTime(resetsAt)}`;
}

/** « il y a 1 min » : âge de la dernière mise à jour. */
export function formatAge(updatedAt: number | null, now: number): string {
  if (updatedAt === null) return "—";
  const elapsed = Math.max(0, now - updatedAt);
  if (elapsed < MINUTE) return "à l'instant";
  if (elapsed < HOUR) return `il y a ${Math.floor(elapsed / MINUTE)}${NBSP}min`;
  if (elapsed < DAY) return `il y a ${Math.floor(elapsed / HOUR)}${NBSP}h`;
  return `il y a ${Math.floor(elapsed / DAY)}${NBSP}j`;
}

/**
 * Nom affiché d'un modèle : `$.session.model()` donne son identifiant (SPEC §3).
 * `claude-opus-5-5` → « Opus 5.5 », `claude-haiku-4-5-20251001` → « Haiku 4.5 »,
 * `claude-3-5-sonnet-20241022` → « Sonnet 3.5 ». Un identifiant inconnu est affiché tel quel.
 */
export function modelName(id: string): string {
  const clean = id.replace(/\[.*\]$/, "").trim();
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const recent = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(
    clean,
  );
  if (recent) {
    const [, family, major, minor] = recent;
    return `${capitalize(family!)} ${minor ? `${major}.${minor}` : major}`;
  }
  const legacy = /^claude-(\d+)(?:-(\d{1,2}))?-([a-z]+)(?:-\d{8})?$/.exec(
    clean,
  );
  if (legacy) {
    const [, major, minor, family] = legacy;
    return `${capitalize(family!)} ${minor ? `${major}.${minor}` : major}`;
  }
  return clean;
}
