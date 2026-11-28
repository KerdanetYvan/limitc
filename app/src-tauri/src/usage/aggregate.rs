//! Agrégation des relevés de toutes les sessions en un seul état (SPEC §4).

use serde::{Deserialize, Serialize};

use super::reading::{Reading, Status};

/// Version minimale du mod acceptée sans avertissement (SPEC §14).
pub const MIN_PLUGIN_VERSION: &str = "0.0.0";

/// Une limite telle que l'UI la reçoit (`Limit` côté TypeScript).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Limit {
    pub percent: f64,
    /// Millisecondes depuis l'époque Unix.
    pub resets_at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Current {
    pub model: String,
    pub context_percent: f64,
}

/// Un échantillon de l'historique hebdo (`history.json`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistorySample {
    pub t: i64,
    pub weekly_percent: f64,
    pub resets_at: i64,
}

/// L'état envoyé à l'UI (`UsageState` côté TypeScript).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageState {
    pub updated_at: Option<i64>,
    /// Le mod a écrit au moins un relevé, même sans limite (étape 2 du premier lancement).
    pub has_sessions: bool,
    pub plugin_outdated: bool,
    pub session: Option<Limit>,
    pub weekly: Option<Limit>,
    pub weekly_fable: Option<Limit>,
    pub current: Option<Current>,
    pub history: Vec<HistorySample>,
}

/// Résultat de l'agrégation, avant l'ajout de l'historique.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Aggregate {
    pub state: UsageState,
    /// Limite hebdo réelle (avant remise à 0 d'une fenêtre expirée) et l'heure de sa mesure,
    /// pour alimenter l'historique.
    pub weekly_sample: Option<HistorySample>,
    /// `kind` inconnus rencontrés, à journaliser.
    pub unknown_kinds: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Slot {
    Session,
    Weekly,
    WeeklyFable,
}

/// `five_hour` → session, `seven_day` → hebdo, un `kind` contenant `fable` → hebdo Fable.
fn slot(kind: &str) -> Option<Slot> {
    match kind {
        "five_hour" => Some(Slot::Session),
        "seven_day" => Some(Slot::Weekly),
        _ if kind.to_ascii_lowercase().contains("fable") => Some(Slot::WeeklyFable),
        _ => None,
    }
}

/// La meilleure valeur connue d'une limite et la mesure dont elle vient.
#[derive(Debug, Clone, Copy)]
struct Best {
    limit: Limit,
    measured_at: i64,
}

impl Best {
    /// SPEC §4.2 : le `resetsAt` le plus lointain, puis à égalité le pourcentage le plus élevé.
    /// Une session inactive ne fait donc jamais reculer une jauge.
    fn is_better_than(&self, other: &Best) -> bool {
        (self.limit.resets_at, self.limit.percent) > (other.limit.resets_at, other.limit.percent)
    }
}

pub fn aggregate(readings: &[Reading], now: i64) -> Aggregate {
    let mut best: [Option<Best>; 3] = [None; 3];
    let mut unknown_kinds = Vec::new();
    let mut updated_at: Option<i64> = None;

    for reading in readings {
        let mut has_limit = false;
        for rate_limit in &reading.rate_limits {
            let Some(slot) = slot(&rate_limit.kind) else {
                if !unknown_kinds.contains(&rate_limit.kind) {
                    unknown_kinds.push(rate_limit.kind.clone());
                }
                continue;
            };
            // Sans date de réinitialisation, ni comparaison ni compte à rebours possibles.
            let Some(resets_at) = rate_limit.resets_at_ms() else {
                continue;
            };
            has_limit = true;
            let candidate = Best {
                limit: Limit {
                    percent: rate_limit.percent_used,
                    resets_at,
                },
                measured_at: reading.measured_at,
            };
            let entry = &mut best[slot as usize];
            if entry.is_none_or(|current| candidate.is_better_than(&current)) {
                *entry = Some(candidate);
            }
        }
        if has_limit {
            updated_at = updated_at.max(Some(reading.measured_at));
        }
    }

    // SPEC §4.4 : fenêtre expirée sans rien de plus récent → 0 %.
    let shown = |slot: Slot| {
        best[slot as usize].map(|best| Limit {
            percent: if best.limit.resets_at <= now {
                0.0
            } else {
                best.limit.percent
            },
            resets_at: best.limit.resets_at,
        })
    };

    let weekly_sample = best[Slot::Weekly as usize].map(|best| HistorySample {
        t: best.measured_at,
        weekly_percent: best.limit.percent,
        resets_at: best.limit.resets_at,
    });

    Aggregate {
        state: UsageState {
            updated_at,
            has_sessions: !readings.is_empty(),
            plugin_outdated: plugin_outdated(readings),
            session: shown(Slot::Session),
            weekly: shown(Slot::Weekly),
            weekly_fable: shown(Slot::WeeklyFable),
            current: current_session(readings),
            history: Vec::new(),
        },
        weekly_sample,
        unknown_kinds,
    }
}

