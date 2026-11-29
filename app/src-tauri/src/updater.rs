//! Mise à jour de l'app (SPEC §14), avec `tauri-plugin-updater`.
//!
//! - Vérification au démarrage puis toutes les 24 h si « Vérifier automatiquement » est coché,
//!   et à la demande depuis le menu. En automatique, une erreur reste silencieuse.
//! - Rien ne s'installe sans clic. Une version disponible allume la pastille du widget et le
//!   bandeau du flyout ; « Plus tard » éteint la pastille jusqu'à la version suivante.
//! - Le panneau de mise à jour (Figma 22:982) s'affiche dans le flyout, épinglé.
//!
//! Seule connexion réseau de l'app : `latest.json` et l'installeur, sur GitHub (SPEC §0 règle 5).

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, State};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::{flyout, settings, usage};

/// Événement envoyé aux pages à chaque changement.
pub const UPDATE_EVENT: &str = "update://state";

const RELEASES_URL: &str = "https://github.com/KerdanetYvan/limitc/releases";
/// Première vérification automatique, une fois l'app installée dans la barre.
const FIRST_CHECK_DELAY: Duration = Duration::from_secs(10);
const CHECK_INTERVAL: Duration = Duration::from_secs(24 * 3600);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Panel {
    Available,
    Downloading,
    Failed,
    UpToDate,
}

/// Ce qui a échoué : la vérification (titre « Vérification impossible ») ou l'installation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Failure {
    Check,
    Install,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Available {
    pub version: String,
    /// Notes de version de `latest.json` (Markdown du CHANGELOG).
    pub notes: String,
}

/// L'état envoyé aux pages (`UpdateState` côté TypeScript).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateState {
    pub current_version: String,
    pub available: Option<Available>,
    /// Pastille du widget : une version est disponible et n'a pas été écartée par « Plus tard ».
    pub dot: bool,
    /// Panneau affiché dans le flyout, s'il y en a un.
    pub panel: Option<Panel>,
    /// Avancement du téléchargement, de 0 à 100.
    pub progress: Option<f64>,
    pub failure: Option<Failure>,
    /// Heure de la dernière recherche manuelle réussie (« vérifié à l'instant »).
    pub checked_at: Option<i64>,
    pub auto_check: bool,
}

struct Updates {
    state: UpdateState,
    dismissed: Option<String>,
    /// La mise à jour trouvée, gardée pour l'installer au clic.
    pending: Option<Update>,
}

impl Updates {
    fn refresh_dot(&mut self) {
        self.state.dot = self
            .state
            .available
            .as_ref()
            .is_some_and(|a| self.dismissed.as_deref() != Some(a.version.as_str()));
    }
}

pub struct UpdateStore(Mutex<Updates>);

#[derive(Clone, Copy, PartialEq, Eq)]
enum Mode {
    /// Vérification de fond : silencieuse, sans panneau.
    Auto,
    /// Recherche demandée : le résultat s'affiche toujours (« À jour », échec…).
    Manual,
}

fn settings_path() -> Option<std::path::PathBuf> {
    usage::data_dir().map(|dir| dir.join("settings.json"))
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or_default()
}

/// Enregistre l'état et lance la vérification automatique.
pub fn setup<R: Runtime>(app: &AppHandle<R>) {
    let saved = settings_path()
        .map(|p| settings::load(&p))
        .unwrap_or_default();
    app.manage(UpdateStore(Mutex::new(Updates {
        state: UpdateState {
            current_version: app.package_info().version.to_string(),
            available: None,
            dot: false,
            panel: None,
            progress: None,
            failure: None,
            checked_at: None,
            auto_check: saved.auto_check_updates,
        },
        dismissed: saved.dismissed_version,
        pending: None,
    })));

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK_DELAY).await;
        loop {
            if auto_check_enabled(&app) {
                check(&app, Mode::Auto).await;
            }
            tokio::time::sleep(CHECK_INTERVAL).await;
        }
    });
}

fn auto_check_enabled<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.try_state::<UpdateStore>()
        .and_then(|s| s.0.lock().ok().map(|u| u.state.auto_check))
        .unwrap_or(false)
}

