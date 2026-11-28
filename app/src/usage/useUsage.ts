import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { UsageState } from "./types";

/** Événement envoyé par Rust à chaque changement (SPEC §4.8). */
export const USAGE_EVENT = "usage://update";

/**
 * L'état d'usage : demandé à Rust au chargement (la fenêtre peut être recréée à tout moment),
 * puis tenu à jour par `usage://update`. `null` tant que Rust n'a pas répondu, pour ne pas
 * confondre « pas encore reçu » avec « aucune limite connue ».
 */
export function useUsage(): UsageState | null {
  const [usage, setUsage] = useState<UsageState | null>(null);

  useEffect(() => {
    let active = true;
    const unlisten = listen<UsageState>(USAGE_EVENT, ({ payload }) => {
      if (active) setUsage(payload);
    });
    invoke<UsageState>("get_usage")
      .then((state) => {
        if (active) setUsage(state);
      })
      .catch(() => {});
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, []);

  return usage;
}
