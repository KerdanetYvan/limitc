//! Placement du widget dans la barre des tâches.
//!
//! Tout ce qui dépend de la méthode d'intégration vit ici, pour pouvoir passer au repli
//! (fenêtre posée au-dessus de la barre, SPEC §5) sans toucher au reste de l'app ni à l'UI.
//!
//! Méthode actuelle, « hybride » :
//! - l'**affichage** passe par `tauri-plugin-deskband11lib`, qui accroche la webview à la barre et
//!   la recrée quand Explorer la détruit (redémarrage, DPI, écran débranché) ;
//! - la **souris** est gérée à part (`input`), car Explorer ne transmet pas les clics aux fenêtres
//!   accrochées à la barre sur les builds récentes de Windows 11.

#[cfg(windows)]
mod input;

use std::sync::Mutex;

use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WindowEvent};

/// Préfixe du nom des fenêtres du widget : le plugin les nomme `widget-1`, `widget-2`…
#[cfg(windows)]
const WIDGET_LABEL_PREFIX: &str = "widget";

/// Nom de la fenêtre du widget actuelle.
///
/// Le contrôleur du plugin donne un nom neuf à chaque recréation (après un redémarrage
/// d'Explorer par exemple), car Tauri garde réservé le nom d'une fenêtre détruite par Windows.
/// Voir https://github.com/airtaxi/Deskband11Lib/issues/3.
static WIDGET_LABEL: Mutex<String> = Mutex::new(String::new());

/// La fenêtre du widget actuellement affichée dans la barre, s'il y en a une.
pub fn widget_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    let label = WIDGET_LABEL
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    app.get_webview_window(&label)
}

/// Largeur demandée à la barre, en pixels effectifs (SPEC §5).
const PREFERRED_WIDTH: f64 = 180.0;
/// Hauteur de référence de la barre des tâches de Windows 11.
const TASKBAR_HEIGHT: f64 = 48.0;

const PERSONALIZE_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";

/// Ce que la souris fait sur le widget.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PointerEvent {
    Enter,
    Leave,
    Click,
    ContextMenu,
}

/// Rectangle à l'écran, en pixels physiques.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScreenRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// Rectangle du widget à l'écran, s'il est affiché (sert à ancrer le flyout).
#[cfg(windows)]
pub fn widget_rect() -> Option<ScreenRect> {
    input::widget_rect().map(|r| ScreenRect {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
    })
}

#[cfg(not(windows))]
pub fn widget_rect() -> Option<ScreenRect> {
    None
}

/// Affiche une fenêtre au premier plan à `rect`, sans lui donner le focus.
#[cfg(windows)]
pub fn show_without_activation<R: Runtime>(
    window: &WebviewWindow<R>,
    rect: ScreenRect,
) -> tauri::Result<()> {
    let hwnd = windows::Win32::Foundation::HWND(window.hwnd()?.0);
    input::show_without_activation(
        hwnd,
        windows::Win32::Foundation::RECT {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
        },
    );
    Ok(())
}

/// Donne le focus à une fenêtre et à sa page, même si une autre application est au premier plan.
#[cfg(windows)]
pub fn activate<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    input::activate(windows::Win32::Foundation::HWND(window.hwnd()?.0));
    // La page doit aussi avoir le focus clavier pour recevoir Échap.
    let webview: &tauri::Webview<R> = window.as_ref();
    webview.set_focus()
}

#[cfg(not(windows))]
pub fn activate<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    window.set_focus()
}

/// Cache une fenêtre affichée par `show_without_activation`.
#[cfg(windows)]
pub fn hide<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    input::hide_window(windows::Win32::Foundation::HWND(window.hwnd()?.0));
    Ok(())
}

#[cfg(not(windows))]
pub fn hide<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    window.hide()
}

#[cfg(not(windows))]
pub fn show_without_activation<R: Runtime>(
    window: &WebviewWindow<R>,
    _rect: ScreenRect,
) -> tauri::Result<()> {
    window.show()
}

pub fn register_plugin<R: Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_deskband11lib::init());
    builder
}

/// Accroche le widget à la barre et appelle `on_pointer` pour chaque action de la souris dessus.
#[cfg(windows)]
pub fn start<R: Runtime>(
    app: &AppHandle<R>,
    on_pointer: impl Fn(PointerEvent) + 'static,
) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_deskband11lib::{
        TaskbarContentHostOptions, TaskbarContentPlacement, TaskbarWindowController,
    };

    input::install(move |event| {
        on_pointer(match event {
            input::PointerEvent::Enter => PointerEvent::Enter,
            input::PointerEvent::Leave => PointerEvent::Leave,
            input::PointerEvent::Click => PointerEvent::Click,
            input::PointerEvent::ContextMenu => PointerEvent::ContextMenu,
        })
    })?;

    // Le contrôleur rappelle `create_widget_window` chaque fois que la barre détruit la fenêtre.
    TaskbarWindowController::new(app, WIDGET_LABEL_PREFIX, create_widget_window)
        .options(TaskbarContentHostOptions {
            preferred_width: Some(PREFERRED_WIDTH),
            // Comme dans la barre de référence Figma (3:130) : à gauche, juste après le module météo.
            placement: Some(TaskbarContentPlacement::LeftEdge),
            ..Default::default()
        })
        .on_event(|_, event| log::info!("barre des tâches : {event:?}"))
        .start()?;
    Ok(())
}

#[cfg(not(windows))]
pub fn start<R: Runtime>(
    _app: &AppHandle<R>,
    _on_pointer: impl Fn(PointerEvent) + 'static,
) -> Result<(), Box<dyn std::error::Error>> {
    Err("LimitC ne fonctionne que sous Windows 11".into())
}

#[cfg(windows)]
fn create_widget_window<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
) -> tauri::Result<WebviewWindow<R>> {
    log::info!("création de la fenêtre du widget « {label} »");
    *WIDGET_LABEL.lock().unwrap_or_else(|e| e.into_inner()) = label.to_owned();
    let window = tauri_plugin_deskband11lib::taskbar_window_builder(
        app,
        label,
        WebviewUrl::App("index.html".into()),
    )
    .inner_size(PREFERRED_WIDTH, TASKBAR_HEIGHT)
    .transparent(true)
    .on_page_load(|window, _| apply_taskbar_theme(&window))
    .build()?;

    input::set_widget(windows::Win32::Foundation::HWND(window.hwnd()?.0));

    let theme_window = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::ThemeChanged(_) = event {
            apply_taskbar_theme(&theme_window);
        }
    });
    Ok(window)
}

/// La barre suit le thème « système » de Windows, qui peut différer du thème « applications »
/// que la page verrait avec `prefers-color-scheme`. On lit donc directement le registre.
pub fn apply_taskbar_theme<R: Runtime>(window: &WebviewWindow<R>) {
    let theme = if is_system_light_theme() {
        "light"
    } else {
        "dark"
    };
    let _ = window.eval(format!(
        "document.documentElement.dataset.theme = '{theme}';"
    ));
}

#[cfg(windows)]
fn is_system_light_theme() -> bool {
    windows_registry::CURRENT_USER
        .open(PERSONALIZE_KEY)
        .and_then(|key| key.get_u32("SystemUsesLightTheme"))
        .is_ok_and(|value| value != 0)
}

#[cfg(not(windows))]
fn is_system_light_theme() -> bool {
    let _ = PERSONALIZE_KEY;
    false
}
