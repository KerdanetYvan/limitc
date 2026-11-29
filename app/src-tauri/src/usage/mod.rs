//! Données d'usage : lecture des relevés du mod, agrégation, historique, envoi à l'UI (SPEC §4).
//!
//! Un fil d'exécution surveille `<LOCALAPPDATA>\LimitC\sessions`. À chaque changement, et au
//! plus tard toutes les 30 s, il relit les relevés, recalcule l'état et l'envoie à l'UI par
//! l'événement `usage://update` s'il a changé. L'UI lit l'état initial avec `get_usage`. La
//! webview n'a aucun accès direct au système de fichiers.

mod aggregate;
mod history;
mod reading;
mod scanner;

use std::collections::HashSet;
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use notify::{RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

pub use aggregate::UsageState;
use scanner::Scanner;

/// Événement envoyé à l'UI avec le nouvel état.
pub const UPDATE_EVENT: &str = "usage://update";

/// Relecture de secours, même sans notification du système de fichiers (SPEC §4.1). Elle sert
/// aussi à faire retomber à 0 % une fenêtre qui expire sans nouveau relevé.
const RESCAN_INTERVAL: Duration = Duration::from_secs(30);

/// Le mod réécrit son fichier en rafale : on attend la fin avant de relire.
const DEBOUNCE: Duration = Duration::from_millis(200);

/// Variable d'environnement qui remplace le dossier de données (mode démo, tests).
const DATA_DIR_ENV: &str = "LIMITC_DATA_DIR";

/// Dernier état calculé, lu par `get_usage`.
pub struct UsageStore(Mutex<UsageState>);

/// État actuel, demandé par l'UI à son chargement (et après chaque recréation de la fenêtre).
#[tauri::command]
pub fn get_usage(store: State<'_, UsageStore>) -> UsageState {
    store
        .0
        .lock()
        .map(|state| state.clone())
        .unwrap_or_default()
}

/// `<LOCALAPPDATA>\LimitC`, ou le dossier donné par `LIMITC_DATA_DIR`.
pub fn data_dir() -> Option<PathBuf> {
    if let Some(dir) = std::env::var_os(DATA_DIR_ENV) {
        return Some(PathBuf::from(dir));
    }
    std::env::var_os("LOCALAPPDATA").map(|base| PathBuf::from(base).join("LimitC"))
}

/// Enregistre l'état partagé, fait une première lecture (le démarrage en a besoin pour savoir
/// s'il faut afficher le premier lancement) puis démarre la surveillance. Une erreur ici laisse
/// le widget en attente sans empêcher l'app de démarrer.
pub fn start<R: Runtime>(app: &AppHandle<R>) -> UsageState {
    app.manage(UsageStore(Mutex::new(UsageState::default())));
    match spawn_watcher(app) {
        Ok(state) => state,
        Err(error) => {
            log::error!("surveillance des relevés impossible : {error}");
            UsageState::default()
        }
    }
}

fn spawn_watcher<R: Runtime>(app: &AppHandle<R>) -> Result<UsageState, Box<dyn Error>> {
    let dir = data_dir().ok_or("LOCALAPPDATA introuvable")?;
    let sessions = dir.join("sessions");
    fs::create_dir_all(&sessions)?;
    log::info!("relevés lus dans {}", sessions.display());

    let mut refresher = Refresher {
        scanner: Scanner::new(sessions.clone()),
        history_path: dir.join("history.json"),
        history: history::load(&dir.join("history.json")),
        logged_kinds: HashSet::new(),
    };
    let initial = refresher.refresh(app);

    let app = app.clone();
    thread::Builder::new()
        .name("usage".into())
        .spawn(move || run(&app, &sessions, refresher))?;
    Ok(initial)
}

fn run<R: Runtime>(app: &AppHandle<R>, sessions: &Path, mut refresher: Refresher) {
    let (sender, receiver) = mpsc::channel();
    let watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if event.is_ok() {
            let _ = sender.send(());
        }
    })
    .and_then(|mut watcher| {
        watcher.watch(sessions, RecursiveMode::NonRecursive)?;
        Ok(watcher)
    });
    // Sans surveillance, le récepteur est déconnecté et on retombe sur la relecture périodique.
    let _watcher = watcher
        .inspect_err(|error| log::warn!("surveillance du dossier impossible : {error}"))
        .ok();

    loop {
        match receiver.recv_timeout(RESCAN_INTERVAL) {
            Ok(()) => {
                thread::sleep(DEBOUNCE);
                while receiver.try_recv().is_ok() {}
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => thread::sleep(RESCAN_INTERVAL),
        }
        refresher.refresh(app);
    }
}

struct Refresher {
    scanner: Scanner,
    history_path: PathBuf,
    history: Vec<aggregate::HistorySample>,
    logged_kinds: HashSet<String>,
}

impl Refresher {
    /// Relit les relevés, met l'état à jour, l'envoie à l'UI s'il a changé et le renvoie.
    fn refresh<R: Runtime>(&mut self, app: &AppHandle<R>) -> UsageState {
        let now = SystemTime::now();
        let now_ms = now
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or_default();

        let readings = self.scanner.scan(now);
        let aggregate = aggregate::aggregate(&readings, now_ms);

        for kind in aggregate.unknown_kinds {
            if self.logged_kinds.insert(kind.clone()) {
                log::warn!("limite de type inconnu ignorée : {kind}");
            }
        }

        if history::record(&mut self.history, aggregate.weekly_sample, now_ms)
            && let Err(error) = history::save(&self.history_path, &self.history)
        {
            log::warn!("historique non enregistré : {error}");
        }

        let state = UsageState {
            history: self.history.clone(),
            ..aggregate.state
        };

        let store = app.state::<UsageStore>();
        let Ok(mut current) = store.0.lock() else {
            return state;
        };
        if *current != state {
            *current = state.clone();
            drop(current);
            if let Err(error) = app.emit(UPDATE_EVENT, &state) {
                log::warn!("état non envoyé à l'UI : {error}");
            }
        }
        state
    }
}
