import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PLUGIN_INSTALL_COMMAND } from "../constants";
import { useUsage } from "../usage/useUsage";
import { Onboarding } from "./Onboarding";
import styles from "./OnboardingApp.module.css";

/** Délai avant la fermeture, pour voir la dernière étape cochée. */
const CLOSE_DELAY_MS = 1500;

const send = (command: string, args?: Record<string, unknown>) =>
  void invoke(command, args).catch(() => {});

/** Fenêtre de premier lancement (SPEC §9). */
export function OnboardingApp() {
  const usage = useUsage();
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  // Toutes les étapes faites : la fenêtre se ferme d'elle-même.
  const done = usage.updatedAt !== null;
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => send("onboarding_close"), CLOSE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [done]);

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      send("onboarding_resize", { height: element.offsetHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") send("onboarding_close");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const copy = () => {
    void navigator.clipboard
      .writeText(PLUGIN_INSTALL_COMMAND)
      .then(() => setCopied(true))
      .catch(() => {});
  };

  return (
    <div className={styles.window}>
      <Onboarding
        ref={panel}
        usage={usage}
        copied={copied}
        onCopy={copy}
        onHelp={() => send("open_help")}
      />
    </div>
  );
}
