//! Historique de la limite hebdo, pour la courbe « 7 derniers jours » (SPEC §4.6).

use std::fs;
use std::io;
use std::path::Path;

use super::aggregate::HistorySample;

/// Durée de conservation : 14 jours.
pub const RETENTION_MS: i64 = 14 * 24 * 3_600_000;

/// Ajoute l'échantillon s'il diffère du dernier (pourcentage ou date de réinitialisation), puis
/// retire ceux de plus de 14 jours. Renvoie `true` si l'historique a changé.
pub fn record(history: &mut Vec<HistorySample>, sample: Option<HistorySample>, now: i64) -> bool {
    let mut changed = false;
    if let Some(sample) = sample {
        let is_new = history.last().is_none_or(|last| {
            last.weekly_percent != sample.weekly_percent || last.resets_at != sample.resets_at
        });
        // Un relevé plus ancien que le dernier échantillon n'apporte rien à la courbe.
        let is_later = history.last().is_none_or(|last| sample.t >= last.t);
        if is_new && is_later {
            history.push(sample);
            changed = true;
        }
    }
    let before = history.len();
    history.retain(|s| s.t >= now - RETENTION_MS);
    changed || history.len() != before
}

/// Lit `history.json` ; un fichier absent ou illisible donne un historique vide.
pub fn load(path: &Path) -> Vec<HistorySample> {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

/// Écriture atomique : fichier temporaire puis renommage, pour ne jamais laisser un JSON à moitié
/// écrit si l'app s'arrête en plein milieu.
pub fn save(path: &Path, history: &[HistorySample]) -> io::Result<()> {
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, serde_json::to_vec(history)?)?;
    fs::rename(&temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 24 * 3_600_000;
    const NOW: i64 = 1_795_867_200_000;

    fn sample(t: i64, percent: f64, resets_at: i64) -> HistorySample {
        HistorySample {
            t,
            weekly_percent: percent,
            resets_at,
        }
    }

    #[test]
    fn ajoute_un_echantillon_a_chaque_changement_seulement() {
        let reset = NOW + 3 * DAY;
        let mut history = Vec::new();
        assert!(record(
            &mut history,
            Some(sample(NOW - 2000, 40.0, reset)),
            NOW
        ));
        assert!(!record(
            &mut history,
            Some(sample(NOW - 1000, 40.0, reset)),
            NOW
        ));
        assert!(record(&mut history, Some(sample(NOW, 41.0, reset)), NOW));
        assert_eq!(history.len(), 2);
    }

    #[test]
    fn un_nouveau_reset_cree_un_echantillon() {
        let mut history = vec![sample(NOW - DAY, 90.0, NOW - 1)];
        assert!(record(
            &mut history,
            Some(sample(NOW, 90.0, NOW + 7 * DAY)),
            NOW
        ));
        assert_eq!(history.len(), 2);
    }

    #[test]
    fn ignore_un_releve_plus_ancien_que_le_dernier_echantillon() {
        let mut history = vec![sample(NOW, 50.0, NOW + DAY)];
        assert!(!record(
            &mut history,
            Some(sample(NOW - 1000, 45.0, NOW + DAY)),
            NOW
        ));
    }

    #[test]
    fn garde_quatorze_jours() {
        let mut history = vec![
            sample(NOW - 15 * DAY, 10.0, NOW - 14 * DAY),
            sample(NOW - 13 * DAY, 20.0, NOW - 7 * DAY),
        ];
        assert!(record(&mut history, None, NOW));
        assert_eq!(history, vec![sample(NOW - 13 * DAY, 20.0, NOW - 7 * DAY)]);
    }

    #[test]
    fn sauvegarde_et_relit() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history.json");
        assert!(load(&path).is_empty());
        let history = vec![sample(NOW, 42.0, NOW + DAY)];
        save(&path, &history).unwrap();
        save(&path, &history).unwrap();
        assert_eq!(load(&path), history);
        assert!(!dir.path().join("history.json.tmp").exists());
    }
}
