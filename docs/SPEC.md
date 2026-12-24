# LimitC — spécification technique

> Document destiné à Claude Code. Rédigé le 28/11/2026.
> Les points marqués **[À VÉRIFIER]** ne sont pas confirmés : les tester avant de construire dessus.

## 0. Règles de travail

1. Avancer phase par phase (§10). À la fin de chaque phase, montrer le résultat et attendre ma validation.
2. La maquette Figma fait foi pour le visuel : la lire avec le MCP Figma, ne pas réinventer d'écran, de texte ni d'icône.
3. Si une API réelle diffère de ce document, l'API a raison : le signaler et corriger ce fichier.
4. Ne jamais lire, stocker ni transmettre d'identifiant ou de token Claude. Ne pas appeler d'endpoint non documenté.
5. Seule requête réseau autorisée : la recherche et le téléchargement des mises à jour sur GitHub (§14).
6. Me répondre en français, en expliquant simplement tout ce qui touche à Windows : je ne connais pas cet écosystème. Je maîtrise React et je débute en Rust.

## 1. Produit

Module pour la barre des tâches Windows 11, comme le module météo, qui affiche les limites d'utilisation de Claude : session (5 h) et hebdomadaire, en jauges remplies de gauche à droite. Au survol, un flyout donne le détail.

**Public visé** : utilisateurs de Claude Code avec un abonnement (terminal, extension VS Code, application desktop).

**Hors périmètre v1** : macOS, Linux, Windows 10, Claude Code lancé dans WSL, barre des tâches verticale, écran de réglages, installation silencieuse des mises à jour, canal bêta, winget. La signature de code arrive après les premières releases (§13).

**Limites connues, à écrire dans le README**
- L'usage fait dans Chat, Cowork ou sur claude.ai compte bien dans les limites, mais n'apparaît qu'à la prochaine réponse de Claude Code sur le PC (terminal, VS Code ou onglet Code de l'app desktop).
- Un utilisateur par clé API n'a pas de limites 5 h / hebdo.
- Un utilisateur sans Claude Code reste sur l'écran d'attente.

## 2. Architecture

```
Claude Code ──► mod « limitc » ──► fichiers JSON locaux ──► app Tauri (Rust) ──► UI React
```

| Brique | Choix | Raison |
|---|---|---|
| Collecte | Mod Claude Code (plugin) | Données fournies par l'API officielle des mods |
| App | Tauri 2 (≥ 2.13), Rust ≥ 1.92 | Léger, UI web fidèle à la maquette |
| UI | React + TypeScript + Vite, CSS Modules | Stack déjà maîtrisée |
| Barre des tâches | `tauri-plugin-deskband11lib` 1.6.2 | Plugin Tauri qui héberge une webview dans la barre et la recrée au besoin |
| État UI | React seul | Pas de bibliothèque d'état nécessaire |

Alternative écartée : WinUI 3 / WPF en C#. Plus natif, mais impose un nouveau langage et la réécriture du design, sans fonctionnalité en plus pour ce projet.

L'arborescence du dépôt est au §12.

## 3. Le mod (`plugin/`)

Références : <https://code.claude.com/docs/en/plugins/mods/create> et `/reference`. Claude Code ≥ 2.1.292 (commande d'installation du §9). Charger le skill `plugin-authoring` avant d'écrire le mod. Les types générés dans `.claude-plugin/types/` font foi.

### Comportement

| Événement | Action |
|---|---|
| `session.start` | Écrire le relevé de la session |
| `session.measure` | Réécrire le relevé (après chaque tour et quand un pourcentage change) |
| `session.end` | Réécrire avec `status: "ended"` (budget court : une seule écriture) |

