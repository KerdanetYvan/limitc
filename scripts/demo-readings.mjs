// Mode démo (SPEC §10) : écrit des relevés fictifs que l'app lit à la place des vrais.
//
// Usage :
//   node scripts/demo-readings.mjs <dossier> [scénario]
//   puis lancer l'app avec LIMITC_DATA_DIR=<dossier>, par exemple depuis app/ :
//   PowerShell : $env:LIMITC_DATA_DIR = "<dossier>"; pnpm tauri dev
//
// Scénarios : normal (défaut), session-epuisee, hebdo-epuisee, expiree, attente.
// Relancer le script avec un autre scénario met le widget à jour en direct.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const [dir, scenario = "normal"] = process.argv.slice(2);
if (!dir) {
  console.error("Usage : node scripts/demo-readings.mjs <dossier> [scénario]");
  process.exit(1);
}

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const sessionReset = now + 2 * HOUR + 14 * MINUTE;
const weeklyReset = now + 3 * DAY;

/** Relevés par scénario : [identifiant, statut, minutes écoulées, session %, hebdo %]. */
const SCENARIOS = {
  normal: [
    ["demo-terminal", "active", 1, 42, 68],
    ["demo-ancienne", "ended", 90, 30, 61],
  ],
  "session-epuisee": [["demo-terminal", "active", 1, 100, 68]],
  "hebdo-epuisee": [["demo-terminal", "active", 1, 42, 100]],
  expiree: [["demo-ancienne", "ended", 6 * 60, 80, 70]],
  attente: [],
};

const rows = SCENARIOS[scenario];
if (!rows) {
  console.error(
    `Scénario inconnu : ${scenario}. Choix : ${Object.keys(SCENARIOS).join(", ")}`,
  );
  process.exit(1);
}

// Le script vide le dossier : il refuse celui des vrais relevés.
const realDir =
  process.env.LOCALAPPDATA && resolve(process.env.LOCALAPPDATA, "LimitC");
if (realDir && resolve(dir).toLowerCase() === realDir.toLowerCase()) {
  console.error(
    "Refusé : c'est le dossier des vrais relevés. Choisis un autre dossier.",
  );
  process.exit(1);
}

const sessions = join(dir, "sessions");
mkdirSync(sessions, { recursive: true });
for (const file of readdirSync(sessions)) rmSync(join(sessions, file));

for (const [id, status, minutesAgo, sessionPercent, weeklyPercent] of rows) {
  const measuredAt = now - minutesAgo * MINUTE;
  // Scénario « expiree » : les fenêtres sont passées, le widget doit retomber à 0 %.
  const shift = scenario === "expiree" ? -(5 * HOUR + 3 * DAY) : 0;
  const reading = {
    schema: 1,
    pluginVersion: "0.0.0",
    sessionId: id,
    status,
    measuredAt,
    model: "claude-opus-5-5",
    context: { percent: 62, tokens: 124000, window: 200000 },
    rateLimits: [
      {
        kind: "five_hour",
        percentUsed: sessionPercent,
        resetsAt: iso(sessionReset + shift),
      },
      {
        kind: "seven_day",
        percentUsed: weeklyPercent,
        resetsAt: iso(weeklyReset + shift),
      },
    ],
  };
  writeFileSync(join(sessions, `${id}.json`), JSON.stringify(reading, null, 2));
}

console.log(
  `${rows.length} relevé(s) « ${scenario} » écrit(s) dans ${sessions}`,
);
