//! Relevés écrits par le mod Claude Code (SPEC §3, « Contrat de données »).
//!
//! Le contrat n'évolue que par ajout : les champs inconnus sont ignorés et les champs absents
//! des anciennes versions ont une valeur par défaut.

use serde::Deserialize;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

/// Un fichier `sessions/<sessionId>.json`.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reading {
    #[serde(default)]
    pub plugin_version: String,
    #[serde(default)]
    pub session_id: String,
    #[serde(default)]
    pub status: Status,
    /// Millisecondes depuis l'époque Unix.
    #[serde(default)]
    pub measured_at: i64,
    #[serde(default)]
    pub model: String,
    #[serde(default)]
    pub context: Context,
    #[serde(default)]
    pub rate_limits: Vec<RateLimit>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    #[default]
    Active,
    Ended,
    /// Valeur future inconnue : traitée comme une session terminée.
    #[serde(other)]
    Unknown,
}

#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
pub struct Context {
    pub percent: Option<f64>,
    pub tokens: Option<f64>,
    #[serde(default)]
    pub window: f64,
}

impl Context {
    /// Remplissage du contexte en %, calculé à partir des tokens si `percent` manque.
    pub fn fill_percent(&self) -> f64 {
        match (self.percent, self.tokens) {
            (Some(percent), _) => percent,
            (None, Some(tokens)) if self.window > 0.0 => tokens / self.window * 100.0,
            _ => 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RateLimit {
    pub kind: String,
    pub percent_used: f64,
    pub resets_at: Option<String>,
}

impl RateLimit {
    /// `resetsAt` en millisecondes, si la date est présente et lisible (ISO 8601).
    pub fn resets_at_ms(&self) -> Option<i64> {
        let date = OffsetDateTime::parse(self.resets_at.as_deref()?, &Rfc3339).ok()?;
        i64::try_from(date.unix_timestamp_nanos() / 1_000_000).ok()
    }
}

pub fn parse(text: &str) -> serde_json::Result<Reading> {
    serde_json::from_str(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_un_releve_reel_de_la_phase_1() {
        let reading = parse(
            r#"{
              "schema": 1, "pluginVersion": "0.0.0",
              "sessionId": "eb60a598", "status": "ended", "measuredAt": 1795865716755,
              "model": "claude-opus-5-5",
              "context": { "percent": 6, "tokens": 55732, "window": 1000000 },
              "rateLimits": [
                { "kind": "five_hour", "percentUsed": 79, "resetsAt": "2026-11-28T12:50:00.000Z" },
                { "kind": "seven_day", "percentUsed": 84, "resetsAt": "2026-11-29T05:00:00.000Z" }
              ]
            }"#,
        )
        .unwrap();
        assert_eq!(reading.status, Status::Ended);
        assert_eq!(reading.rate_limits.len(), 2);
        assert_eq!(
            reading.rate_limits[0].resets_at_ms(),
            Some(1_795_870_200_000)
        );
    }

    #[test]
    fn tolere_les_champs_inconnus_et_absents() {
        let reading = parse(r#"{ "sessionId": "s", "futur": true, "status": "paused" }"#).unwrap();
        assert_eq!(reading.status, Status::Unknown);
        assert!(reading.rate_limits.is_empty());
        assert_eq!(reading.context.window, 0.0);
    }

    #[test]
    fn calcule_le_contexte_sans_pourcentage() {
        let context = Context {
            percent: None,
            tokens: Some(50_000.0),
            window: 200_000.0,
        };
        assert_eq!(context.fill_percent(), 25.0);
        assert_eq!(Context::default().fill_percent(), 0.0);
    }

    #[test]
    fn ignore_une_date_illisible() {
        let limit = RateLimit {
            kind: "five_hour".into(),
            percent_used: 1.0,
            resets_at: Some("demain".into()),
        };
        assert_eq!(limit.resets_at_ms(), None);
    }

    #[test]
    fn refuse_un_json_tronque() {
        assert!(parse(r#"{ "sessionId": "s", "rateLim"#).is_err());
    }
}
