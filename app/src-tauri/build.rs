use std::env;
use std::fs;
use std::path::PathBuf;

fn main() {
    copy_deskband_library();
    tauri_build::build()
}

/// `deskband11lib` copie sa DLL trois niveaux au-dessus de son `OUT_DIR`, ce qui visait
/// `target/<profil>/`. Depuis la nouvelle organisation du dossier de build de Cargo
/// (`target/<profil>/build/<paquet>/<hash>/out`), elle atterrit dans `target/<profil>/build/`.
/// On la remet à côté de l'exécutable, là où Windows la cherche et où l'installeur la prend.
fn copy_deskband_library() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("Cargo définit OUT_DIR"));
    let Some(profile_dir) = out_dir
        .ancestors()
        .find(|dir| dir.file_name().is_some_and(|name| name == "build"))
        .and_then(|build_dir| build_dir.parent())
    else {
        return;
    };
    let source = profile_dir.join("build").join("deskband11lib.dll");
    let destination = profile_dir.join("deskband11lib.dll");
    println!("cargo:rerun-if-changed={}", source.display());
    if source.is_file()
        && let Err(error) = fs::copy(&source, &destination)
    {
        println!("cargo:warning=Copie de deskband11lib.dll impossible : {error}");
    }
}
