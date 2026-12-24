//! Icône de saison (SPEC §6) : Halloween et Noël, l'icône classique le reste de l'année.
//!
//! L'icône de `limitc.exe` est fixée à la compilation. Ce module change donc ce que Windows laisse
//! modifier à une app installée pour l'utilisateur seul : ses raccourcis (menu Démarrer, bureau) et
//! son icône dans Paramètres → Applications.

#[cfg(windows)]
mod windows_shell;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Season {
    Classic,
    Halloween,
    Christmas,
}

/// Halloween du 15 octobre au 2 novembre, Noël du 1er décembre au 1er janvier, bornes comprises.
fn season(month: u16, day: u16) -> Season {
    match (month, day) {
        (10, 15..) | (11, ..=2) => Season::Halloween,
        (12, _) | (1, 1) => Season::Christmas,
        _ => Season::Classic,
    }
}

impl Season {
    /// Nom et contenu du fichier `.ico` ; rien pour l'icône classique, qui est celle de l'exe.
    fn ico(self) -> Option<(&'static str, &'static [u8])> {
        match self {
            Season::Classic => None,
            Season::Halloween => Some(("halloween.ico", include_bytes!("../icons/halloween.ico"))),
            Season::Christmas => Some(("noel.ico", include_bytes!("../icons/noel.ico"))),
        }
    }
}

/// Met l'icône à jour au démarrage puis toutes les heures, pour suivre les changements de date.
///
/// Jamais en développement : seule l'app installée a des raccourcis à modifier.
pub fn start() {
    #[cfg(windows)]
    if !cfg!(debug_assertions) {
        std::thread::spawn(windows_shell::run);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn halloween_du_15_octobre_au_2_novembre() {
        assert_eq!(season(10, 14), Season::Classic);
        assert_eq!(season(10, 15), Season::Halloween);
        assert_eq!(season(10, 31), Season::Halloween);
        assert_eq!(season(11, 2), Season::Halloween);
        assert_eq!(season(11, 3), Season::Classic);
    }

    #[test]
    fn noel_du_1er_decembre_au_1er_janvier() {
        assert_eq!(season(11, 30), Season::Classic);
        assert_eq!(season(12, 1), Season::Christmas);
        assert_eq!(season(12, 31), Season::Christmas);
        assert_eq!(season(1, 1), Season::Christmas);
        assert_eq!(season(1, 2), Season::Classic);
    }

    #[test]
    fn le_reste_de_l_annee_est_classique() {
        assert_eq!(season(6, 15), Season::Classic);
        assert_eq!(season(2, 1), Season::Classic);
    }
}