/// Modifie l'état, puis l'envoie aux pages.
fn update<R: Runtime>(app: &AppHandle<R>, change: impl FnOnce(&mut Updates)) {
    let Some(store) = app.try_state::<UpdateStore>() else {
        return;
    };
    let state = {
        let Ok(mut updates) = store.0.lock() else {
            return;
        };
        change(&mut updates);
        updates.refresh_dot();
        updates.state.clone()
    };
    if let Err(error) = app.emit(UPDATE_EVENT, state) {
        log::warn!("état de mise à jour non envoyé : {error}");
    }
}

async fn check<R: Runtime>(app: &AppHandle<R>, mode: Mode) {
    let result = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(error) => Err(error),
    };
    match result {
        Ok(Some(found)) => {
            log::info!("mise à jour disponible : {}", found.version);
            update(app, |u| {
                u.state.available = Some(Available {
                    version: found.version.clone(),
                    notes: found.body.clone().unwrap_or_default(),
                });
                u.state.failure = None;
                if mode == Mode::Manual {
                    u.state.panel = Some(Panel::Available);
                }
                u.pending = Some(found);
            });
        }
        Ok(None) => update(app, |u| {
            u.state.available = None;
            u.pending = None;
            u.state.failure = None;
            if mode == Mode::Manual {
                u.state.panel = Some(Panel::UpToDate);
                u.state.checked_at = Some(now_ms());
            }
        }),
        Err(error) => {
            log::warn!("vérification des mises à jour impossible : {error}");
            if mode == Mode::Manual {
                update(app, |u| {
                    u.state.panel = Some(Panel::Failed);
                    u.state.failure = Some(Failure::Check);
                });
            }
        }
    }
}

async fn install<R: Runtime>(app: AppHandle<R>) {
    let pending = app
        .try_state::<UpdateStore>()
        .and_then(|s| s.0.lock().ok().and_then(|u| u.pending.clone()));
    let Some(pending) = pending else {
        return;
    };
    update(&app, |u| {
        u.state.panel = Some(Panel::Downloading);
        u.state.progress = Some(0.0);
        u.state.failure = None;
    });

    let mut received = 0_u64;
    let mut shown = 0_u8;
    let progress_app = app.clone();
    let result = pending
        .download_and_install(
            move |chunk, total| {
                received += chunk as u64;
                let Some(total) = total.filter(|t| *t > 0) else {
                    return;
                };
                let percent = ((received * 100) / total).min(100) as u8;
                if percent != shown {
                    shown = percent;
                    update(&progress_app, |u| {
                        u.state.progress = Some(f64::from(percent))
                    });
                }
            },
            || log::info!("mise à jour téléchargée, installation"),
        )
        .await;

    // Sous Windows, l'installeur ferme l'app : on n'arrive ici qu'en cas d'échec.
    if let Err(error) = result {
        log::warn!("installation de la mise à jour impossible : {error}");
        update(&app, |u| {
            u.state.panel = Some(Panel::Failed);
            u.state.failure = Some(Failure::Install);
            u.state.progress = None;
        });
    }
}

/// Le flyout se ferme : un panneau terminé disparaît (pas pendant un téléchargement).
pub fn on_flyout_hidden<R: Runtime>(app: &AppHandle<R>) {
    update(app, |u| {
        if u.state.panel != Some(Panel::Downloading) {
            u.state.panel = None;
        }
    });
}

/// Menu « Rechercher des mises à jour » : ouvre le flyout et affiche le résultat.
pub fn check_now<R: Runtime>(app: &AppHandle<R>) {
    flyout::open_pinned(app);
    let app = app.clone();
    tauri::async_runtime::spawn(async move { check(&app, Mode::Manual).await });
}

/// Menu « Vérifier automatiquement ».
pub fn toggle_auto_check<R: Runtime>(app: &AppHandle<R>) {
    let mut enabled = false;
    update(app, |u| {
        u.state.auto_check = !u.state.auto_check;
        enabled = u.state.auto_check;
    });
    if let Some(path) = settings_path() {
        let mut saved = settings::load(&path);
        saved.auto_check_updates = enabled;
        if let Err(error) = settings::save(&path, &saved) {
            log::warn!("réglages non enregistrés : {error}");
        }
    }
}

