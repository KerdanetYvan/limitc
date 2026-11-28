import type { Limit, UsageState } from "../usage/types";
import { formatCountdown, formatWeekdayTime } from "./format";

/** Ce que le widget affiche (SPEC §7, variante « Empilé »). */
export type WidgetView =
  | { kind: "gauges"; session: Limit | null; weekly: Limit | null }
  | { kind: "exhausted"; limit: "session" | "weekly"; resetLabel: string }
  | { kind: "waiting" };

const isExhausted = (limit: Limit | null): limit is Limit =>
  limit !== null && limit.percent >= 100;

/**
 * Choisit l'état du widget.
 * - Hebdo épuisée (seule ou avec la session) : réinitialisation hebdo, « mardi à 09:00 ».
 * - Session épuisée : compte à rebours, « dans 2 h 14 ».
 * - Aucune limite connue : en attente de Claude Code.
 * - Sinon les jauges ; une limite absente masque sa ligne.
 */
export function widgetView(usage: UsageState, now: number): WidgetView {
  const { session, weekly } = usage;
  if (isExhausted(weekly)) {
    return {
      kind: "exhausted",
      limit: "weekly",
      resetLabel: formatWeekdayTime(weekly.resetsAt),
    };
  }
  if (isExhausted(session)) {
    return {
      kind: "exhausted",
      limit: "session",
      resetLabel: formatCountdown(session.resetsAt, now),
    };
  }
  if (session === null && weekly === null) return { kind: "waiting" };
  return { kind: "gauges", session, weekly };
}
