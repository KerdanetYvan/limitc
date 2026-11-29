//! Flyout : la fenêtre de détail qui s'ouvre au-dessus du widget (SPEC §8).
//!
//! - Survol du widget : le flyout s'ouvre, sans prendre le focus.
//! - Il reste ouvert tant que la souris est sur le widget ou sur lui ; il se ferme 300 ms après.
//! - Clic sur le widget : il est épinglé (et prend le focus). Second clic, Échap ou clic
//!   ailleurs (perte du focus) : il se ferme.
//!
//! La logique est une machine à états pure (`Flyout`), testée sans fenêtre.

use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::taskbar::{self, PointerEvent, ScreenRect};

pub const FLYOUT_LABEL: &str = "flyout";

/// Délai de fermeture quand la souris quitte le widget et le flyout (SPEC §8).
const CLOSE_DELAY: Duration = Duration::from_millis(300);

/// Largeur du panneau (SPEC §8), en pixels effectifs.
const PANEL_WIDTH: f64 = 320.0;
/// Hauteur du panneau avant sa première mesure par la page. Le flyout fait au moins 465 (CSS) et
/// grandit avec un bandeau (SPEC §14) ; le premier lancement est plus court.
const PANEL_INITIAL_HEIGHT: f64 = 465.0;
/// Marge transparente autour du panneau pour son ombre `0 8 24` : 24 sur les côtés et en haut,
/// 24 + 8 en bas.
const SHADOW_SIDE: f64 = 24.0;
const SHADOW_BOTTOM: f64 = 32.0;
/// Écart entre le panneau et le haut du widget / les bords de l'écran.
const GAP: f64 = 12.0;

/// Ce que le contrôleur doit faire après un événement.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Show,
    Hide,
    Focus,
    /// Fermer après `CLOSE_DELAY` si rien n'a changé d'ici là (numéro de génération).
    ScheduleClose(u64),
}

#[derive(Debug, Default)]
pub struct Flyout {
    visible: bool,
    pinned: bool,
    over_widget: bool,
    over_flyout: bool,
    generation: u64,
}

impl Flyout {
    pub fn widget_pointer(&mut self, event: PointerEvent) -> Vec<Action> {
        match event {
            PointerEvent::Enter => {
                self.over_widget = true;
                self.show()
            }
            PointerEvent::Leave => {
                self.over_widget = false;
                self.schedule_close()
            }
            PointerEvent::Click if self.visible && self.pinned => self.hide(),
            PointerEvent::Click => {
                let mut actions = self.show();
                self.pinned = true;
                actions.push(Action::Focus);
                actions
            }
            PointerEvent::ContextMenu => Vec::new(),
        }
    }

    pub fn flyout_pointer(&mut self, inside: bool) -> Vec<Action> {
        self.over_flyout = inside;
        if inside {
            Vec::new()
        } else {
            self.schedule_close()
        }
    }

    /// Échap dans le flyout.
    pub fn close(&mut self) -> Vec<Action> {
        if self.visible {
            self.hide()
        } else {
            Vec::new()
        }
    }

    /// Le flyout a perdu le focus : un clic ailleurs ferme un flyout épinglé.
    pub fn blurred(&mut self) -> Vec<Action> {
        if self.visible && self.pinned {
            self.hide()
        } else {
            Vec::new()
        }
    }

    /// Le délai de fermeture est écoulé.
    pub fn close_delay_elapsed(&mut self, generation: u64) -> Vec<Action> {
        let still_away = !self.over_widget && !self.over_flyout;
        if generation == self.generation && self.visible && !self.pinned && still_away {
            self.hide()
        } else {
            Vec::new()
        }
    }

    pub fn is_visible(&self) -> bool {
        self.visible
    }

    fn show(&mut self) -> Vec<Action> {
        // Toute fermeture programmée devient caduque.
        self.generation += 1;
        if self.visible {
            return Vec::new();
        }
        self.visible = true;
        vec![Action::Show]
    }

