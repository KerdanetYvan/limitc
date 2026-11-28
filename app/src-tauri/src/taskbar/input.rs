//! Souris du widget.
//!
//! Sur les builds récentes de Windows 11 (constaté sur la 26300), Explorer garde pour lui tous les
//! clics faits dans la barre des tâches, y compris sur une fenêtre qui y est accrochée : le widget
//! s'affiche mais ne reçoit rien. On gère donc la souris à part, sans toucher à l'affichage :
//!
//! - **survol** : un minuteur compare la position du curseur au rectangle du widget, en vérifiant
//!   que le widget est bien visible à cet endroit (pas caché par une application en plein écran) ;
//! - **clics** : pendant le survol seulement, une fenêtre invisible est posée par-dessus le widget,
//!   au premier plan. Elle reçoit les clics et disparaît dès que la souris s'en va.
//!
//! Tout se passe sur le fil principal, celui qui possède les fenêtres.

use std::cell::RefCell;
use std::rc::Rc;

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, GA_ROOT, GetAncestor, GetCursorPos, GetWindowRect,
    HWND_TOPMOST, IsWindow, IsWindowVisible, LWA_ALPHA, MA_NOACTIVATE, RegisterClassW, SW_HIDE,
    SWP_NOACTIVATE, SWP_SHOWWINDOW, SetLayeredWindowAttributes, SetTimer, SetWindowPos, ShowWindow,
    WM_LBUTTONUP, WM_MOUSEACTIVATE, WM_RBUTTONUP, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP, WindowFromPoint,
};
use windows::core::w;

/// Ce que la souris fait sur le widget.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PointerEvent {
    Enter,
    Leave,
    Click,
    ContextMenu,
}

type Handler = Rc<dyn Fn(PointerEvent)>;

/// Période de la vérification du survol.
const POLL_INTERVAL_MS: u32 = 50;
const POLL_TIMER_ID: usize = 1;

struct State {
    overlay: HWND,
    widget: Option<HWND>,
    hovered_rect: Option<RECT>,
    handler: Handler,
}

thread_local! {
    static STATE: RefCell<Option<State>> = const { RefCell::new(None) };
}

/// Crée la fenêtre de capture (masquée) et démarre la surveillance du survol.
pub fn install(handler: impl Fn(PointerEvent) + 'static) -> windows::core::Result<()> {
    let instance = unsafe { GetModuleHandleW(None)? };
    let class_name = w!("LimitCWidgetInput");
    let class = WNDCLASSW {
        lpfnWndProc: Some(window_proc),
        hInstance: instance.into(),
        lpszClassName: class_name,
        ..Default::default()
    };
    unsafe { RegisterClassW(&class) };

    let overlay = unsafe {
        CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_LAYERED,
            class_name,
            w!("LimitC"),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            Some(instance.into()),
            None,
        )?
    };
    // Une fenêtre superposée d'opacité nulle ne reçoit pas les clics : 1/255 reste invisible.
    unsafe { SetLayeredWindowAttributes(overlay, Default::default(), 1, LWA_ALPHA)? };

    STATE.with_borrow_mut(|state| {
        *state = Some(State {
            overlay,
            widget: None,
            hovered_rect: None,
            handler: Rc::new(handler),
        })
    });
    unsafe { SetTimer(Some(overlay), POLL_TIMER_ID, POLL_INTERVAL_MS, None) };
    Ok(())
}

/// Rectangle du widget à l'écran, en pixels physiques, s'il est affiché.
pub fn widget_rect() -> Option<RECT> {
    let widget = STATE.with_borrow(|state| state.as_ref().and_then(|s| s.widget))?;
    unsafe {
        if !IsWindow(Some(widget)).as_bool() || !IsWindowVisible(widget).as_bool() {
            return None;
        }
        let mut rect = RECT::default();
        GetWindowRect(widget, &mut rect).ok()?;
        Some(rect)
    }
}

