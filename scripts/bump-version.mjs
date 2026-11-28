// Monte la version partout d'un coup.
// Usage : node scripts/bump-version.mjs 0.1.0
import { LOCATIONS, SEMVER } from "./versions.mjs";

const next = process.argv[2]?.replace(/^v/, "");
if (!next || !SEMVER.test(next)) {
  console.error("Usage : node scripts/bump-version.mjs X.Y.Z");
  process.exit(1);
}
for (const l of LOCATIONS) {
  l.write(next);
  console.log(`${next}  ${l.file}`);
}
