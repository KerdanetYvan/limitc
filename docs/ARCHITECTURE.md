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
- `build.rs` : remet `deskband11lib.dll` à côté de l'exécutable. Le script du plugin la dépose un niveau trop haut avec l'organisation du dossier de build de Cargo 1.100.
- `tauri.release.conf.json` : ajouts à la config pour l'installeur (la DLL). Séparé, car Tauri vérifie la présence des fichiers dès la compilation, y compris en debug.

À venir (phase 3) : lecture et agrégation des relevés, historique, événement `usage://update` et commande `get_usage`.

## L'UI (`app/src/`)

React + TypeScript + CSS Modules. Le thème (`data-theme` sur `<html>`) est posé par Rust d'après le thème **système** de Windows, celui de la barre des tâches, qui peut différer du thème des applications.

La webview n'a aucun accès au système de fichiers : tout passe par Rust.