/// Affiche une fenêtre au premier plan, à cette position et cette taille (pixels physiques),
/// **sans l'activer** : l'application en cours garde le focus.
pub fn show_without_activation(window: HWND, rect: RECT) {
    unsafe {
        let _ = SetWindowPos(
            window,
            Some(HWND_TOPMOST),
            rect.left,
            rect.top,
            rect.right - rect.left,
            rect.bottom - rect.top,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
}

/// Fait passer une fenêtre au premier plan, même si une autre application l'a.
///
/// Windows refuse qu'une application en arrière-plan prenne le premier plan. Le contournement
/// classique : rattacher un instant notre file d'entrée à celle de la fenêtre au premier plan.
pub fn activate(window: HWND) {
    use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, SetForegroundWindow,
    };

    unsafe {
        let foreground = GetForegroundWindow();
        let current = GetCurrentThreadId();
        let other = GetWindowThreadProcessId(foreground, None);
        let attached =
            other != 0 && other != current && AttachThreadInput(current, other, true).as_bool();
        let _ = BringWindowToTop(window);
        let _ = SetForegroundWindow(window);
        if attached {
            let _ = AttachThreadInput(current, other, false);
        }
    }
}

/// Cache une fenêtre affichée par `show_without_activation`. Tauri ne la sait pas visible (elle
/// n'est pas passée par lui) : son propre `hide()` ne ferait rien.
pub fn hide_window(window: HWND) {
    unsafe {
        let _ = ShowWindow(window, SW_HIDE);
    }
}

/// Indique la fenêtre du widget actuellement accrochée à la barre (elle change à chaque recréation).
pub fn set_widget(widget: HWND) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state.widget = Some(widget);
        }
    });
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match message {
        WM_TIMER => {
            poll();
            LRESULT(0)
        }
        // Un clic ne doit jamais activer la fenêtre ni voler le focus à l'application en cours.
        WM_MOUSEACTIVATE => LRESULT(MA_NOACTIVATE as isize),
        WM_LBUTTONUP => {
            notify(PointerEvent::Click);
            LRESULT(0)
        }
        WM_RBUTTONUP => {
            notify(PointerEvent::ContextMenu);
            LRESULT(0)
        }
        _ => unsafe { DefWindowProcW(hwnd, message, wparam, lparam) },
    }
}

/// Appelle le gestionnaire hors de l'emprunt de `STATE` : il peut ouvrir un menu, dont la boucle
/// de messages rappelle `window_proc`.
fn notify(event: PointerEvent) {
    let handler = STATE.with_borrow(|state| state.as_ref().map(|s| s.handler.clone()));
    if let Some(handler) = handler {
        handler(event);
    }
}

fn poll() {
    let event = STATE.with_borrow_mut(|state| state.as_mut().and_then(poll_state));
    if let Some(event) = event {
        notify(event);
    }
}

fn poll_state(state: &mut State) -> Option<PointerEvent> {
    let hovered = state
        .widget
        .and_then(|widget| hovered_widget_rect(widget, state.overlay));
    let was_hovered = state.hovered_rect.is_some();

    match hovered {
        Some(rect) => {
            // Reposer la fenêtre de capture à l'entrée, quand le widget bouge, ou quand la barre
            // est repassée devant elle.
            let covered = window_root_at_cursor() != Some(state.overlay);
            if state.hovered_rect != Some(rect) || covered {
                unsafe {
                    let _ = SetWindowPos(
                        state.overlay,
                        Some(HWND_TOPMOST),
                        rect.left,
                        rect.top,
                        rect.right - rect.left,
                        rect.bottom - rect.top,
                        SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                }
            }
            state.hovered_rect = Some(rect);
            (!was_hovered).then_some(PointerEvent::Enter)
        }
        None => {
            if was_hovered {
                unsafe {
                    let _ = ShowWindow(state.overlay, SW_HIDE);
                }
            }
            state.hovered_rect = None;
            was_hovered.then_some(PointerEvent::Leave)
        }
    }
}

/// Le rectangle du widget si le curseur est dessus **et** que le widget est visible à cet endroit.
fn hovered_widget_rect(widget: HWND, overlay: HWND) -> Option<RECT> {
    unsafe {
        if !IsWindow(Some(widget)).as_bool() || !IsWindowVisible(widget).as_bool() {
            return None;
        }
        let mut rect = RECT::default();
        GetWindowRect(widget, &mut rect).ok()?;
        let cursor = cursor_position()?;
        let inside = cursor.x >= rect.left
            && cursor.x < rect.right
            && cursor.y >= rect.top
            && cursor.y < rect.bottom;
        if !inside {
            return None;
        }
        // Ce qui est réellement sous le curseur doit être la barre des tâches (qui contient le
        // widget) ou notre fenêtre de capture. Sinon, une autre fenêtre recouvre le widget.
        let taskbar = GetAncestor(widget, GA_ROOT);
        let root = window_root_at_cursor()?;
        (root == taskbar || root == overlay).then_some(rect)
    }
}

fn cursor_position() -> Option<POINT> {
    let mut point = POINT::default();
    unsafe { GetCursorPos(&mut point).ok()? };
    Some(point)
}

fn window_root_at_cursor() -> Option<HWND> {
    let cursor = cursor_position()?;
    let window = unsafe { WindowFromPoint(cursor) };
    (!window.is_invalid()).then(|| unsafe { GetAncestor(window, GA_ROOT) })
}
