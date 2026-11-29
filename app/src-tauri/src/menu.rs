//! Menu du clic droit sur le widget et lancement au démarrage de Windows (SPEC §4).
//!
//! Entrées : « Aide », « Rechercher des mises à jour », « Vérifier automatiquement » (coche),
//! « Lancer au démarrage » (coche), la version installée, « Quitter ».

use std::path::PathBuf;

use tauri::menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tauri::{AppHandle, Runtime};
use tauri_plugin_autostart::ManagerExt;

use crate::settings;
use crate::{onboarding, taskbar, updater, usage};

const HELP_ID: &str = "help";
const CHECK_UPDATES_ID: &str = "check-updates";
const AUTO_CHECK_ID: &str = "auto-check";
const AUTOSTART_ID: &str = "autostart";
const QUIT_ID: &str = "quit";

fn settings_path() -> Option<PathBuf> {
    usage::data_dir().map(|dir| dir.join("settings.json"))
}

/// SPEC §4 : lancement au démarrage activé par défaut, une seule fois ; ensuite le choix de
/// l'utilisateur est respecté. Jamais en développement, pour ne pas inscrire l'exécutable de
/// debug au démarrage de Windows.
pub fn enable_autostart_once<R: Runtime>(app: &AppHandle<R>) {
    if cfg!(debug_assertions) {
        return;
    }
    let Some(path) = settings_path() else {
        return;
    };
    let mut current = settings::load(&path);
    if current.autostart_initialized {
        return;
    }
    if let Err(error) = app.autolaunch().enable() {
        log::warn!("lancement au démarrage non activé : {error}");
        return;
    }
    current.autostart_initialized = true;
    if let Err(error) = settings::save(&path, &current) {
        log::warn!("réglages non enregistrés : {error}");
    }
}

/// Affiche le menu du clic droit sous le curseur.
pub fn show_context_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let Some(window) = taskbar::widget_window(app) else {
        return Ok(());
    };
    let autostart = app.autolaunch().is_enabled().unwrap_or(false);
    let version = format!("Version {}", app.package_info().version);

    let help = MenuItem::with_id(app, HELP_ID, "Aide", true, None::<&str>)?;
    let check_updates = MenuItem::with_id(
        app,
        CHECK_UPDATES_ID,
        "Rechercher des mises à jour",
        true,
        None::<&str>,
    )?;
    let auto_check = CheckMenuItem::with_id(
        app,
        AUTO_CHECK_ID,
        "Vérifier automatiquement",
        true,
        updater::auto_check(app),
        None::<&str>,
    )?;
    let start = CheckMenuItem::with_id(
        app,
        AUTOSTART_ID,
        "Lancer au démarrage",
        true,
        autostart,
        None::<&str>,
    )?;
    let installed = MenuItem::new(app, version, false, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT_ID, "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &help,
            &check_updates,
            &auto_check,
            &start,
            &PredefinedMenuItem::separator(app)?,
            &installed,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    window.popup_menu(&menu)
}

pub fn on_menu_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    match event.id().as_ref() {
        HELP_ID => onboarding::open_help(app.clone()),
        CHECK_UPDATES_ID => updater::check_now(app),
        AUTO_CHECK_ID => updater::toggle_auto_check(app),
        AUTOSTART_ID => toggle_autostart(app),
        QUIT_ID => app.exit(0),
        _ => {}
    }
}

fn toggle_autostart<R: Runtime>(app: &AppHandle<R>) {
    let launcher = app.autolaunch();
    let result = if launcher.is_enabled().unwrap_or(false) {
        launcher.disable()
    } else {
        launcher.enable()
    };
    if let Err(error) = result {
        log::warn!("lancement au démarrage non modifié : {error}");
    }
    // Un choix explicite compte comme l'activation initiale : elle ne sera plus refaite.
    if let Some(path) = settings_path() {
        let mut current = settings::load(&path);
        current.autostart_initialized = true;
        if let Err(error) = settings::save(&path, &current) {
            log::warn!("réglages non enregistrés : {error}");
        }
    }
}