/// SPEC §4.3 : la session `active` la plus récente parmi celles qui ont au moins une limite
/// (les sessions éclair de VS Code et de l'app desktop n'en ont aucune).
fn current_session(readings: &[Reading]) -> Option<Current> {
    readings
        .iter()
        .filter(|r| r.status == Status::Active && !r.rate_limits.is_empty())
        .max_by_key(|r| r.measured_at)
        .map(|r| Current {
            model: r.model.clone(),
            context_percent: r.context.fill_percent(),
        })
}

/// Le relevé le plus récent vient-il d'un mod plus ancien que `MIN_PLUGIN_VERSION` ?
fn plugin_outdated(readings: &[Reading]) -> bool {
    readings
        .iter()
        .max_by_key(|r| r.measured_at)
        .is_some_and(|r| version_lt(&r.plugin_version, MIN_PLUGIN_VERSION))
}

/// Compare deux versions `X.Y.Z` ; une version illisible compte comme trop ancienne.
fn version_lt(version: &str, minimum: &str) -> bool {
    let parse = |v: &str| -> Option<(u64, u64, u64)> {
        let mut parts = v.split('.').map(|p| p.parse::<u64>().ok());
        Some((parts.next()??, parts.next()??, parts.next()??))
    };
    match (parse(version), parse(minimum)) {
        (Some(v), Some(m)) => v < m,
        (None, _) => true,
        (_, None) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::usage::reading::{Context, RateLimit};

    const HOUR: i64 = 3_600_000;
    /// 28/11/2026 12:00 UTC.
    const NOW: i64 = 1_795_867_200_000;

    fn iso(ms: i64) -> String {
        time::OffsetDateTime::from_unix_timestamp_nanos(ms as i128 * 1_000_000)
            .unwrap()
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap()
    }

    fn limit(kind: &str, percent: f64, resets_at: i64) -> RateLimit {
        RateLimit {
            kind: kind.into(),
            percent_used: percent,
            resets_at: Some(iso(resets_at)),
        }
    }

    fn reading(id: &str, measured_at: i64, status: Status, limits: Vec<RateLimit>) -> Reading {
        Reading {
            plugin_version: "0.0.0".into(),
            session_id: id.into(),
            status,
            measured_at,
            model: format!("model-{id}"),
            context: Context {
                percent: Some(10.0),
                tokens: None,
                window: 1_000_000.0,
            },
            rate_limits: limits,
        }
    }

    #[test]
    fn retient_le_reset_le_plus_lointain() {
        let old_window = reading(
            "a",
            NOW - 6 * HOUR,
            Status::Ended,
            vec![limit("five_hour", 90.0, NOW - HOUR)],
        );
        let new_window = reading(
            "b",
            NOW - HOUR,
            Status::Active,
            vec![limit("five_hour", 12.0, NOW + 4 * HOUR)],
        );
        let state = aggregate(&[old_window, new_window], NOW).state;
        assert_eq!(
            state.session,
            Some(Limit {
                percent: 12.0,
                resets_at: NOW + 4 * HOUR
            })
        );
    }

    #[test]
    fn une_session_inactive_ne_fait_pas_reculer_la_jauge() {
        let reset = NOW + 2 * HOUR;
        let behind = reading(
            "a",
            NOW,
            Status::Active,
            vec![limit("five_hour", 40.0, reset)],
        );
        let ahead = reading(
            "b",
            NOW - 10 * 60_000,
            Status::Ended,
            vec![limit("five_hour", 55.0, reset)],
        );
        let state = aggregate(&[behind, ahead], NOW).state;
        assert_eq!(state.session.unwrap().percent, 55.0);
    }

    #[test]
    fn une_fenetre_expiree_retombe_a_zero_et_garde_l_age() {
        let measured = NOW - 6 * HOUR;
        let expired = reading(
            "a",
            measured,
            Status::Ended,
            vec![limit("five_hour", 80.0, NOW - HOUR)],
        );
        let state = aggregate(&[expired], NOW).state;
        assert_eq!(
            state.session,
            Some(Limit {
                percent: 0.0,
                resets_at: NOW - HOUR
            })
        );
        assert_eq!(state.updated_at, Some(measured));
    }

    #[test]
    fn associe_les_kinds_aux_limites() {
        let r = reading(
            "a",
            NOW,
            Status::Active,
            vec![
                limit("five_hour", 1.0, NOW + HOUR),
                limit("seven_day", 2.0, NOW + 48 * HOUR),
                limit("seven_day_fable", 3.0, NOW + 48 * HOUR),
                limit("spend_limit", 4.0, NOW + HOUR),
            ],
        );
        let aggregate = aggregate(&[r], NOW);
        assert_eq!(aggregate.state.session.unwrap().percent, 1.0);
        assert_eq!(aggregate.state.weekly.unwrap().percent, 2.0);
        assert_eq!(aggregate.state.weekly_fable.unwrap().percent, 3.0);
        assert_eq!(aggregate.unknown_kinds, vec!["spend_limit".to_string()]);
    }

    #[test]
    fn la_session_en_cours_ignore_les_sessions_eclair_et_terminees() {
        let real = reading(
            "real",
            NOW - HOUR,
            Status::Active,
            vec![limit("five_hour", 5.0, NOW + HOUR)],
        );
        let flash = reading("flash", NOW, Status::Active, vec![]);
        let ended = reading(
            "ended",
            NOW - 60_000,
            Status::Ended,
            vec![limit("five_hour", 5.0, NOW + HOUR)],
        );
        let state = aggregate(&[real, flash, ended], NOW).state;
        assert_eq!(
            state.current,
            Some(Current {
                model: "model-real".into(),
                context_percent: 10.0
            })
        );
    }

    #[test]
    fn signale_un_releve_meme_sans_limite() {
        let state = aggregate(&[reading("flash", NOW, Status::Active, vec![])], NOW).state;
        assert!(state.has_sessions);
        assert!(!aggregate(&[], NOW).state.has_sessions);
    }

    #[test]
    fn sans_releve_tout_est_vide() {
        let state = aggregate(&[], NOW).state;
        assert_eq!(state, UsageState::default());
    }

    #[test]
    fn un_releve_sans_limite_ne_compte_pas_comme_mise_a_jour() {
        let state = aggregate(&[reading("flash", NOW, Status::Active, vec![])], NOW).state;
        assert_eq!(state.updated_at, None);
        assert_eq!(state.session, None);
    }

    #[test]
    fn compare_les_versions_du_mod() {
        assert!(version_lt("0.9.9", "1.0.0"));
        assert!(version_lt("1.2.3", "1.10.0"));
        assert!(!version_lt("1.0.0", "1.0.0"));
        assert!(!version_lt("2.0.0", "1.9.9"));
        assert!(version_lt("", "0.0.0"));
    }

    #[test]
    fn l_echantillon_hebdo_garde_la_valeur_reelle() {
        let r = reading(
            "a",
            NOW - 2 * HOUR,
            Status::Ended,
            vec![limit("seven_day", 70.0, NOW - HOUR)],
        );
        let aggregate = aggregate(&[r], NOW);
        assert_eq!(aggregate.state.weekly.unwrap().percent, 0.0);
        assert_eq!(
            aggregate.weekly_sample,
            Some(HistorySample {
                t: NOW - 2 * HOUR,
                weekly_percent: 70.0,
                resets_at: NOW - HOUR
            })
        );
    }
}
