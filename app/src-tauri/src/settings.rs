//! Réglages persistants de l'app : `<LOCALAPPDATA>\LimitC\settings.json`.
//!
//! Il n'y a pas d'écran de réglages en v1 (SPEC §1) : ces valeurs se changent depuis le menu du
//! clic droit. Un fichier absent ou illisible donne les valeurs par défaut.

use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Le lancement au démarrage de Windows a déjà été activé une fois (SPEC §4 : activé par
    /// défaut). Ensuite, le choix de l'utilisateur est respecté.
    pub autostart_initialized: bool,
    /// Vérification des mises à jour au démarrage puis toutes les 24 h (SPEC §14, désactivable).
    pub auto_check_updates: bool,
    /// Version écartée par « Plus tard » : sa pastille reste masquée (SPEC §14).
    pub dismissed_version: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            autostart_initialized: false,
            auto_check_updates: true,
            dismissed_version: None,
        }
    }
}

pub fn load(path: &Path) -> Settings {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

/// Écriture atomique : fichier temporaire puis renommage.
pub fn save(path: &Path, settings: &Settings) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, serde_json::to_vec_pretty(settings)?)?;
    fs::rename(&temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valeurs_par_defaut_sans_fichier() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(load(&dir.path().join("settings.json")), Settings::default());
    }

    #[test]
    fn sauvegarde_et_relit() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        let settings = Settings {
            autostart_initialized: true,
            auto_check_updates: false,
            dismissed_version: Some("0.0.2".into()),
        };
        save(&path, &settings).unwrap();
        assert_eq!(load(&path), settings);
    }

    #[test]
    fn verifie_les_mises_a_jour_par_defaut() {
        assert!(Settings::default().auto_check_updates);
        // Un fichier d'une version précédente, sans ce champ, garde la valeur par défaut.
        let old: Settings = serde_json::from_str(r#"{ "autostartInitialized": true }"#).unwrap();
        assert!(old.auto_check_updates);
        assert!(old.autostart_initialized);
    }

    #[test]
    fn tolere_les_champs_inconnus_et_absents() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        fs::write(&path, r#"{ "futur": 1 }"#).unwrap();
        assert_eq!(load(&path), Settings::default());
    }
}