    fn hide(&mut self) -> Vec<Action> {
        self.visible = false;
        self.pinned = false;
        self.generation += 1;
        vec![Action::Hide]
    }

    fn schedule_close(&mut self) -> Vec<Action> {
        if !self.visible || self.pinned {
            return Vec::new();
        }
        self.generation += 1;
        vec![Action::ScheduleClose(self.generation)]
    }
}

/// Rectangle de la fenêtre du flyout (panneau + marges d'ombre), en pixels physiques : centré
/// au-dessus du widget, gardé dans la zone de travail de l'écran.
pub fn place(widget: ScreenRect, work: ScreenRect, scale: f64, panel_height: f64) -> ScreenRect {
    let px = |v: f64| (v * scale).round() as i32;
    let panel_width = px(PANEL_WIDTH);
    let panel_height = px(panel_height);
    let gap = px(GAP);

    let widget_center = (widget.left + widget.right) / 2;
    let max_left = (work.right - gap - panel_width).max(work.left + gap);
    let panel_left = (widget_center - panel_width / 2).clamp(work.left + gap, max_left);
    // Au-dessus du widget, et jamais sous la zone de travail (la barre des tâches en est exclue).
    let panel_bottom = widget.top.min(work.bottom) - gap;
    let panel_top = (panel_bottom - panel_height).max(work.top + gap);

    ScreenRect {
        left: panel_left - px(SHADOW_SIDE),
        top: panel_top - px(SHADOW_SIDE),
        right: panel_left + panel_width + px(SHADOW_SIDE),
        bottom: panel_top + panel_height + px(SHADOW_BOTTOM),
    }
}

/// État partagé du flyout, avec la hauteur actuelle du panneau mesurée par la page.
pub struct FlyoutStore(Mutex<(Flyout, f64)>);

/// Crée la fenêtre du flyout, cachée, au démarrage.
pub fn setup<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    app.manage(FlyoutStore(Mutex::new((
        Flyout::default(),
        PANEL_INITIAL_HEIGHT,
    ))));

    let window =
        WebviewWindowBuilder::new(app, FLYOUT_LABEL, WebviewUrl::App("flyout.html".into()))
            .title("LimitC")
            .inner_size(
                PANEL_WIDTH + 2.0 * SHADOW_SIDE,
                PANEL_INITIAL_HEIGHT + SHADOW_SIDE + SHADOW_BOTTOM,
            )
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .visible(false)
            .focused(false)
            .on_page_load(|window, _| taskbar::apply_taskbar_theme(&window))
            .build()?;

    // La perte de focus n'est pas lue ici : `Focused(false)` arrive aussi quand le focus passe de
    // la fenêtre à sa page. La page signale elle-même un vrai départ (`flyout_blur`).
    let theme_window = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::ThemeChanged(_) = event {
            taskbar::apply_taskbar_theme(&theme_window);
        }
    });
    Ok(())
}

/// La page du flyout a perdu le focus : un clic ailleurs ferme un flyout épinglé.
#[tauri::command]
pub fn flyout_blur<R: Runtime>(app: AppHandle<R>) {
    dispatch(&app, |flyout| flyout.blurred());
}

/// Ouvre le flyout épinglé, comme un clic sur le widget (premier lancement).
pub fn open_pinned<R: Runtime>(app: &AppHandle<R>) {
    dispatch(app, |flyout| flyout.widget_pointer(PointerEvent::Click));
}

/// Le widget signale une action de la souris.
pub fn on_widget_pointer<R: Runtime>(app: &AppHandle<R>, event: PointerEvent) {
    dispatch(app, |flyout| flyout.widget_pointer(event));
}

/// La page du flyout signale que la souris entre ou sort du panneau.
#[tauri::command]
pub fn flyout_pointer<R: Runtime>(app: AppHandle<R>, inside: bool) {
    dispatch(&app, |flyout| flyout.flyout_pointer(inside));
}

