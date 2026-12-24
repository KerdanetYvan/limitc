# Architecture

```
Claude Code ──► mod « limitc » ──► fichiers JSON locaux ──► app Tauri (Rust) ──► UI React
```

La référence complète est la [spécification](SPEC.md). Ce document résume où vit chaque chose.

## Le mod (`plugin/`)

Un mod Claude Code (hooks en JavaScript) qui, à chaque mesure de la session, écrit un relevé dans `%LOCALAPPDATA%\LimitC\sessions\<sessionId>.json`. Un fichier par session, donc aucun conflit entre sessions. Il n'écrit jamais le contenu des conversations et ne touche à aucun identifiant.

## L'app (`app/src-tauri/`)

- `src/taskbar/` : **seul** module qui sait comment le widget est placé dans la barre des tâches. Si la technique cesse de fonctionner, le repli (fenêtre posée au-dessus de la barre) se fera ici sans toucher à l'UI.
  - `mod.rs` : l'affichage, via [`tauri-plugin-deskband11lib`](https://docs.rs/tauri-plugin-deskband11lib), qui accroche une webview à la barre et la recrée quand Explorer la détruit (redémarrage, DPI, écran débranché).
  - `input.rs` : la souris. Explorer ne transmet aucun clic aux fenêtres accrochées à la barre (constaté sur la build 26300). Un minuteur détecte le survol à partir de la position du curseur, et une fenêtre invisible posée sur le widget pendant le survol capte les clics. La page reçoit l'événement `widget://pointer` ; le menu du clic droit est ouvert par Rust.
- `deskband11lib.dll` : bibliothèque native livrée dans les sources de la crate `deskband11lib`. En développement, la crate la trouve seule. Pour l'installeur, `scripts/prepare-deskband-dll.mjs` (lancé par `pnpm bundle`) la copie depuis ces sources, à la version de `Cargo.lock`, dans `src-tauri/resources/`. On ne s'appuie pas sur la copie faite par le script de build de la crate : elle atterrit au mauvais endroit avec Cargo récent ([issue #2](https://github.com/airtaxi/Deskband11Lib/issues/2)) et n'a pas lieu quand le cache de la CI évite de relancer ce script.
- `tauri.release.conf.json` : ajouts à la config pour l'installeur (la DLL). Séparé, car Tauri vérifie la présence des fichiers dès la compilation, y compris en debug.

- `src/usage/` : les données d'usage (SPEC §4).
  - `reading.rs` : format des relevés, lu avec tolérance (champs inconnus ignorés, champs absents par défaut).
  - `scanner.rs` : lecture du dossier `sessions`, cache par fichier, relecture d'un JSON à moitié écrit après 200 ms, suppression des relevés de plus de 8 jours.
  - `aggregate.rs` : fonction pure qui fusionne les relevés de toutes les sessions en `UsageState` (reset le plus lointain, fenêtre expirée à 0 %, session en cours, `kind` inconnus).
  - `history.rs` : `history.json`, un échantillon par changement de la limite hebdo, 14 jours, écriture atomique.
  - `mod.rs` : fil de surveillance (`notify`, plus une relecture toutes les 30 s), commande `get_usage` et événement `usage://update`.
  - `LIMITC_DATA_DIR` remplace `%LOCALAPPDATA%\LimitC` : c'est le mode démo, alimenté par `scripts/demo-readings.mjs`.
- `src/flyout.rs` : la fenêtre du flyout (SPEC §8). Machine à états pure et testée (survol, délai de fermeture de 300 ms, épinglage au clic, Échap, clic ailleurs) et placement au-dessus du widget. Le flyout s'affiche sans prendre le focus ; épinglé, il le prend malgré le verrou de premier plan de Windows (`taskbar::activate`).
- `src/onboarding.rs` : premier lancement (SPEC §9). Sans limite connue au démarrage, ouvre le flyout épinglé dès que le widget est dans la barre ; commande « Aide » (README, via `tauri-plugin-opener`).

- `src/menu.rs` : menu du clic droit (« Aide », « Lancer au démarrage », version, « Quitter ») et lancement au démarrage de Windows, activé une seule fois par défaut (jamais en développement).
- `src/seasonal_icon.rs` : icône de saison (SPEC §6) : calendrier, puis `seasonal_icon/windows_shell.rs` qui change l'icône des raccourcis et de la liste des applications.
- `src/settings.rs` : réglages persistants dans `<LOCALAPPDATA>\LimitC\settings.json` (lancement au démarrage, vérification automatique, version écartée par « Plus tard »).
- `src/updater.rs` : mise à jour (SPEC §14) avec `tauri-plugin-updater` : vérification au démarrage puis toutes les 24 h, et à la demande ; état envoyé aux pages (`update://state`) ; commandes du panneau (installer, réessayer, plus tard, fermer, voir sur GitHub). Seule connexion réseau de l'app : `latest.json` et l'installeur sur GitHub.
- `src/lib.rs` : assemblage ; instance unique (`tauri-plugin-single-instance`) : relancer LimitC ouvre le flyout de l'instance en cours.

Deux pages web, une par fenêtre : `index.html` (widget) et `flyout.html` (flyout, qui affiche aussi le premier lancement tant qu'aucune limite n'est connue).

## L'UI (`app/src/`)

React + TypeScript + CSS Modules. Le thème (`data-theme` sur `<html>`) est posé par Rust d'après le thème **système** de Windows, celui de la barre des tâches, qui peut différer du thème des applications.

- `usage/types.ts` : `UsageState`, l'état normalisé envoyé par Rust (SPEC §4). `usage/demo.ts` : données fictives, une par situation de la maquette.
- `widget/widgetView.ts` : logique pure qui choisit l'état du widget (jauges, limite épuisée, en attente) ; `widget/format.ts` : pourcentages et comptes à rebours. Testés avec Vitest.
- `widget/Widget.tsx`, `widget/Gauge.tsx` : le widget « Empilé » (Figma `6:323`) et la jauge (`6:282`). Les icônes SVG viennent de Figma, telles quelles (`assets/icons/`).
- `flyout/` : le flyout (Figma `11:742`). `format.ts` (rythme, lignes de réinitialisation, âge, nom du modèle) et `chart.ts` (géométrie de la courbe 7 jours de part et d'autre d'un reset) sont purs et testés ; `WeeklyChart.tsx` dessine la courbe en SVG fait main.
- `update/` : panneau de mise à jour (Figma `22:982`, quatre états) et notes de version en texte brut ; `flyout/Banner.tsx` : bandeaux « Version X disponible » et « Plugin à mettre à jour » (Figma `22:908`) ; `ui/Button.tsx` : boutons principal et secondaire.
- `onboarding/` : le panneau du premier lancement (Figma `15:770`), affiché par `flyout/FlyoutApp.tsx` tant qu'aucune limite n'est connue ; la commande copiée est dans `constants.ts`.
- `hooks/useNow.ts` : l'heure, rafraîchie chaque minute pour les comptes à rebours.
- `dev/Gallery.tsx` : en développement seulement, `?gallery` (widget), `?gallery=flyout` et `?gallery=onboarding` affichent tous les états dans les deux thèmes, pour comparer avec Figma.

La webview n'a aucun accès au système de fichiers : tout passe par Rust.
