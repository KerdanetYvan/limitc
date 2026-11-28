//! Lecture du dossier `sessions` (SPEC §4.1 et §4.7).

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, SystemTime};

use super::reading::{self, Reading};

/// Délai avant de relire un JSON invalide : `$.fs.write` n'est pas atomique (SPEC §4.1).
const RETRY_DELAY: Duration = Duration::from_millis(200);

/// Les relevés plus vieux que ça sont supprimés (SPEC §4.7).
pub const MAX_AGE: Duration = Duration::from_secs(8 * 24 * 3600);

/// Identité d'une version de fichier : un fichier inchangé n'est pas relu.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Stamp {
    modified: SystemTime,
    len: u64,
}

pub struct Scanner {
    dir: PathBuf,
    cache: HashMap<PathBuf, (Stamp, Reading)>,
}

impl Scanner {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            cache: HashMap::new(),
        }
    }

    /// Supprime les vieux relevés puis renvoie la dernière valeur valide de chaque fichier.
    pub fn scan(&mut self, now: SystemTime) -> Vec<Reading> {
        let Ok(entries) = fs::read_dir(&self.dir) else {
            return Vec::new();
        };
        let mut seen = Vec::new();

        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().is_none_or(|ext| ext != "json") {
                continue;
            }
            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            let Ok(modified) = metadata.modified() else {
                continue;
            };
            if now.duration_since(modified).is_ok_and(|age| age > MAX_AGE) {
                if let Err(error) = fs::remove_file(&path) {
                    log::warn!("suppression impossible de {} : {error}", path.display());
                }
                continue;
            }

            seen.push(path.clone());
            let stamp = Stamp {
                modified,
                len: metadata.len(),
            };
            if self
                .cache
                .get(&path)
                .is_some_and(|(cached, _)| *cached == stamp)
            {
                continue;
            }
            match read_with_retry(&path) {
                Some(reading) => {
                    self.cache.insert(path, (stamp, reading));
                }
                // On garde la dernière valeur valide ; sans mettre à jour le tampon, le fichier
                // sera relu au prochain passage.
                None => log::warn!(
                    "relevé illisible, dernière valeur gardée : {}",
                    path.display()
                ),
            }
        }

        self.cache.retain(|path, _| seen.contains(path));
        self.cache.values().map(|(_, r)| r.clone()).collect()
    }
}

fn read_with_retry(path: &Path) -> Option<Reading> {
    let attempt = || {
        fs::read_to_string(path)
            .ok()
            .and_then(|text| reading::parse(&text).ok())
    };
    attempt().or_else(|| {
        thread::sleep(RETRY_DELAY);
        attempt()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID: &str = r#"{ "sessionId": "a", "measuredAt": 1, "rateLimits": [] }"#;

    #[test]
    fn lit_les_releves_json_seulement() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.json"), VALID).unwrap();
        fs::write(dir.path().join("notes.txt"), "pas un relevé").unwrap();
        let readings = Scanner::new(dir.path().into()).scan(SystemTime::now());
        assert_eq!(readings.len(), 1);
        assert_eq!(readings[0].session_id, "a");
    }

    #[test]
    fn garde_la_derniere_valeur_valide_d_un_fichier_tronque() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.json");
        fs::write(&path, VALID).unwrap();
        let mut scanner = Scanner::new(dir.path().into());
        assert_eq!(scanner.scan(SystemTime::now()).len(), 1);

        fs::write(&path, r#"{ "sessionId": "a", "measuredAt": 2, "rateLim"#).unwrap();
        let readings = scanner.scan(SystemTime::now());
        assert_eq!(readings.len(), 1);
        assert_eq!(readings[0].measured_at, 1);
    }

    #[test]
    fn oublie_un_fichier_supprime() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.json");
        fs::write(&path, VALID).unwrap();
        let mut scanner = Scanner::new(dir.path().into());
        assert_eq!(scanner.scan(SystemTime::now()).len(), 1);
        fs::remove_file(&path).unwrap();
        assert!(scanner.scan(SystemTime::now()).is_empty());
    }

    #[test]
    fn supprime_les_releves_de_plus_de_huit_jours() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.json");
        fs::write(&path, VALID).unwrap();
        let later = SystemTime::now() + MAX_AGE + Duration::from_secs(60);
        assert!(Scanner::new(dir.path().into()).scan(later).is_empty());
        assert!(!path.exists());
    }

    #[test]
    fn un_dossier_absent_ne_donne_rien() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("absent");
        assert!(Scanner::new(missing).scan(SystemTime::now()).is_empty());
    }
}
