/** Une limite d'utilisation : pourcentage consommé et date de réinitialisation (ms). */
export type Limit = { percent: number; resetsAt: number };

/** État normalisé envoyé par Rust (SPEC §4). */
export type UsageState = {
  updatedAt: number | null;
  /** Le mod a écrit au moins un relevé, même sans limite (étape 2 du premier lancement). */
  hasSessions: boolean;
  pluginOutdated: boolean;
  session: Limit | null;
  weekly: Limit | null;
  weeklyFable: Limit | null;
  current: { model: string; contextPercent: number } | null;
  history: { t: number; weeklyPercent: number; resetsAt: number }[];
};

export const EMPTY_USAGE: UsageState = {
  updatedAt: null,
  hasSessions: false,
  pluginOutdated: false,
  session: null,
  weekly: null,
  weeklyFable: null,
  current: null,
  history: [],
};
