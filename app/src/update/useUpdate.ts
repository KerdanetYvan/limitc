import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { UpdateState } from "./types";

/** Événement envoyé par Rust à chaque changement (`updater.rs`). */
export const UPDATE_EVENT = "update://state";

/** L'état de la mise à jour : demandé au chargement, puis tenu à jour par Rust. */
export function useUpdate(): UpdateState | null {
  const [update, setUpdate] = useState<UpdateState | null>(null);

  useEffect(() => {
    let active = true;
    const unlisten = listen<UpdateState>(UPDATE_EVENT, ({ payload }) => {
      if (active) setUpdate(payload);
    });
    invoke<UpdateState | null>("update_get")
      .then((state) => {
        if (active && state) setUpdate(state);
      })
      .catch(() => {});
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, []);

  return update;
}
