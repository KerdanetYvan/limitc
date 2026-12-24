mod flyout;
mod menu;
mod onboarding;
mod seasonal_icon;
mod settings;
mod taskbar;
mod updater;
mod usage;

use tauri::{AppHandle, Emitter, Runtime};

use taskbar::PointerEvent;

/// Événement envoyé au widget pour chaque action de la souris : "enter", "leave" ou "click".
const POINTER_EVENT: &str = "widget://pointer";

fn on_pointer<R: Runtime>(app: &AppHandle<R>, event: PointerEvent) {
    let name = match event {
        PointerEvent::Enter => "enter",
        PointerEvent::Leave => "leave",
        PointerEvent::Click => "click",
        PointerEvent::ContextMenu => {
            if let Err(error) = menu::show_context_menu(app) {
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
    // Une seule instance (SPEC §4) : le plugin doit être enregistré en premier. Relancer LimitC
    // alors qu'il tourne déjà ouvre simplement le flyout.
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || flyout::open_pinned(&handle));
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .targets([
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir {
                        file_name: None,
                    }),
                ])
                .build(),
        )
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build());
    let builder = taskbar::register_plugin(builder).plugin(tauri_plugin_opener::init());

    builder
        .invoke_handler(tauri::generate_handler![
            usage::get_usage,
            flyout::flyout_pointer,
            flyout::flyout_close,
            flyout::flyout_blur,
            flyout::flyout_resize,
            onboarding::open_help,
            updater::update_get,
            updater::update_show,
            updater::update_install,
            updater::update_check,
            updater::update_later,
            updater::update_close,
            updater::update_open_release,
        ])
        .on_menu_event(menu::on_menu_event)
        .setup(|app| {
            menu::enable_autostart_once(app.handle());
            seasonal_icon::start();
            // Avant le widget : sa page demande l'état dès son chargement.
            let initial = usage::start(app.handle());
            flyout::setup(app.handle())?;
            updater::setup(app.handle());
            onboarding::open_at_startup(app.handle(), &initial);
            let handle = app.handle().clone();
            taskbar::start(app.handle(), move |event| on_pointer(&handle, event))?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("LimitC n'a pas pu démarrer");
}
