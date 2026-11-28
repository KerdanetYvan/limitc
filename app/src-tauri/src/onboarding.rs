//! Fenêtre de premier lancement (SPEC §9, Figma 15:770).
//!
//! Affichée au démarrage tant qu'aucune limite n'est connue. Elle suit les trois étapes
//! (widget installé, plugin installé, premier message) et se ferme d'elle-même quand le premier
//! relevé avec des limites arrive. Échap la ferme aussi, jusqu'au prochain démarrage.

use tauri::{
    AppHandle, LogicalSize, Manager, Runtime, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;

use crate::taskbar;
use crate::usage::UsageState;

pub const ONBOARDING_LABEL: &str = "onboarding";

/// Page d'aide ouverte par « Aide » : le README en français (l'interface est en français).
const HELP_URL: &str = "https://github.com/KerdanetYvan/limitc/blob/main/README.fr.md";

/// Panneau de 320 de large, avec des marges transparentes pour son ombre (comme le flyout).
const PANEL_WIDTH: f64 = 320.0;
const SHADOW_SIDE: f64 = 24.0;
const SHADOW_BOTTOM: f64 = 32.0;
const INITIAL_PANEL_HEIGHT: f64 = 420.0;

/// Ouvre la fenêtre si aucune limite n'est encore connue.
pub fn show_if_needed<R: Runtime>(app: &AppHandle<R>, state: &UsageState) -> tauri::Result<()> {
    if state.updated_at.is_some() {
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(
        app,
        ONBOARDING_LABEL,
        WebviewUrl::App("onboarding.html".into()),
    )
    .title("LimitC")
    .inner_size(
        PANEL_WIDTH + 2.0 * SHADOW_SIDE,
        INITIAL_PANEL_HEIGHT + SHADOW_SIDE + SHADOW_BOTTOM,
    )
    .center()
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .on_page_load(|window, _| taskbar::apply_taskbar_theme(&window))
    .build()?;

    let theme_window = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::ThemeChanged(_) = event {
            taskbar::apply_taskbar_theme(&theme_window);
        }
    });
    Ok(())
}

/// La page donne la hauteur de son panneau (pixels effectifs) : la fenêtre s'y ajuste.
#[tauri::command]
pub fn onboarding_resize<R: Runtime>(app: AppHandle<R>, height: f64) {
    if let Some(window) = app.get_webview_window(ONBOARDING_LABEL) {
        let size = LogicalSize::new(
            PANEL_WIDTH + 2.0 * SHADOW_SIDE,
            height + SHADOW_SIDE + SHADOW_BOTTOM,
        );
        let _ = window.set_size(size);
        let _ = window.center();
    }
}

/// Toutes les étapes sont faites, ou Échap.
#[tauri::command]
pub fn onboarding_close<R: Runtime>(app: AppHandle<R>) {
    if let Some(window) = app.get_webview_window(ONBOARDING_LABEL) {
        let _ = window.close();
    }
}

/// « Aide » : ouvre le README dans le navigateur.
#[tauri::command]
pub fn open_help<R: Runtime>(app: AppHandle<R>) {
    if let Err(error) = app.opener().open_url(HELP_URL, None::<&str>) {
        log::warn!("aide non ouverte : {error}");
    }
}
