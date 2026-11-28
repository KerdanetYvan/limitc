// Emplacements du numéro de version unique de LimitC (SPEC §13).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const path = (p) => join(root, p);

const jsonVersion = (file) => ({
  file,
  read: () => JSON.parse(readFileSync(path(file), "utf8")).version,
  write: (v) => {
    const text = readFileSync(path(file), "utf8");
    writeFileSync(
      path(file),
      text.replace(/("version"\s*:\s*")[^"]+(")/, `$1${v}$2`),
    );
  },
});

const regexVersion = (file, pattern) => ({
  file,
  read: () => readFileSync(path(file), "utf8").match(pattern)?.[2],
  write: (v) => {
    const text = readFileSync(path(file), "utf8");
    if (!pattern.test(text))
      throw new Error(`Version introuvable dans ${file}`);
    writeFileSync(path(file), text.replace(pattern, `$1${v}$3`));
  },
});

export const LOCATIONS = [
  jsonVersion("app/package.json"),
  jsonVersion("app/src-tauri/tauri.conf.json"),
  jsonVersion("plugin/.claude-plugin/plugin.json"),
  regexVersion(
    "app/src-tauri/Cargo.toml",
    /(\[package\][^[]*?\nversion = ")([^"]+)(")/,
  ),
  regexVersion(
    "app/src-tauri/Cargo.lock",
    /(\nname = "limitc"\nversion = ")([^"]+)(")/,
  ),
  regexVersion(
    "plugin/hooks/register.js",
    /(export const PLUGIN_VERSION = ")([^"]+)(")/,
  ),
];

export const SEMVER = /^\d+\.\d+\.\d+$/;
