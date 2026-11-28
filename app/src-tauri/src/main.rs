// Empêche l'ouverture d'une console noire à côté de l'app en version release. Ne pas retirer.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    limitc_lib::run()
}
