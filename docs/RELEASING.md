# Publier une version

Procédure de la SPEC §13. Un seul numéro de version (SemVer) pour l'app et le plugin.

## 1. PR de release

Sur une branche `chore/release-vX.Y.Z`, depuis `main` à jour :

```powershell
node scripts/bump-version.mjs X.Y.Z                    # package.json, Cargo.toml, Cargo.lock, tauri.conf.json, plugin.json, constante du mod
npx git-cliff@2.14.2 --tag vX.Y.Z -o CHANGELOG.md      # à partir des titres de PR
node scripts/check-versions.mjs vX.Y.Z                 # tout doit valoir X.Y.Z
node scripts/release-notes.mjs vX.Y.Z                  # les notes qui seront publiées
```

**Relire `CHANGELOG.md` à la main** : la section de la version devient la description de la release et les notes de mise à jour affichées dans l'app (`latest.json`). Puis ouvrir la PR « chore(release): vX.Y.Z » et la fusionner une fois la CI verte.

## 2. Tag

```powershell
git switch main
git pull --ff-only
git tag vX.Y.Z
git push origin vX.Y.Z
```

Le tag lance `release.yml`, qui attend ton **approbation** (environnement `release`) : GitHub → Actions → le run « Release » → **Review deployments** → **Approve and deploy**.

Le workflow vérifie que le tag correspond aux versions, construit l'installeur NSIS (installation par utilisateur, sans droits admin, `deskband11lib.dll` incluse), signe les artefacts de mise à jour, génère `latest.json`, ajoute `SHA256SUMS.txt` et une attestation de provenance, puis crée une **release en brouillon**.

## 3. Tester le brouillon

Sur GitHub → Releases → le brouillon :

- les fichiers attendus sont là : `LimitC_X.Y.Z_x64-setup.exe`, sa signature `.sig`, `latest.json`, `SHA256SUMS.txt` ;
- installation neuve sur une machine propre (ou un compte Windows de test), puis installation par-dessus la version précédente ;
- l'attestation se vérifie : `gh attestation verify LimitC_X.Y.Z_x64-setup.exe --repo KerdanetYvan/limitc`.

## 4. Publier

Sur le brouillon : **Edit** → **Publish release**. C'est ce geste qui rend la mise à jour visible aux utilisateurs (`releases/latest` ne sert jamais un brouillon).

Une release défectueuse se corrige par une version supérieure : pas de retour en arrière automatique.

## Le plugin

Le plugin est diffusé depuis `main`, donc **avant** la publication de la release. Le contrat de données n'évolue que par ajout : l'app ignore les champs inconnus et accepte les relevés des anciennes versions. Un changement cassant exige de publier d'abord une app capable de lire les deux formats.

## Clés

- **Clé de mise à jour** (`pnpm tauri signer generate`) : la clé publique est dans `app/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`) ; la clé privée et son mot de passe sont les secrets `TAURI_SIGNING_PRIVATE_KEY` et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` de l'environnement GitHub `release`, avec une sauvegarde hors ligne. La perdre empêche de mettre à jour les installations existantes. Ne jamais la committer.
- Les artefacts de mise à jour ne sont créés qu'en release (`tauri.updater.conf.json`) : la CI des PR n'a pas accès à la clé.
- **Signature Windows** (distincte) : absente au début, d'où l'avertissement SmartScreen. Candidater ensuite à SignPath Foundation. Quand elle sera ajoutée, signer l'installeur **avant** de générer sa signature de mise à jour, sinon la vérification échoue.
