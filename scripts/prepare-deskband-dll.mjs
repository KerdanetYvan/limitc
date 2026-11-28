// Copie deskband11lib.dll dans app/src-tauri/resources/ avant la construction de l'installeur.
//
// La DLL est livrée dans les sources de la crate `deskband11lib` (bin/<arch>/). Son script de
// build la recopie à côté de l'exécutable, mais pas toujours au bon endroit (Cargo récent :
// https://github.com/airtaxi/Deskband11Lib/issues/2) et pas du tout quand le cache de la CI
// évite de le relancer. On la prend donc directement dans les sources, à la version verrouillée
// par Cargo.lock.
//
// Usage : node scripts/prepare-deskband-dll.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tauriDir = join(root, "app", "src-tauri");
const arch = { x64: "win-x64", arm64: "win-arm64" }[process.arch];
if (!arch)
  throw new Error(`Architecture non prise en charge : ${process.arch}`);
const target =
  arch === "win-x64" ? "x86_64-pc-windows-msvc" : "aarch64-pc-windows-msvc";

const metadata = JSON.parse(
  execFileSync(
    "cargo",
    [
      "metadata",
      "--format-version",
      "1",
      "--locked",
      "--manifest-path",
      join(tauriDir, "Cargo.toml"),
      "--filter-platform",
      target,
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  ),
);

const crate = metadata.packages.find((p) => p.name === "deskband11lib");
if (!crate)
  throw new Error(
    "La crate deskband11lib est introuvable dans les dépendances.",
  );

const source = join(
  dirname(crate.manifest_path),
  "bin",
  arch,
  "deskband11lib.dll",
);
if (!existsSync(source)) throw new Error(`DLL introuvable : ${source}`);

const destination = join(tauriDir, "resources", "deskband11lib.dll");
mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
console.log(
  `deskband11lib ${crate.version} (${arch}) → app/src-tauri/resources/deskband11lib.dll`,
);