- Données : `$.session.usage()` (`context`, `rateLimits[{kind, percentUsed, resetsAt}]`), `$.session.model()`, `$.session.id()`.
- Destination : `<LOCALAPPDATA>\LimitC\sessions\<sessionId>.json`, avec `$.env.get('LOCALAPPDATA')`. Un fichier par session : aucun conflit entre sessions.
- Si `LOCALAPPDATA` est absent, ne rien faire.
- Toujours terminer par `return next(e)`. Une erreur du mod ne doit jamais gêner la session : `try/catch` autour de la collecte et de l'écriture.
- Aucune interface dans Claude Code, aucun contenu de conversation écrit.
- Respecter l'analyse statique : appels `$.namespace.methode` écrits en entier, noms d'événements en littéraux.
- `$.fs.write` crée les dossiers parents (documenté dans les types et constaté en phase 1).
- Relire `$.session.id()` à chaque mesure : après `/clear`, la session change d'identifiant sans nouveau `session.start`.

### Contrat de données

```json
{
  "schema": 1,
  "pluginVersion": "1.0.0",
  "sessionId": "…",
  "status": "active",
  "measuredAt": 0,
  "model": "…",
  "context": { "percent": 62, "tokens": 0, "window": 0 },
  "rateLimits": [ { "kind": "…", "percentUsed": 42, "resetsAt": "…" } ]
}
```

`pluginVersion` est une constante du mod, égale à la version de `plugin.json` (contrôlé en CI). `measuredAt` est en millisecondes. `model`, `context` et `rateLimits` sont recopiés tels que reçus ; la normalisation se fait côté Rust.

