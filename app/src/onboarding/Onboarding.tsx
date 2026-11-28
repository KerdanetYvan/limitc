import { forwardRef } from "react";
import etapeFaite from "../assets/icons/etape-faite.svg";
import { PLUGIN_INSTALL_COMMAND } from "../constants";
import type { UsageState } from "../usage/types";
import styles from "./Onboarding.module.css";

export type StepState = "done" | "current" | "todo";

/** État des trois étapes (SPEC §9). */
export function steps(usage: UsageState): [StepState, StepState, StepState] {
  const pluginInstalled = usage.hasSessions || usage.updatedAt !== null;
  const firstReading = usage.updatedAt !== null;
  return [
    "done",
    pluginInstalled ? "done" : "current",
    firstReading ? "done" : pluginInstalled ? "current" : "todo",
  ];
}

const SUBTITLES = [
  "Tout est prêt.",
  "Encore une étape pour voir tes limites.",
  "Encore deux étapes pour voir tes limites.",
];

type OnboardingProps = {
  usage: UsageState;
  copied: boolean;
  onCopy: () => void;
  onHelp: () => void;
};

/** Premier lancement (Figma 15:770). */
export const Onboarding = forwardRef<HTMLDivElement, OnboardingProps>(
  function Onboarding({ usage, copied, onCopy, onHelp }, ref) {
    const [widget, plugin, message] = steps(usage);
    const remaining = [plugin, message].filter((s) => s !== "done").length;
    const [command, marketplace] = PLUGIN_INSTALL_COMMAND.split(" --");

    return (
      <div ref={ref} className={styles.panel}>
        <header className={styles.header}>
          <h1 className={styles.title}>Bienvenue</h1>
          <p className={styles.secondary}>{SUBTITLES[remaining]}</p>
        </header>
        <hr className={styles.separator} />

        <Step
          number={1}
          state={widget}
          title="Widget installé"
          description="Il est dans ta barre des tâches."
        />
        <Step
          number={2}
          state={plugin}
          title="Installer le plugin"
          description="Colle cette commande dans un terminal."
        />
        {plugin !== "done" && (
          <div className={styles.command}>
            <pre className={styles.code}>
              {command}
              {"\n  --"}
              {marketplace}
            </pre>
            <button type="button" className={styles.button} onClick={onCopy}>
              {copied ? "Commande copiée" : "Copier la commande"}
            </button>
          </div>
        )}
        <Step
          number={3}
          state={message}
          title="Envoyer un message"
          description="Dans Claude Code : terminal, VS Code ou application desktop."
        />

        <hr className={styles.separator} />
        <footer className={styles.footer}>
          <span className={styles.secondary}>
            En attente du premier relevé…
          </span>
          <button type="button" className={styles.help} onClick={onHelp}>
            Aide
          </button>
        </footer>
      </div>
    );
  },
);

function Step({
  number,
  state,
  title,
  description,
}: {
  number: number;
  state: StepState;
  title: string;
  description: string;
}) {
  return (
    <div className={styles.step} data-state={state}>
      {state === "done" ? (
        <img
          className={styles.badge}
          src={etapeFaite}
          alt="Fait"
          width={22}
          height={22}
        />
      ) : (
        <span className={styles.badge} aria-hidden="true">
          {number}
        </span>
      )}
      <div className={styles.stepText}>
        <span className={styles.stepTitle}>{title}</span>
        <span className={styles.stepDescription}>{description}</span>
      </div>
    </div>
  );
}
