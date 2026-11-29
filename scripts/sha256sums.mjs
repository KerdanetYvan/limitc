// Calcule les sommes SHA-256 des fichiers d'une release (SPEC §13).
//
// Usage : node scripts/sha256sums.mjs <sortie> <fichier>...
// Écrit « <somme>  <nom> » par ligne, le format lu par `sha256sum -c`.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const [output, ...files] = process.argv.slice(2);
if (!output || files.length === 0) {
  console.error("Usage : node scripts/sha256sums.mjs <sortie> <fichier>...");
  process.exit(1);
}

const lines = files.map((file) => {
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  return `${hash}  ${basename(file)}`;
});
writeFileSync(output, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