**Constats de la phase 1** (28/11/2026, relevés bruts du terminal et de l'extension VS Code en Claude Code 2.1.332, et de l'onglet Code de l'app desktop, qui embarque la 2.1.330) :
- **`kind`** : `five_hour` (session) et `seven_day` (hebdo). Les types citent aussi `spend_limit` (passerelle Claude), hors périmètre.
- **Limite Fable** : jamais observée (compte testé sans elle). Le centre d'aide la décrit comme une limite hebdo séparée du forfait Max ; son `kind` reste inconnu. Côté Rust : un `kind` contenant `fable` alimente `weeklyFable`, tout autre `kind` inconnu est journalisé et ignoré (§4).
- **`resetsAt`** : ISO 8601 en UTC avec millisecondes, par ex. `2026-11-28T12:50:00.000Z`. Facultatif selon les types.
- **`$.session.model()`** : l'identifiant du modèle (`claude-opus-5-5`), pas son nom affiché. L'UI le convertit (« Opus 5.5 »).
- **Fréquence** : une mesure 0,5 à 5 s après le démarrage, puis une après chaque réponse ; un pourcentage qui bouge d'un point est capté.
- **Démarrage** : `usage()` renvoie souvent `rateLimits: []` et un `context` sans `tokens` ni `percent`. Un relevé sans limite ne doit donc jamais effacer une limite connue (l'agrégation du §4 le garantit).
- **Sessions éclair** : l'extension VS Code et l'app desktop ouvrent des sessions fermées aussitôt, sans mesure ni limite, parfois sans `session.end` (le relevé reste `active`). Elles ne doivent pas apparaître comme « session en cours » (§4.3 : ignorer un relevé actif sans aucune limite).
- **`surfaces`** (non écrit dans le relevé) : vide au démarrage, rempli à la première mesure (`terminal`, `vscode`, `desktop`).
- **Chat, Cowork et claude.ai** : ces conversations s'exécutent sur les serveurs d'Anthropic, pas dans Claude Code sur le PC. Un mod chargé là ne peut pas écrire dans `LOCALAPPDATA` ; leur usage n'est visible qu'à la mesure suivante d'une session Claude Code locale.

## 4. Backend Rust

1. **Lecture** : surveiller le dossier `sessions` (crate `notify`) avec une relecture de secours toutes les 30 s. `$.fs.write` n'est pas atomique : si le JSON est invalide, réessayer après 200 ms et garder la dernière valeur valide.
2. **Agrégation des limites** (communes au compte) : pour chaque `kind`, retenir le `resetsAt` le plus lointain, puis à égalité le `percentUsed` le plus élevé. Une session inactive ne doit pas faire reculer une jauge.
3. **Session en cours** (modèle, contexte) : le fichier `active` au `measuredAt` le plus récent, parmi ceux qui ont au moins une limite (pour écarter les sessions éclair, §3). S'il n'y en a aucun, masquer la section.
4. **Fenêtre expirée** (`resetsAt` passé, rien de plus récent) : afficher 0 % et conserver l'âge réel de la dernière mise à jour.
5. **`kind`** : `five_hour` → `session`, `seven_day` → `weekly`, un `kind` contenant `fable` → `weeklyFable`. Tout autre `kind` : l'ignorer et le journaliser.
6. **Historique** : `<LOCALAPPDATA>\LimitC\history.json`, échantillons `{ t, weeklyPercent, resetsAt }`, un à chaque changement. Écriture atomique (fichier temporaire puis renommage). Conserver 14 jours.
7. **Nettoyage** : supprimer les fichiers de session de plus de 8 jours.
8. **Vers l'UI** : un seul événement `usage://update` avec l'état normalisé, plus une commande `get_usage` au montage. La webview n'a aucun accès direct au système de fichiers.

```ts
type Limit = { percent: number; resetsAt: number };
type UsageState = {
  updatedAt: number | null;
  pluginOutdated: boolean;
  session: Limit | null;
  weekly: Limit | null;
  weeklyFable: Limit | null;
  current: { model: string; contextPercent: number } | null;
  history: { t: number; weeklyPercent: number; resetsAt: number }[];
};
```

### Application
- Une seule instance (`tauri-plugin-single-instance`).
- Lancement au démarrage de Windows (`tauri-plugin-autostart`), activé par défaut.
- Clic droit sur le widget : menu natif « Aide », « Rechercher des mises à jour », « Vérifier automatiquement » (coche), « Lancer au démarrage » (coche), version installée, « Quitter ».

## 5. Intégration à la barre des tâches

Plugin : <https://docs.rs/tauri-plugin-deskband11lib> et <https://github.com/airtaxi/Deskband11Lib> (exemple `bindings/rust/samples/tauri-clock`).

- `init()`, puis `TaskbarWindowController` dans le `setup`, fenêtre créée avec `taskbar_window_builder` en transparent.
- Largeur souhaitée 180 px effectifs, hauteur de barre 48 ; widget de 40 px centré verticalement. Placement : le plus proche du cadre Figma `3:130`.
- Embarquer `deskband11lib.dll` dans l'installeur (voir le README du plugin).
- Gérer la recréation de la fenêtre (redémarrage d'Explorer, DPI, écran débranché) : l'UI doit se recharger via `get_usage`, sans état à conserver.
- v1 : barre principale uniquement.

**Risque principal.** Cette intégration n'est pas une API officielle de Windows et peut casser après une mise à jour. Un projet ([taskbar-weather](https://github.com/laurentiu021/taskbar-weather)) rapporte que la technique `SetParent` n'affiche rien sur la build 26200.8973, alors qu'elle est utilisée ailleurs. D'où la phase 0.

**Repli** si la phase 0 échoue : fenêtre sans bordure, toujours au premier plan, posée au-dessus de la barre, masquée quand une application est en plein écran. Isoler le placement derrière un module Rust unique pour pouvoir changer de méthode sans toucher à l'UI. Me demander avant de basculer.

**Constat de la phase 0 (28/11/2026, build 26300.9974).** L'affichage dans la barre fonctionne, mais Explorer garde pour lui tous les clics de la zone : ni la webview ni une simple fenêtre Win32 accrochée à la barre ne reçoivent `WM_MOUSEACTIVATE` ou `WM_LBUTTONDOWN`, et le clic droit ouvre le menu de la barre. **Méthode retenue : hybride** (module `app/src-tauri/src/taskbar/`).
- Affichage : `tauri-plugin-deskband11lib`, inchangé.
- Survol : un minuteur Rust (50 ms) compare le curseur au rectangle du widget et vérifie que la barre est bien la fenêtre visible sous le curseur (rien en plein écran).
- Clics : pendant le survol seulement, une fenêtre invisible (superposée, opacité 1/255, sans activation) est posée au premier plan sur le widget.
- La webview ne reçoit aucun événement souris : Rust lui envoie `widget://pointer` (`enter`, `leave`, `click`) et ouvre lui-même le menu natif. `:hover` en CSS ne fonctionne pas dans le widget.

## 6. Design

Fichier : <https://www.figma.com/design/S8iKqSLBR2D3QOPDXUK3r6/Claude-Usage-Task-Bar>

| Élément | Nœud |
|---|---|
| Taskbar de référence | `3:130` |
| Jauge | `6:282` |
| Widget (tous les états) | `6:323` |
| Flyout (2 onglets) | `11:742` (`6:331`, `11:658`) |
| Courbe 7 jours | `13:698` |
| Premier lancement | `15:770` |
| Fenêtre de mise à jour | `22:982` |
| Bandeaux de mise à jour | `22:908` |
| Icône « limite épuisée » | `9:618` |
| Icône « attente » (prise débranchée) | `16:858` |
| Icône de l'application, classique | `35:2929` (48 px et plus) ; `38:5887`, `38:5985`, `38:6083` (16, 24, 32 px) |

Exporter les icônes en SVG depuis Figma. Aucun logo Claude, Anthropic ou Windows.

### Icônes de saison (décision du 24/12/2026)

| Période (bornes comprises) | Icône | Nœud (48 px et plus) |
|---|---|---|
| 15 octobre au 2 novembre | Halloween | `38:5063` |
| 1er décembre au 1er janvier | Noël | `36:3835` |
| Le reste de l'année | Classique | `35:2929` |

L'app vérifie la date locale au démarrage puis toutes les heures, et change l'icône de ses raccourcis (menu Démarrer, bureau) et de la liste des applications. `limitc.exe` (donc le Gestionnaire des tâches) et l'installeur gardent l'icône classique. Jamais en développement.

### Tokens (variables CSS)

| Token | Sombre | Clair |
|---|---|---|
| `bg` | `#202020` 96 % | `#F3F3F3` 96 % |
| `border` | blanc 8 % | noir 8 % |
| `hover` | blanc 7 % | blanc 70 % |
| `text` | `#FFFFFF` | `#1A1A1A` |
| `text-secondary` | `#C7C7C7` | `#5C5C5C` |
| `usage-session` | `#D97757` | `#C4633F` |
| `usage-weekly` | `#F0B8A0` | `#E39A7C` |
| `usage-critical` | `#FF6B6B` | `#C42B1C` |
| `usage-track` | blanc 14 % | noir 10 % |
| `flyout` | `#2C2C2C` | `#FAFAFA` |

- Police : `"Segoe UI Variable", "Segoe UI", sans-serif` (la maquette utilise Open Sans faute de Segoe : ajuster si un texte déborde).
- Thème : suivre le thème **système** de Windows (celui de la barre des tâches, distinct de celui des applications), en direct.

## 7. Widget (180 × 40, rayon 4, marge latérale 8)

| État | Condition | Affichage |
|---|---|---|
| Jauges | Cas normal | Lignes « 5 h » et « 7 j » : libellé 10 px, jauge 96 × 6, valeur 10 px semi-gras |
| Session épuisée | session ≥ 100 % | Icône 28 px, « Réinitialisation », « dans 2 h 14 » ; jauges masquées |
| Hebdo épuisée | hebdo ≥ 100 % | Idem avec « mardi à 09:00 » |
| Les deux épuisées | les deux ≥ 100 % | Affichage hebdo |
| En attente | aucune limite connue | Prise débranchée, « En attente de » / « Claude Code » |
| Survol | souris dessus | Fond `hover` |

- Variante « Empilé » par défaut. La variante « Fusionné » de la maquette n'est pas à développer en v1.
- Jauge à 100 % : couleur `usage-critical`.
- Comptes à rebours recalculés chaque minute.
- Une limite absente masque sa ligne (certains forfaits n'ont pas de limite 5 h).

## 8. Flyout (largeur 320, rayon 8, ombre `0 8 24` noir 35 %)

Fenêtre Tauri séparée, sans bordure, transparente, au premier plan, absente de la liste des applications, ancrée au-dessus du widget et gardée dans l'écran.

**Ouverture** : au survol. Elle reste ouverte quand la souris passe du widget au flyout (délai de fermeture 300 ms). Un clic sur le widget l'épingle ; un second clic, Échap ou un clic ailleurs la ferme.

**Contenu**
- Titre « Ton usage ». La mention « Forfait Pro » de la maquette n'a pas de source dans `usage()` : la masquer tant qu'aucune source officielle n'existe.
- Onglet **Maintenant** : Session (5 h), Hebdomadaire, puis « Session en cours » (modèle actif, contexte).
- Onglet **Vue d'ensemble** : Hebdomadaire — Fable (masqué si absent), courbe « 7 derniers jours · cumul de la limite hebdo ».
- Pied : « Dernière mise à jour » + âge relatif.

**Rythme** (fenêtre de 5 h ou 7 jours)

```
écoulé = 1 − (resetsAt − maintenant) / durée
écart  = arrondi(pourcentage − écoulé × 100)
écart > 0  → « En avance de {écart} % sur le rythme » (couleur usage-session)
écart ≤ 0  → « Marge de {−écart} % sur le rythme » (couleur text)
```

Tests : 68 % hebdo à 3 j du reset → en avance de 11 % ; 42 % de session à 2 h 14 du reset → marge de 13 %.

**Courbe** (SVG fait main, 288 × 180, sans bibliothèque de graphiques)
- Un point par jour : dernier échantillon du jour.
- Axe 0 / 50 / 100 %.
- Quand `resetsAt` change de période : l'ancienne limite en gris, chute verticale en pointillés (`3 4`) avec « Reset », nouvelle limite en `usage-session`.
- Aire sous chaque courbe à 15 % d'opacité.
- Jour sans donnée : pas de point inventé. L'historique commence à l'installation.

## 9. Premier lancement (panneau 320, nœud `15:770`)

Pas de fenêtre séparée : tant qu'aucune limite n'est connue, **le flyout affiche ce panneau à la place de ses onglets**, au même endroit et avec le même comportement (§8). Au premier démarrage, le flyout s'ouvre seul, épinglé, dès que le widget est dans la barre (décision du 28/11/2026).

| Étape | « Fait » quand |
|---|---|
| 1. Widget installé | Toujours |
| 2. Installer le plugin | Un fichier de session existe (`hasSessions`) |
| 3. Envoyer un message | Un relevé contient des limites → le flyout bascule sur les limites |

- « Copier la commande » copie : `claude plugin install limitc --marketplace KerdanetYvan/limitc` (à garder dans une constante), puis affiche « Commande copiée ».
- « Aide » ouvre le README.

## 10. Phases

| # | Objectif | Terminé quand |
|---|---|---|
| 0 | Dépôt prêt : fichiers du §12, CI verte. Puis installer les prérequis Windows (Rust, outils de build, Node, WebView2) et afficher un rectangle Tauri dans la barre | Visible et cliquable sur ma machine, survit au redémarrage d'Explorer |
| 1 | Mod sonde qui enregistre les données brutes | Relevés obtenus depuis le terminal, VS Code et l'app desktop ; points « À VÉRIFIER » du §3 tranchés |
| 2 | Widget React avec données fictives | Tous les états conformes à Figma, thèmes sombre et clair |
| 3 | Backend Rust branché | Un message dans Claude Code met le widget à jour |
| 4 | Flyout | Comportement et deux onglets conformes |
| 5 | Historique et premier lancement | Courbe juste de part et d'autre d'un reset (données de test) |
| 6 | Chaîne de release (§13) | Un tag produit un brouillon complet ; 0.0.1 publiée et installée sur une machine propre |
| 7 | Mise à jour (§14) | L'app 0.0.1 passe à 0.0.2 d'un clic ; ensuite seulement, v1.0.0 |

**Tests** : `claude plugin validate` et `claude plugin test` pour le mod ; `cargo test` pour l'agrégation, l'expiration et le rythme ; Vitest pour les états du widget et la courbe. Prévoir un mode démo qui lit des relevés fictifs.

## 11. Mentions (README et page d'aide)

- « LimitC affiche tes limites d'utilisation de Claude Code dans la barre des tâches Windows. »
- « LimitC est un projet indépendant, ni affilié à Anthropic, ni approuvé ou sponsorisé par elle. Claude et Claude Code sont des marques d'Anthropic. »
- « LimitC ne lit ni ne stocke tes identifiants. Les données d'usage restent sur ton ordinateur. » (à retirer si le code cesse de le respecter)
- « La seule connexion réseau de LimitC sert à chercher et télécharger ses mises à jour sur GitHub. Elle peut être désactivée. »

Ne pas mettre « Claude » dans le nom du produit, du paquet ou du dépôt. Indiquer dans le README la version de Claude Code testée.

## 12. Dépôt GitHub (`KerdanetYvan/limitc`, public)

```
limitc/
  .claude-plugin/marketplace.json   # name "limitc", plugin "limitc", source "./plugin"
  .github/
    workflows/ci.yml
    workflows/release.yml
    ISSUE_TEMPLATE/bug.yml, feature.yml, config.yml
    PULL_REQUEST_TEMPLATE.md
    dependabot.yml                  # npm, cargo, github-actions
    CODEOWNERS
  plugin/
    .claude-plugin/plugin.json      # name "limitc", version, description, author, homepage, repository
    hooks/hooks.json                # { "modules": ["./register.js"] }
    hooks/register.js
    tests/limitc.test.ts
    README.md
  app/
    src/                            # React
    src-tauri/                      # Rust
  docs/SPEC.md, RELEASING.md, ARCHITECTURE.md, images/
  scripts/                          # montée de version
  README.md            # anglais
  README.fr.md
  CHANGELOG.md
  LICENSE              # MIT
  CONTRIBUTING.md
  CODE_OF_CONDUCT.md   # Contributor Covenant
  SECURITY.md          # signalement privé des failles
  .editorconfig  .gitattributes  .gitignore  .nvmrc  rust-toolchain.toml
```

### README
Accroche, capture ou GIF des thèmes sombre et clair, prérequis, installation en deux étapes (installeur puis commande du plugin), avertissement SmartScreen tant que l'app n'est pas signée, mise à jour, confidentialité, limites connues, désinstallation, dépannage, développement, non-affiliation. Badges : CI, dernière release, licence. L'interface reste en français en v1 : l'écrire.

### Réglages GitHub (à faire par moi, Claude Code me guide)
- `main` protégée : PR obligatoire, CI verte, historique linéaire, ni push forcé ni suppression. Tags `v*` protégés.
- Fusion « squash » uniquement, titres de PR au format Conventional Commits.
- Secret scanning avec push protection, Dependabot, CodeQL, signalement privé de vulnérabilité.
- Environnement `release` avec approbation manuelle, seul à détenir les secrets de signature.
- Description, topics, image de partage.

### CI (`ci.yml`, sur chaque PR, runner Windows)
ESLint, Prettier, `tsc --noEmit`, Vitest, `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, `claude plugin validate --strict ./plugin`, `claude plugin validate .`, `claude plugin test`, cohérence des numéros de version, build Tauri sans signature.
~~**[À VÉRIFIER]**~~ Vérifié en phase 0 : la CLI `claude` s'installe avec `npm install -g @anthropic-ai/claude-code` sur le runner Windows, et `claude plugin validate` / `claude plugin test` tournent sans compte connecté. Les titres de PR sont vérifiés par `pr-title.yml`.

Actions tierces épinglées par SHA, permissions `contents: read` par défaut.

## 13. Releases

**Version** : SemVer, un seul numéro pour l'app et le plugin (`package.json`, `Cargo.toml`, `tauri.conf.json`, `plugin.json`, constante du mod). Un script les met tous à jour.

**Procédure** (à recopier dans `docs/RELEASING.md`)
1. PR « chore(release): vX.Y.Z » : versions et `CHANGELOG.md` (git-cliff, relu à la main).
2. Après fusion, pousser le tag `vX.Y.Z`.
3. `release.yml` vérifie que le tag correspond aux versions, construit l'installeur NSIS (installation par utilisateur, sans droits admin, DLL incluse) avec `tauri-apps/tauri-action@v1`, signe les artefacts de mise à jour, génère `latest.json`, les sommes SHA-256 et une attestation de provenance, puis crée une **release en brouillon**.
4. Tester l'installeur du brouillon (installation neuve et par-dessus la version précédente).
5. Publier à la main. C'est ce geste qui rend la mise à jour visible.

Une release défectueuse se corrige par une version supérieure : pas de retour en arrière automatique.

**Le plugin est diffusé depuis `main`**, donc avant la publication de la release. Le contrat de données n'évolue que par ajout : l'app ignore les champs inconnus et accepte les relevés des anciennes versions. Un changement cassant exige de publier d'abord une app capable de lire les deux formats.

**Clés**
- Clé de mise à jour (`tauri signer generate`) : clé publique dans `tauri.conf.json` ; clé privée et mot de passe dans les secrets de l'environnement `release`, plus une sauvegarde hors ligne. La perdre empêche de mettre à jour les installations existantes. Ne jamais la committer.
- Signature Windows (distincte) : absente au début, donc avertissement SmartScreen. Candidater ensuite à SignPath Foundation (gratuit pour les projets open source, éditeur affiché « SignPath Foundation »). Azure Artifact Signing n'est pas ouvert aux particuliers en France. Aucun certificat ne supprime l'avertissement dès le premier jour.
- Quand la signature Windows sera ajoutée, signer l'installeur **avant** de générer sa signature de mise à jour, sinon la vérification échoue.

## 14. Mise à jour

### App (`tauri-plugin-updater`)
- `bundle.createUpdaterArtifacts: true`, endpoint `https://github.com/KerdanetYvan/limitc/releases/latest/download/latest.json`, `installMode: "passive"`, permission `updater:default`.
- Vérification au démarrage puis toutes les 24 h (désactivable), et à la demande.
- Jamais d'installation sans clic. Hors ligne ou erreur : silencieux en automatique, message en manuel.
- Les brouillons et préversions ne sont pas servis par `releases/latest`.

| Situation | Interface |
|---|---|
| Nouvelle version | Pastille discrète sur le widget ; ligne « Version X disponible » + « Mettre à jour » dans le pied du flyout |
| Clic | Fenêtre : version actuelle → nouvelle, notes de version, « Installer et redémarrer », « Plus tard » |
| Téléchargement | Barre de progression |
| Échec | Message, « Réessayer », lien vers la release |
| « Plus tard » | La pastille disparaît jusqu'à la version suivante ; la ligne du flyout reste |

Sous Windows, l'app se ferme pendant l'installation : vérifier qu'elle se relance et se replace dans la barre.

### Plugin
- L'app ne lance jamais de commande Claude Code à la place de l'utilisateur.
- Elle compare `pluginVersion` à une constante `MIN_PLUGIN_VERSION`. Si le plugin est trop ancien, le flyout affiche « Plugin à mettre à jour » et un bouton qui copie `claude plugin update limitc@limitc`.
- La mise à jour automatique d'une marketplace tierce est désactivée par défaut : expliquer dans le README comment l'activer.

### Maquette
- Pastille : propriété `Mise à jour` du widget `6:323` (6 px, `usage-session`, coin haut droit).
- Bandeaux du flyout : `22:908` (`Type=Application`, `Type=Plugin`), activés par les propriétés `Mise à jour disponible` et `Plugin à mettre à jour` du flyout `11:742`. Le flyout fait au moins 465 px de haut et grandit avec un bandeau.
- Fenêtre : `22:982` (320 de large, hauteur selon le contenu), états `Disponible` `22:942`, `Téléchargement` `22:955`, `Échec` `22:964`, `À jour` `22:974`. **Affichée dans le flyout**, épinglé au-dessus du widget, à la place de ses onglets, comme le premier lancement (décision du 29/11/2026).
- Bouton secondaire : `22:878`.
- La barre de progression reprend la jauge session, mais reste orange à 100 % (pas `usage-critical`).
- « À jour » ne s'affiche qu'après une recherche manuelle. Recherche manuelle en échec : état `Échec` avec le titre « Vérification impossible ».
- Les notes de version viennent de `latest.json` (texte brut, zone défilante si longue).
- « Copier la commande » du bandeau plugin affiche « Commande copiée » après le clic.
