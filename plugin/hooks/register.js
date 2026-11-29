// Mod LimitC : écrit les limites d'utilisation de la session dans un fichier local que lit
// l'app LimitC (SPEC §3). Aucune interface, aucun contenu de conversation, aucun réseau.

/** Égale à la version de `plugin.json` (vérifié par scripts/check-versions.mjs). */
export const PLUGIN_VERSION = "0.0.3";

/** Version du format des relevés. N'évolue que par ajout (SPEC §13). */
export const SCHEMA = 1;

/**
 * Relevé écrit pour l'app. `model`, `context` et `rateLimits` sont recopiés tels que reçus :
 * la normalisation se fait côté Rust.
 *
 * @typedef {{
 *   schema: number,
 *   pluginVersion: string,
 *   sessionId: string,
 *   status: "active" | "ended",
 *   measuredAt: number,
 *   model: string,
 *   context: { percent?: number, tokens?: number, window: number },
 *   rateLimits: { kind: string, percentUsed: number, resetsAt?: string }[],
 * }} Reading
 */

/** Rend un identifiant de session sûr comme nom de fichier. */
export const safeFileName = (/** @type {string} */ id) =>
  id.replace(/[^A-Za-z0-9_-]/g, "_");

/**
 * Chemin Windows du relevé d'une session : `<base>\LimitC\sessions\<sessionId>.json`.
 *
 * @param {string} base `LOCALAPPDATA`
 * @param {string} sessionId
 */
export const readingPath = (base, sessionId) =>
  [base, "LimitC", "sessions", `${safeFileName(sessionId)}.json`].join("\\");

/**
 * @param {string} sessionId
 * @param {string} model
 * @param {number} measuredAt
 * @param {{ context: Reading["context"], rateLimits: Reading["rateLimits"] }} usage
 * @returns {Reading}
 */
export const toReading = (sessionId, model, measuredAt, usage) => ({
  schema: SCHEMA,
  pluginVersion: PLUGIN_VERSION,
  sessionId,
  status: "active",
  measuredAt,
  model,
  context: {
    percent: usage.context.percent,
    tokens: usage.context.tokens,
    window: usage.context.window,
  },
  rateLimits: usage.rateLimits.map(({ kind, percentUsed, resetsAt }) => ({
    kind,
    percentUsed,
    resetsAt,
  })),
});

/**
 * État du mod pendant la vie du module (il repart de zéro à chaque rechargement).
 *
 * @typedef {{ lastReading?: Reading }} ModState
 */

/**
 * Écrit le relevé de la session en cours. Ne lève jamais : une erreur du mod ne doit pas
 * gêner la session.
 *
 * L'identifiant est relu à chaque fois : après `/clear`, la session en change sans que
 * `session.start` soit relancé.
 *
 * @param {import('claude-code').EngineInterface} $
 * @param {ModState} state
 * @param {{ context: Reading["context"], rateLimits: Reading["rateLimits"] }} usage
 */
async function record($, state, usage) {
  try {
    const base = await $.env.get("LOCALAPPDATA");
    if (!base) return;
    const sessionId = await $.session.id();
    const model = await $.session.model();
    const measuredAt = await $.clock.now();
    const reading = toReading(sessionId, model, measuredAt, usage);
    await $.fs.write(
      readingPath(base, sessionId),
      JSON.stringify(reading, null, 2),
    );
    state.lastReading = reading;
  } catch {
    // Silencieux par conception (SPEC §3).
  }
}

/**
 * Réécrit le dernier relevé de la session avec `status: "ended"`, en une seule écriture.
 *
 * @param {import('claude-code').EngineInterface} $
 * @param {ModState} state
 * @param {string} sessionId
 */
async function markEnded($, state, sessionId) {
  try {
    const base = await $.env.get("LOCALAPPDATA");
    const last = state.lastReading;
    if (!base || !last || last.sessionId !== sessionId) return;
    const ended = { ...last, status: "ended", measuredAt: await $.clock.now() };
    await $.fs.write(
      readingPath(base, sessionId),
      JSON.stringify(ended, null, 2),
    );
  } catch {
    // Silencieux par conception.
  }
}

/**
 * @param {import('claude-code').EngineInterface} $
 */
async function currentUsage($) {
  try {
    return await $.session.usage();
  } catch {
    return { context: { window: 0 }, rateLimits: [] };
  }
}

/** @type {import('claude-code').Register} */
export const register = (on) => {
  /** @type {ModState} */
  const state = {};

  // Au démarrage, `usage()` n'a souvent encore aucune limite : la première mesure suit.
  on("session.start", async ($, e, next) => {
    const usage = await currentUsage($);
    await record($, state, {
      context: usage.context,
      rateLimits: usage.rateLimits,
    });
    return next(e);
  });

  // Après chaque réponse, et quand une limite bouge d'un point. Les chiffres sont dans `e`.
  on("session.measure", async ($, e, next) => {
    await record($, state, { context: e.context, rateLimits: e.rateLimits });
    return next(e);
  });

  // Budget court : une seule écriture, le dernier relevé marqué « ended ».
  on("session.end", async ($, e, next) => {
    await markEnded($, state, e.sessionId);
    return next(e);
  });
};