pub fn auto_check<R: Runtime>(app: &AppHandle<R>) -> bool {
    auto_check_enabled(app)
}

#[tauri::command]
pub fn update_get(store: State<'_, UpdateStore>) -> Option<UpdateState> {
    store.0.lock().ok().map(|u| u.state.clone())
}

/// Bandeau « Mettre à jour » : affiche le panneau dans le flyout, épinglé.
#[tauri::command]
pub fn update_show<R: Runtime>(app: AppHandle<R>) {
    flyout::open_pinned(&app);
    update(&app, |u| {
        if u.state.available.is_some() {
            u.state.panel = Some(Panel::Available);
        }
    });
}

/// « Installer et redémarrer », ou « Réessayer » après un échec d'installation.
#[tauri::command]
pub fn update_install<R: Runtime>(app: AppHandle<R>) {
    tauri::async_runtime::spawn(install(app));
}

/// « Réessayer » après un échec de vérification.
#[tauri::command]
pub fn update_check<R: Runtime>(app: AppHandle<R>) {
    tauri::async_runtime::spawn(async move { check(&app, Mode::Manual).await });
}

/// « Plus tard » : la pastille disparaît jusqu'à la version suivante ; le bandeau reste.
#[tauri::command]
pub fn update_later<R: Runtime>(app: AppHandle<R>) {
    let mut dismissed = None;
    update(&app, |u| {
        dismissed = u.state.available.as_ref().map(|a| a.version.clone());
        if dismissed.is_some() {
            u.dismissed = dismissed.clone();
        }
        u.state.panel = None;
    });
    if let (Some(version), Some(path)) = (dismissed, settings_path()) {
        let mut saved = settings::load(&path);
        saved.dismissed_version = Some(version);
        if let Err(error) = settings::save(&path, &saved) {
            log::warn!("réglages non enregistrés : {error}");
        }
    }
}

/// « Fermer » (à jour) : retour aux onglets.
#[tauri::command]
pub fn update_close<R: Runtime>(app: AppHandle<R>) {
    update(&app, |u| {
        if u.state.panel != Some(Panel::Downloading) {
            u.state.panel = None;
        }
    });
}

/// « Voir sur GitHub » : la release de la version disponible, sinon la liste des releases.
#[tauri::command]
pub fn update_open_release<R: Runtime>(app: AppHandle<R>, store: State<'_, UpdateStore>) {
    let url = store
        .0
        .lock()
        .ok()
        .and_then(|u| u.state.available.as_ref().map(|a| a.version.clone()))
        .map(|version| format!("{RELEASES_URL}/tag/v{version}"))
        .unwrap_or_else(|| RELEASES_URL.to_string());
    if let Err(error) = app.opener().open_url(url, None::<&str>) {
        log::warn!("page de release non ouverte : {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn updates(available: Option<&str>, dismissed: Option<&str>) -> Updates {
        Updates {
            state: UpdateState {
                current_version: "0.0.2".into(),
                available: available.map(|v| Available {
                    version: v.into(),
                    notes: String::new(),
                }),
                dot: false,
                panel: None,
                progress: None,
                failure: None,
                checked_at: None,
                auto_check: true,
            },
            dismissed: dismissed.map(Into::into),
            pending: None,
        }
    }

    #[test]
    fn une_version_disponible_allume_la_pastille() {
        let mut u = updates(Some("0.0.3"), None);
        u.refresh_dot();
        assert!(u.state.dot);
    }

    #[test]
    fn plus_tard_eteint_la_pastille_de_cette_version_seulement() {
        let mut u = updates(Some("0.0.3"), Some("0.0.3"));
        u.refresh_dot();
        assert!(!u.state.dot);

        let mut next = updates(Some("0.0.4"), Some("0.0.3"));
        next.refresh_dot();
        assert!(next.state.dot);
    }

    #[test]
    fn pas_de_pastille_sans_version_disponible() {
        let mut u = updates(None, None);
        u.refresh_dot();
        assert!(!u.state.dot);
    }
}
