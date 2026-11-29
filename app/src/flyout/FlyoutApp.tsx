import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PLUGIN_INSTALL_COMMAND, PLUGIN_UPDATE_COMMAND } from "../constants";
import { useNow } from "../hooks/useNow";
import { Onboarding } from "../onboarding/Onboarding";
import { UpdatePanel, type UpdateActions } from "../update/UpdatePanel";
import { useUpdate } from "../update/useUpdate";
import { useUsage } from "../usage/useUsage";
import { Banner } from "./Banner";
import { Flyout, type FlyoutTab } from "./Flyout";
import styles from "./FlyoutApp.module.css";

const send = (command: string, args?: Record<string, unknown>) =>
  void invoke(command, args).catch(() => {});

const UPDATE_ACTIONS: UpdateActions = {
  install: () => send("update_install"),
  check: () => send("update_check"),
  later: () => send("update_later"),
  close: () => send("update_close"),
  openRelease: () => send("update_open_release"),
};

/**
 * Fenêtre du flyout. Rust décide quand l'ouvrir et la fermer (survol, épinglage) ; la page lui
 * signale la souris sur le panneau, la touche Échap et la hauteur du panneau.
 *
 * Contenu, par priorité :
 * 1. le panneau de mise à jour, quand il est ouvert (SPEC §14) ;
 * 2. le premier lancement, tant qu'aucune limite n'est connue (SPEC §9) ;
 * 3. les onglets, avec les bandeaux de mise à jour de l'app et du plugin.
 */
export function FlyoutApp() {
  const now = useNow();
  const usage = useUsage();
  const update = useUpdate();
  const [tab, setTab] = useState<FlyoutTab>("now");
  const [copied, setCopied] = useState<"install" | "update" | null>(null);
  const panel = usePanelHeight();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") send("flyout_close");
    };
    // Le focus quitte vraiment le flyout (clic ailleurs) : ferme un flyout épinglé. À
    // l'épinglage, le focus fait un aller-retour entre la fenêtre et la page : on vérifie
    // après un court délai qu'il est bien parti.
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!document.hasFocus()) send("flyout_blur");
      }, 150);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      clearTimeout(blurTimer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const copy = (which: "install" | "update") => {
    const command =
      which === "install" ? PLUGIN_INSTALL_COMMAND : PLUGIN_UPDATE_COMMAND;
    void navigator.clipboard
      .writeText(command)
      .then(() => setCopied(which))
      .catch(() => {});
  };

  // Rien tant que Rust n'a pas répondu : évite d'afficher l'accueil une fraction de seconde.
  if (usage === null) return null;

  const banners = (
    <>
      {update?.available && (
        <Banner
          message={`Version ${update.available.version} disponible`}
          action="Mettre à jour"
          onAction={() => send("update_show")}
        />
      )}
      {usage.pluginOutdated && (
        <Banner
          message="Plugin à mettre à jour"
          action={
            copied === "update" ? "Commande copiée" : "Copier la commande"
          }
          onAction={() => copy("update")}
        />
      )}
    </>
  );
  const hasBanners = Boolean(update?.available) || usage.pluginOutdated;

  return (
    <div className={styles.window}>
      <div
        className={styles.hitArea}
        onMouseEnter={() => send("flyout_pointer", { inside: true })}
        onMouseLeave={() => send("flyout_pointer", { inside: false })}
      >
        {update?.panel ? (
          <UpdatePanel
            ref={panel}
            update={update}
            now={now}
            actions={UPDATE_ACTIONS}
          />
        ) : usage.updatedAt === null ? (
          <Onboarding
            ref={panel}
            usage={usage}
            copied={copied === "install"}
            onCopy={() => copy("install")}
            onHelp={() => send("open_help")}
          />
        ) : (
          <Flyout
            ref={panel}
            usage={usage}
            now={now}
            tab={tab}
            onTabChange={setTab}
            banners={hasBanners ? banners : undefined}
          />
        )}
      </div>
    </div>
  );
}

/**
 * La fenêtre prend la hauteur du panneau affiché (au moins 465 pour le flyout, plus avec un
 * bandeau ; moins pour le premier lancement et la mise à jour). Le panneau change selon l'état :
 * on observe celui qui est monté.
 */
function usePanelHeight() {
  const observer = useRef<ResizeObserver | null>(null);
  return useCallback((element: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    observer.current = new ResizeObserver(() =>
      send("flyout_resize", { height: element.offsetHeight }),
    );
    observer.current.observe(element);
  }, []);
}
