import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PLUGIN_INSTALL_COMMAND } from "../constants";
import { useNow } from "../hooks/useNow";
import { Onboarding } from "../onboarding/Onboarding";
import { useUsage } from "../usage/useUsage";
import { Flyout, type FlyoutTab } from "./Flyout";
import styles from "./FlyoutApp.module.css";

const send = (command: string, args?: Record<string, unknown>) =>
  void invoke(command, args).catch(() => {});

/**
 * Fenêtre du flyout. Rust décide quand l'ouvrir et la fermer (survol, épinglage) ; la page lui
 * signale la souris sur le panneau, la touche Échap et la hauteur du panneau.
 *
 * Tant qu'aucune limite n'est connue, le flyout affiche le premier lancement (SPEC §9) à la
 * place de ses onglets ; il bascule sur les limites dès le premier relevé.
 */
export function FlyoutApp() {
  const now = useNow();
  const usage = useUsage();
  const [tab, setTab] = useState<FlyoutTab>("now");
  const [copied, setCopied] = useState(false);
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

  const copy = () => {
    void navigator.clipboard
      .writeText(PLUGIN_INSTALL_COMMAND)
      .then(() => setCopied(true))
      .catch(() => {});
  };

  // Rien tant que Rust n'a pas répondu : évite d'afficher l'accueil une fraction de seconde.
  if (usage === null) return null;

  return (
    <div className={styles.window}>
      <div
        className={styles.hitArea}
        onMouseEnter={() => send("flyout_pointer", { inside: true })}
        onMouseLeave={() => send("flyout_pointer", { inside: false })}
      >
        {usage.updatedAt === null ? (
          <Onboarding
            ref={panel}
            usage={usage}
            copied={copied}
            onCopy={copy}
            onHelp={() => send("open_help")}
          />
        ) : (
          <Flyout
            ref={panel}
            usage={usage}
            now={now}
            tab={tab}
            onTabChange={setTab}
          />
        )}
      </div>
    </div>
  );
}

/**
 * La fenêtre prend la hauteur du panneau affiché (au moins 465 pour le flyout, plus avec un
 * bandeau ; moins pour le premier lancement). Le panneau change selon l'état : on observe
 * celui qui est monté.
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
