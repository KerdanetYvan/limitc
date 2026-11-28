/** Espace insécable entre un nombre et son unité (« 42 % », « 2 h 14 »), comme la maquette. */
const NBSP = "\u00a0";

const MINUTE = 60_000;

/** « 42 % » : arrondi à l'entier. */
export function formatPercent(percent: number): string {
  return `${Math.round(percent)}${NBSP}%`;
}

/**
 * Compte à rebours d'une réinitialisation proche (session de 5 h) : « dans 2 h 14 ».
 * Arrondi à la minute supérieure, pour ne jamais annoncer « dans 0 min » avant l'heure.
 */
export function formatCountdown(resetsAt: number, now: number): string {
  const minutes = Math.max(1, Math.ceil((resetsAt - now) / MINUTE));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `dans ${rest}${NBSP}min`;
  return `dans ${hours}${NBSP}h${NBSP}${String(rest).padStart(2, "0")}`;
}

/** Réinitialisation lointaine (hebdo) : « mardi à 09:00 », à l'heure locale. */
export function formatWeekdayTime(resetsAt: number): string {
  const date = new Date(resetsAt);
  const weekday = date.toLocaleDateString("fr-FR", { weekday: "long" });
  const time = date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${weekday} à ${time}`;
}