/// Échap dans le flyout.
#[tauri::command]
pub fn flyout_close<R: Runtime>(app: AppHandle<R>) {
    dispatch(&app, |flyout| flyout.close());
}

/// La page du flyout donne la hauteur de son panneau (pixels effectifs).
#[tauri::command]
pub fn flyout_resize<R: Runtime>(app: AppHandle<R>, store: State<'_, FlyoutStore>, height: f64) {
    let visible = match store.0.lock() {
        Ok(mut guard) => {
            guard.1 = height;
            guard.0.is_visible()
        }
        Err(_) => return,
    };
    if visible {
        reposition(&app, height);
    }
}

fn dispatch<R: Runtime>(app: &AppHandle<R>, event: impl FnOnce(&mut Flyout) -> Vec<Action>) {
    let Some(store) = app.try_state::<FlyoutStore>() else {
        return;
    };
    let (actions, height) = match store.0.lock() {
        Ok(mut guard) => {
            let actions = event(&mut guard.0);
            log::debug!("flyout : {:?} -> {actions:?}", guard.0);
            (actions, guard.1)
        }
        Err(_) => return,
    };
    for action in actions {
        apply(app, action, height);
    }
}

fn apply<R: Runtime>(app: &AppHandle<R>, action: Action, height: f64) {
    let Some(window) = app.get_webview_window(FLYOUT_LABEL) else {
        return;
    };
    match action {
        Action::Show => reposition(app, height),
        Action::Hide => {
            if let Err(error) = taskbar::hide(&window) {
                log::warn!("flyout non caché : {error}");
            }
            crate::updater::on_flyout_hidden(app);
        }
        Action::Focus => {
            if let Err(error) = taskbar::activate(&window) {
                log::warn!("flyout sans focus : {error}");
            }
        }
        Action::ScheduleClose(generation) => {
            let app = app.clone();
            thread::spawn(move || {
                thread::sleep(CLOSE_DELAY);
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || {
                    dispatch(&handle, |flyout| flyout.close_delay_elapsed(generation));
                });
            });
        }
    }
}

