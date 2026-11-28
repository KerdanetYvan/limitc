# LimitC

[![CI](https://github.com/KerdanetYvan/limitc/actions/workflows/ci.yml/badge.svg)](https://github.com/KerdanetYvan/limitc/actions/workflows/ci.yml)
[![Dernière release](https://img.shields.io/github/v/release/KerdanetYvan/limitc)](https://github.com/KerdanetYvan/limitc/releases/latest)
[![Licence : MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**LimitC affiche tes limites d'utilisation de Claude Code dans la barre des tâches Windows.**

Un petit widget à côté de la zone de notification, comme le module météo, avec deux jauges : la limite de session (5 h) et la limite hebdomadaire. Survole-le pour le détail.

[English version](README.md)

> **En cours de développement.** LimitC n'est pas encore publié. Les sections ci-dessous décrivent le fonctionnement prévu en v1.

<!-- Capture ou GIF des thèmes sombre et clair : docs/images/ -->

## Prérequis

- Windows 11, barre des tâches horizontale (écran principal uniquement en v1)
- Claude Code avec un abonnement, utilisé depuis le terminal, l'extension VS Code ou l'onglet Code de l'application desktop
- Testé avec Claude Code 2.1.332 (terminal, VS Code) et 2.1.330 (embarqué dans l’app desktop)

## Installation

1. Télécharge et lance l'installeur de la [dernière release](https://github.com/KerdanetYvan/limitc/releases/latest). Aucun droit administrateur n'est nécessaire.
2. Installe le plugin Claude Code qui alimente le widget, depuis un terminal :

   ```
   claude plugin install limitc --marketplace KerdanetYvan/limitc
   ```

   Dans une session Claude Code, la même commande s'écrit `/plugin install limitc --marketplace KerdanetYvan/limitc`.

Envoie ensuite un message dans Claude Code : les jauges se remplissent.

### « Windows a protégé votre ordinateur »

L'installeur n'est pas encore signé : Microsoft Defender SmartScreen affiche un avertissement au premier lancement. Clique sur **Informations complémentaires**, puis **Exécuter quand même**. La signature est prévue après les premières releases.

## Mises à jour

- **App** : LimitC cherche une nouvelle version sur GitHub au démarrage puis une fois par jour. Une pastille sur le widget te prévient ; rien ne s'installe sans ton clic. La vérification automatique se désactive depuis le menu du clic droit.
- **Plugin** : lance `claude plugin update limitc@limitc`. La mise à jour automatique des marketplaces tierces est désactivée par défaut dans Claude Code ; pour l'activer, lance `/plugin`, ouvre l'onglet **Marketplaces**, sélectionne `limitc` et active la mise à jour automatique.

## Confidentialité

- LimitC ne lit ni ne stocke tes identifiants. Les données d'usage restent sur ton ordinateur.
- Le plugin écrit tes pourcentages d'usage, le modèle actif et le remplissage du contexte dans `%LOCALAPPDATA%\LimitC`. Il n'écrit jamais le contenu des conversations.
- La seule connexion réseau de LimitC sert à chercher et télécharger ses mises à jour sur GitHub. Elle peut être désactivée.

## Limites connues

- L'usage fait dans l'onglet Chat, dans Cowork ou sur claude.ai compte bien dans tes limites, mais n'apparaît qu'à la prochaine réponse de Claude Code sur ton PC (terminal, VS Code ou onglet Code de l'app desktop). Ces conversations tournent sur les serveurs d'Anthropic : le plugin ne peut pas les voir.
- Un utilisateur par clé API n'a pas de limites 5 h / hebdo : il n'y a rien à afficher.
- Un utilisateur sans Claude Code reste sur l'écran d'attente.
- Non pris en charge en v1 : macOS, Linux, Windows 10, Claude Code lancé dans WSL, barre des tâches verticale.

## Désinstallation

1. Paramètres Windows → Applications → Applications installées → LimitC → Désinstaller.
2. `claude plugin uninstall limitc@limitc`
3. Facultatif : supprimer `%LOCALAPPDATA%\LimitC`.

## Dépannage

- **Le widget n'apparaît pas** : redémarre l'Explorateur (Gestionnaire des tâches → Explorateur Windows → Redémarrer). LimitC se replace dans la barre.
- **Le widget reste sur « En attente de Claude Code »** : vérifie que le plugin est installé (`claude plugin list`), puis envoie un message dans Claude Code.
- **« Plugin à mettre à jour »** : lance `claude plugin update limitc@limitc`.

## Développement

Voir [CONTRIBUTING.md](CONTRIBUTING.md) et [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Non-affiliation

LimitC est un projet indépendant, ni affilié à Anthropic, ni approuvé ou sponsorisé par elle. Claude et Claude Code sont des marques d'Anthropic.

## Licence

[MIT](LICENSE)
