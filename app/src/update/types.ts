/** État de la mise à jour envoyé par Rust (`updater.rs`, SPEC §14). */
export type UpdatePanel = "available" | "downloading" | "failed" | "upToDate";

export type UpdateState = {
  currentVersion: string;
  available: { version: string; notes: string } | null;
  /** Pastille du widget : version disponible, pas écartée par « Plus tard ». */
  dot: boolean;
  /** Panneau affiché dans le flyout, s'il y en a un. */
  panel: UpdatePanel | null;
  /** Avancement du téléchargement, de 0 à 100. */
  progress: number | null;
  /** Ce qui a échoué : la vérification ou l'installation. */
  failure: "check" | "install" | null;
  /** Heure de la dernière recherche manuelle réussie. */
  checkedAt: number | null;
  autoCheck: boolean;
};
