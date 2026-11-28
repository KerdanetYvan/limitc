// Vérifie que tous les numéros de version concordent.
// Usage : node scripts/check-versions.mjs [vX.Y.Z]   (le tag optionnel doit aussi correspondre)
import { LOCATIONS } from "./versions.mjs";

const found = LOCATIONS.map((l) => ({ file: l.file, version: l.read() }));
const expected = process.argv[2]?.replace(/^v/, "") ?? found[0].version;
const wrong = found.filter((f) => f.version !== expected);

for (const f of found)
  console.log(
    `${f.version === expected ? "ok " : "KO "} ${f.version ?? "?"}  ${f.file}`,
  );
if (wrong.length > 0) {
  console.error(`\nVersions incohérentes : attendu ${expected}.`);
  process.exit(1);
}
console.log(`\nToutes les versions valent ${expected}.`);
