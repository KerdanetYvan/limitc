# Publier une version

> La chaîne de release (`release.yml`) est construite en phase 6. Ce document décrit la procédure cible (SPEC §13).

## Numéro de version

SemVer, un seul numéro pour l'app et le plugin. Il apparaît dans :

- `app/package.json`
- `app/src-tauri/Cargo.toml` (et `Cargo.lock`)
- `app/src-tauri/tauri.conf.json`
- `plugin/.claude-plugin/plugin.json`
- la constante `PLUGIN_VERSION` de `plugin/hooks/register.js`

```sh
node scripts/bump-version.mjs 1.2.3   # met tout à jour
node scripts/check-versions.mjs       # vérifie (lancé aussi en CI)
```

## Procédure

1. Ouvrir une PR « chore(release): vX.Y.Z » : versions et `CHANGELOG.md` (généré avec git-cliff, relu à la main).
2. Après fusion, pousser le tag `vX.Y.Z` sur `main`.
3. `release.yml` vérifie que le tag correspond aux versions, construit l'installeur NSIS (installation par utilisateur, sans droits admin, DLL incluse) avec `tauri-apps/tauri-action@v1`, signe les artefacts de mise à jour, génère `latest.json`, les sommes SHA-256 et une attestation de provenance, puis crée une **release en brouillon**.
4. Tester l'installeur du brouillon : installation neuve, et installation par-dessus la version précédente.
5. Publier la release à la main. C'est ce geste qui rend la mise à jour visible aux utilisateurs.

Une release défectueuse se corrige par une version supérieure : pas de retour en arrière automatique.

## Le plugin

Le plugin est diffusé depuis `main`, donc **avant** la publication de la release. Le contrat de données n'évolue que par ajout : l'app ignore les champs inconnus et accepte les relevés des anciennes versions. Un changement cassant exige de publier d'abord une app capable de lire les deux formats.

## Clés

- **Clé de mise à jour** (`tauri signer generate`) : clé publique dans `tauri.conf.json` ; clé privée et mot de passe dans les secrets de l'environnement GitHub `release`, plus une sauvegarde hors ligne. La perdre empêche de mettre à jour les installations existantes. Ne jamais la committer.
- **Signature Windows** (distincte) : absente au début, d'où l'avertissement SmartScreen. Candidater ensuite à SignPath Foundation. Quand elle sera ajoutée, signer l'installeur **avant** de générer sa signature de mise à jour, sinon la vérification échoue.