/// Place et affiche le flyout au-dessus du widget, sans lui donner le focus.
fn reposition<R: Runtime>(app: &AppHandle<R>, panel_height: f64) {
    let (Some(window), Some(widget)) =
        (app.get_webview_window(FLYOUT_LABEL), taskbar::widget_rect())
    else {
        return;
    };
    let center_x = f64::from(widget.left + widget.right) / 2.0;
    let monitor = window
        .monitor_from_point(center_x, f64::from(widget.top))
        .ok()
        .flatten();
    let Some(monitor) = monitor else {
        return;
    };
    let area = monitor.work_area();
    let work = ScreenRect {
        left: area.position.x,
        top: area.position.y,
        right: area.position.x + area.size.width as i32,
        bottom: area.position.y + area.size.height as i32,
    };
    let rect = place(widget, work, monitor.scale_factor(), panel_height);
    if let Err(error) = taskbar::show_without_activation(&window, rect) {
        log::warn!("flyout non affiché : {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hovered() -> Flyout {
        let mut flyout = Flyout::default();
        flyout.widget_pointer(PointerEvent::Enter);
        flyout
    }

    #[test]
    fn s_ouvre_au_survol_sans_focus() {
        let mut flyout = Flyout::default();
        assert_eq!(
            flyout.widget_pointer(PointerEvent::Enter),
            vec![Action::Show]
        );
    }

    #[test]
    fn se_ferme_apres_le_delai_quand_la_souris_part() {
        let mut flyout = hovered();
        let [Action::ScheduleClose(generation)] = flyout.widget_pointer(PointerEvent::Leave)[..]
        else {
            panic!("fermeture non programmée");
        };
        assert_eq!(flyout.close_delay_elapsed(generation), vec![Action::Hide]);
    }

    #[test]
    fn reste_ouvert_si_la_souris_passe_du_widget_au_flyout() {
        let mut flyout = hovered();
        let [Action::ScheduleClose(generation)] = flyout.widget_pointer(PointerEvent::Leave)[..]
        else {
            panic!("fermeture non programmée");
        };
        flyout.flyout_pointer(true);
        assert!(flyout.close_delay_elapsed(generation).is_empty());
        assert!(flyout.is_visible());
    }

    #[test]
    fn revenir_sur_le_widget_annule_la_fermeture() {
        let mut flyout = hovered();
        let [Action::ScheduleClose(generation)] = flyout.widget_pointer(PointerEvent::Leave)[..]
        else {
            panic!("fermeture non programmée");
        };
        flyout.widget_pointer(PointerEvent::Enter);
        assert!(flyout.close_delay_elapsed(generation).is_empty());
    }

    #[test]
    fn un_clic_epingle_et_un_second_ferme() {
        let mut flyout = hovered();
        assert_eq!(
            flyout.widget_pointer(PointerEvent::Click),
            vec![Action::Focus]
        );
        assert!(flyout.widget_pointer(PointerEvent::Leave).is_empty());
        assert_eq!(
            flyout.widget_pointer(PointerEvent::Click),
            vec![Action::Hide]
        );
    }

    #[test]
    fn un_clic_sans_survol_ouvre_epingle() {
        let mut flyout = Flyout::default();
        assert_eq!(
            flyout.widget_pointer(PointerEvent::Click),
            vec![Action::Show, Action::Focus]
        );
    }

    #[test]
    fn echap_et_clic_ailleurs_ferment_un_flyout_epingle() {
        let mut flyout = hovered();
        flyout.widget_pointer(PointerEvent::Click);
        assert_eq!(flyout.blurred(), vec![Action::Hide]);

        let mut flyout = hovered();
        flyout.widget_pointer(PointerEvent::Click);
        assert_eq!(flyout.close(), vec![Action::Hide]);
    }

    #[test]
    fn la_perte_du_focus_ne_ferme_pas_un_flyout_non_epingle() {
        let mut flyout = hovered();
        assert!(flyout.blurred().is_empty());
    }

    const WORK: ScreenRect = ScreenRect {
        left: 0,
        top: 0,
        right: 1920,
        bottom: 1032,
    };

    #[test]
    fn se_place_centre_au_dessus_du_widget() {
        let widget = ScreenRect {
            left: 800,
            top: 1036,
            right: 980,
            bottom: 1076,
        };
        let rect = place(widget, WORK, 1.0, 465.0);
        // Panneau : 320 de large centré sur 890, bas à 1032 - 12.
        assert_eq!(rect.left, 890 - 160 - 24);
        assert_eq!(rect.right, 890 + 160 + 24);
        assert_eq!(rect.bottom, 1020 + 32);
        assert_eq!(rect.top, 1020 - 465 - 24);
    }

    #[test]
    fn reste_dans_l_ecran_pres_d_un_bord() {
        let widget = ScreenRect {
            left: 1700,
            top: 1036,
            right: 1880,
            bottom: 1076,
        };
        let rect = place(widget, WORK, 1.0, 465.0);
        assert_eq!(rect.right - 24, 1920 - 12);
    }

    #[test]
    fn suit_l_echelle_de_l_ecran() {
        let widget = ScreenRect {
            left: 1000,
            top: 2088,
            right: 1360,
            bottom: 2152,
        };
        let work = ScreenRect {
            left: 0,
            top: 0,
            right: 3840,
            bottom: 2064,
        };
        let rect = place(widget, work, 2.0, 500.0);
        assert_eq!(rect.right - rect.left, (320 + 48) * 2);
        assert_eq!(rect.bottom, 2064 - 24 + 64);
    }
}
