mod flyout;
mod onboarding;
mod taskbar;
mod usage;

use tauri::menu::{Menu, MenuItem};
use tauri::{AppHandle, Emitter, Runtime};

use taskbar::PointerEvent;

const QUIT_MENU_ID: &str = "quit";

/// Événement envoyé au widget pour chaque action de la souris : "enter", "leave" ou "click".
const POINTER_EVENT: &str = "widget://pointer";

fn show_context_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let Some(window) = taskbar::widget_window(app) else {
        return Ok(());
    };
    let quit = MenuItem::with_id(app, QUIT_MENU_ID, "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&quit])?;
    window.popup_menu(&menu)
}

fn on_pointer<R: Runtime>(app: &AppHandle<R>, event: PointerEvent) {
    let name = match event {
        PointerEvent::Enter => "enter",
        PointerEvent::Leave => "leave",
        PointerEvent::Click => "click",
        PointerEvent::ContextMenu => {
            if let Err(error) = show_context_menu(app) {
                log::warn!("menu contextuel impossible : {error}");
            }
            return;
        }
    };
    flyout::on_widget_pointer(app, event);
    if let Some(window) = taskbar::widget_window(app) {
        let _ = window.emit_to(window.label(), POINTER_EVENT, name);
    }
}

pub fn run() {
    let builder = tauri::Builder::default().plugin(
        tauri_plugin_log::Builder::new()
            .level(log::LevelFilter::Info)
            .targets([
                tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir {
                    file_name: None,
                }),
            ])
            .build(),
    );
    let builder = taskbar::register_plugin(builder).plugin(tauri_plugin_opener::init());

    builder
        .invoke_handler(tauri::generate_handler![
            usage::get_usage,
            flyout::flyout_pointer,
            flyout::flyout_close,
            flyout::flyout_blur,
            flyout::flyout_resize,
            onboarding::onboarding_resize,
            onboarding::onboarding_close,
            onboarding::open_help,
        ])
        .on_menu_event(|app, event| {
            if event.id() == QUIT_MENU_ID {
                app.exit(0);
            }
        })
        .setup(|app| {
            // Avant le widget : sa page demande l'état dès son chargement.
            let initial = usage::start(app.handle());
            flyout::setup(app.handle())?;
            onboarding::show_if_needed(app.handle(), &initial)?;
            let handle = app.handle().clone();
            taskbar::start(app.handle(), move |event| on_pointer(&handle, event))?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("LimitC n'a pas pu démarrer");
}
