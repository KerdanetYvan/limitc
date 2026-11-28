//! Premier lancement (SPEC §9, Figma 15:770).
//!
//! Le contenu est affiché par le flyout lui-même tant qu'aucune limite n'est connue (voir
//! `flyout/FlyoutApp.tsx`). Au premier démarrage, le flyout s'ouvre seul, épinglé, dès que le
//! widget est dans la barre, pour que l'accueil se voie sans chercher.

use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Runtime};
use tauri_plugin_opener::OpenerExt;

use crate::flyout;
use crate::taskbar;
use crate::usage::UsageState;

/// Page d'aide ouverte par « Aide » : le README en français (l'interface est en français).
const HELP_URL: &str = "https://github.com/KerdanetYvan/limitc/blob/main/README.fr.md";

/// Le widget met une à deux secondes à s'accrocher à la barre : on l'attend au plus 15 s.
const WAIT_STEP: Duration = Duration::from_millis(250);
const WAIT_ATTEMPTS: u32 = 60;

/// Sans limite connue au démarrage, ouvre le flyout (qui montre l'accueil) dès que possible.
pub fn open_at_startup<R: Runtime>(app: &AppHandle<R>, state: &UsageState) {
    if state.updated_at.is_some() {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        for _ in 0..WAIT_ATTEMPTS {
            thread::sleep(WAIT_STEP);
            let (sender, receiver) = std::sync::mpsc::channel();
            let handle = app.clone();
            // Le widget n'est lisible que depuis le fil principal.
            let _ = app.run_on_main_thread(move || {
                let ready = taskbar::widget_rect().is_some();
                if ready {
                    flyout::open_pinned(&handle);
                }
                let _ = sender.send(ready);
            });
            if receiver.recv().unwrap_or(false) {
                return;
            }
        }
        log::warn!("widget introuvable : accueil non ouvert");
    });
}

/// « Aide » : ouvre le README dans le navigateur.
#[tauri::command]
pub fn open_help<R: Runtime>(app: AppHandle<R>) {
    if let Err(error) = app.opener().open_url(HELP_URL, None::<&str>) {
        log::warn!("aide non ouverte : {error}");
    }
}
