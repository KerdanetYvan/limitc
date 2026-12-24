//! Écriture de l'icône de saison dans les raccourcis et le registre.
//!
//! Seul ce qui pointe vers l'exécutable en cours est modifié : une copie lancée ailleurs ne touche
//! pas à l'app installée.

use std::ffi::OsString;
use std::fs;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
    CoTaskMemFree, IPersistFile, STGM_READWRITE,
};
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::Win32::UI::Shell::{
    FOLDERID_Desktop, FOLDERID_Programs, IShellLinkW, KF_FLAG_DEFAULT, SHCNE_ASSOCCHANGED,
    SHCNF_IDLIST, SHChangeNotify, SHGetKnownFolderPath, ShellLink,
};
use windows::core::{GUID, Interface, PCWSTR};

use super::{Season, season};
use crate::usage;

const SHORTCUT_NAME: &str = "LimitC.lnk";
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\LimitC";
const CHECK_INTERVAL: Duration = Duration::from_secs(60 * 60);

pub fn run() {
    // SAFETY : initialisation de COM pour ce seul thread, qui vit aussi longtemps que l'app.
    if let Err(error) = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.ok() {
        log::warn!("icône de saison indisponible : {error}");
        return;
    }
    let mut applied = None;
    loop {
        // SAFETY : fonction sans paramètre qui renvoie la date locale.
        let now = unsafe { GetLocalTime() };
        let current = season(now.wMonth, now.wDay);
        if applied != Some(current) {
            match apply(current) {
                Ok(()) => applied = Some(current),
                Err(error) => log::warn!("icône de saison non appliquée : {error}"),
            }
        }
        thread::sleep(CHECK_INTERVAL);
    }
}

fn apply(current: Season) -> Result<(), Box<dyn std::error::Error>> {
    let exe = std::env::current_exe()?;
    // L'icône classique est celle de l'exécutable lui-même.
    let icon = match current.ico() {
        None => exe.clone(),
        Some((name, bytes)) => {
            let dir = usage::data_dir()
                .ok_or("dossier de données introuvable")?
                .join("icons");
            let path = dir.join(name);
            if fs::read(&path).ok().as_deref() != Some(bytes) {
                fs::create_dir_all(&dir)?;
                fs::write(&path, bytes)?;
            }
            path
        }
    };

    let mut changed = false;
    for folder in [&FOLDERID_Programs, &FOLDERID_Desktop] {
        let shortcut = known_folder(folder)?.join(SHORTCUT_NAME);
        if shortcut.is_file() {
            changed |= set_shortcut_icon(&shortcut, &exe, &icon)?;
        }
    }
    changed |= set_uninstall_icon(&exe, &icon)?;

    if changed {
        log::info!("icône de saison appliquée : {current:?}");
        // SAFETY : notification sans pointeur, qui fait relire les icônes à l'Explorateur.
        unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None) };
    }
    Ok(())
}

fn known_folder(id: &GUID) -> Result<PathBuf, windows::core::Error> {
    // SAFETY : la chaîne renvoyée est copiée puis libérée avec l'allocateur COM, comme demandé.
    unsafe {
        let path = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None)?;
        let folder = PathBuf::from(OsString::from_wide(path.as_wide()));
        CoTaskMemFree(Some(path.0.cast()));
        Ok(folder)
    }
}

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

fn from_wide(buffer: &[u16]) -> PathBuf {
    let length = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    PathBuf::from(OsString::from_wide(&buffer[..length]))
}

/// Les chemins Windows ne tiennent pas compte de la casse.
fn same_path(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}

/// Change l'icône d'un raccourci qui pointe vers `exe`. Renvoie `true` s'il a été réécrit.
fn set_shortcut_icon(
    shortcut: &Path,
    exe: &Path,
    icon: &Path,
) -> Result<bool, windows::core::Error> {
    // SAFETY : COM est initialisé sur ce thread ; les tampons et les chaînes terminées par zéro
    // restent valides pendant chaque appel.
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let file: IPersistFile = link.cast()?;
        let shortcut = wide(shortcut);
        file.Load(PCWSTR(shortcut.as_ptr()), STGM_READWRITE)?;

        let mut target = [0u16; 1024];
        link.GetPath(&mut target, std::ptr::null_mut(), 0)?;
        if !same_path(&from_wide(&target), exe) {
            return Ok(false);
        }
        let mut current = [0u16; 1024];
        let mut index = 0;
        link.GetIconLocation(&mut current, &mut index)?;
        if same_path(&from_wide(&current), icon) && index == 0 {
            return Ok(false);
        }

        let icon = wide(icon);
        link.SetIconLocation(PCWSTR(icon.as_ptr()), 0)?;
        file.Save(PCWSTR(shortcut.as_ptr()), true)?;
        Ok(true)
    }
}

/// Change l'icône de la liste des applications, si elle concerne bien cette installation.
fn set_uninstall_icon(exe: &Path, icon: &Path) -> Result<bool, Box<dyn std::error::Error>> {
    let Ok(key) = windows_registry::CURRENT_USER
        .options()
        .read()
        .write()
        .open(UNINSTALL_KEY)
    else {
        return Ok(false);
    };
    // L'installeur écrit le dossier entre guillemets.
    let location = key.get_string("InstallLocation")?;
    let installed = exe
        .parent()
        .is_some_and(|dir| same_path(Path::new(location.trim_matches('"')), dir));
    let value = format!("\"{}\"", icon.display());
    if !installed || key.get_string("DisplayIcon").is_ok_and(|old| old == value) {
        return Ok(false);
    }
    key.set_string("DisplayIcon", &value)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_shortcut(shortcut: &Path, target: &Path) -> windows::core::Result<()> {
        // SAFETY : comme dans `set_shortcut_icon`.
        unsafe {
            let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
            let target = wide(target);
            link.SetPath(PCWSTR(target.as_ptr()))?;
            let shortcut = wide(shortcut);
            link.cast::<IPersistFile>()?
                .Save(PCWSTR(shortcut.as_ptr()), true)
        }
    }

    #[test]
    fn change_l_icone_des_seuls_raccourcis_vers_l_app() {
        // SAFETY : initialisation de COM pour le thread du test.
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }
            .ok()
            .unwrap();
        let dir = tempfile::tempdir().unwrap();
        let exe = std::env::current_exe().unwrap();
        let icon = dir.path().join("noel.ico");
        fs::write(&icon, include_bytes!("../../icons/noel.ico")).unwrap();
        let shortcut = dir.path().join(SHORTCUT_NAME);
        create_shortcut(&shortcut, &exe).unwrap();

        // Change une fois, puis plus rien à faire, puis retour à l'icône classique.
        assert!(set_shortcut_icon(&shortcut, &exe, &icon).unwrap());
        assert!(!set_shortcut_icon(&shortcut, &exe, &icon).unwrap());
        assert!(set_shortcut_icon(&shortcut, &exe, &exe).unwrap());

        // Un raccourci vers un autre programme reste intact.
        let other = dir.path().join("autre.exe");
        fs::write(&other, b"").unwrap();
        create_shortcut(&shortcut, &other).unwrap();
        assert!(!set_shortcut_icon(&shortcut, &exe, &icon).unwrap());
    }
}
