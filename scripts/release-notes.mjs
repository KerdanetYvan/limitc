// Affiche les notes d'une version, tirées de CHANGELOG.md (section « ## [X.Y.Z] »).
// Elles servent de description à la release et de notes dans latest.json (SPEC §14).
//
// Usage : node scripts/release-notes.mjs vX.Y.Z
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const version = process.argv[2]?.replace(/^v/, "");
if (!version) {
  console.error("Usage : node scripts/release-notes.mjs vX.Y.Z");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lines = readFileSync(join(root, "CHANGELOG.md"), "utf8").split(/\r?\n/);
const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
if (start === -1) {
  console.error(`Version ${version} absente de CHANGELOG.md.`);
  process.exit(1);
}
const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
const notes = lines
  .slice(start + 1, end === -1 ? undefined : end)
  .join("\n")
  .trim();
if (!notes) {
  console.error(`Notes vides pour la version ${version}.`);
  process.exit(1);
}
console.log(notes);
