//! Réglages persistants de l'app : `<LOCALAPPDATA>\LimitC\settings.json`.
//!
//! Il n'y a pas d'écran de réglages en v1 (SPEC §1) : ces valeurs se changent depuis le menu du
//! clic droit. Un fichier absent ou illisible donne les valeurs par défaut.

use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Le lancement au démarrage de Windows a déjà été activé une fois (SPEC §4 : activé par
    /// défaut). Ensuite, le choix de l'utilisateur est respecté.
    pub autostart_initialized: bool,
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
        };
        save(&path, &settings).unwrap();
        assert_eq!(load(&path), settings);
    }

    #[test]
    fn tolere_les_champs_inconnus_et_absents() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        fs::write(&path, r#"{ "futur": 1 }"#).unwrap();
        assert_eq!(load(&path), Settings::default());
    }
}
