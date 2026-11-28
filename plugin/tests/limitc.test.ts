import { expect, test } from "claude-code/testing";
import {
  PLUGIN_VERSION,
  SCHEMA,
  safeFileName,
  toReading,
} from "../hooks/register.js";

const LOCALAPPDATA = "C:\\Users\\test\\AppData\\Local";
const SESSION = "0b9e5a4c-1f2d-4e3a-9c8b-7a6d5e4f3a2b";
const READING_PATH = `${LOCALAPPDATA}\\LimitC\\sessions\\${SESSION}.json`;

const RATE_LIMITS = [
  { kind: "five_hour", percentUsed: 42, resetsAt: "2026-11-28T15:00:00Z" },
  { kind: "seven_day", percentUsed: 68.5, resetsAt: "2026-12-01T09:00:00Z" },
];
const CONTEXT = { percent: 62, tokens: 124000, window: 200000 };

type Write = { path: string; text: string };
type Hooks = {
  localAppData?: string;
  failWrites?: boolean;
  /** Identifiants renvoyés successivement par `$.session.id()` (le dernier est gardé). */
  sessionIds?: string[];
};

/** Ce que le moteur répondrait : chaque hook du test tient la place du moteur. */
function engine(
  on: any,
  {
    localAppData = LOCALAPPDATA,
    failWrites = false,
    sessionIds = [SESSION],
  }: Hooks = {},
) {
  const ids = [...sessionIds];
  const writes: Write[] = [];
  on("env.get", (_: unknown, e: { name: string }) => ({
    value: e.name === "LOCALAPPDATA" ? localAppData : undefined,
  }));
  on("fs.write", (_: unknown, e: Write) => {
    if (failWrites) throw new Error("disque plein");
    writes.push({ path: e.path, text: e.text });
    return { value: undefined };
  });
  on("session.id", () => ({
    value: ids.length > 1 ? ids.shift() : ids[0],
  }));
  on("session.model", () => ({ value: "claude-opus-5-5" }));
  on("clock.now", () => ({ value: 1_796_000_000_000 }));
  on("session.usage", () => ({
    value: { startedAt: 0, context: CONTEXT, rateLimits: RATE_LIMITS },
  }));
  on("session.start", (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }));
  on("session.measure", (_: unknown, e: { changed: string[] }) => ({
    changed: e.changed,
  }));
  on("session.end", (_: unknown, e: { sessionId: string }) => ({
    sessionId: e.sessionId,
  }));
  return writes;
}

const measure = ($: any) =>
  $.session.measure({
    context: CONTEXT,
    rateLimits: RATE_LIMITS,
    changed: ["context", "rateLimits"],
  });

const readingsIn = (writes: Write[]) =>
  writes.filter((w) => w.path === READING_PATH).map((w) => JSON.parse(w.text));

test("une mesure écrit le relevé de la session au format du contrat", async ($, on) => {
  const writes = engine(on);
  await measure($);

  const [reading] = readingsIn(writes);
  expect(reading).toEqual({
    schema: SCHEMA,
    pluginVersion: PLUGIN_VERSION,
    sessionId: SESSION,
    status: "active",
    measuredAt: 1_796_000_000_000,
    model: "claude-opus-5-5",
    context: CONTEXT,
    rateLimits: RATE_LIMITS,
  });
});

test("le démarrage de session écrit un relevé depuis usage()", async ($, on) => {
  const writes = engine(on);
  await $.session.start({
    cwd: "C:\\projet",
    surface: "terminal",
    isInteractive: true,
  });

  const [reading] = readingsIn(writes);
  expect(reading?.rateLimits).toEqual(RATE_LIMITS);
  expect(reading?.status).toBe("active");
});

test("la fin de session réécrit le relevé en « ended », en une seule écriture", async ($, on) => {
  const writes = engine(on);
  await measure($);
  const before = writes.length;

  await $.session.end({
    reason: "prompt_input_exit",
    sessionId: SESSION,
    resume: { id: SESSION },
  });

  expect(writes.length).toBe(before + 1);
  expect(readingsIn(writes).at(-1)?.status).toBe("ended");
});

test("sans LOCALAPPDATA, le mod n'écrit rien", async ($, on) => {
  const writes = engine(on, { localAppData: "" });
  await measure($);
  expect(writes).toEqual([]);
});

test("une écriture qui échoue ne gêne pas la session", async ($, on) => {
  engine(on, { failWrites: true });
  const result = await measure($);
  expect(result).toEqual({ changed: ["context", "rateLimits"] });
});

test("le mod n'écrit que le relevé de la session, rien d'autre", async ($, on) => {
  const writes = engine(on);
  await $.session.start({
    cwd: "C:\\projet",
    surface: "terminal",
    isInteractive: true,
  });
  await measure($);
  await $.session.end({
    reason: "prompt_input_exit",
    sessionId: SESSION,
    resume: { id: SESSION },
  });

  expect([...new Set(writes.map((w) => w.path))]).toEqual([READING_PATH]);
});

test("après /clear, les mesures vont dans le fichier de la nouvelle session", async ($, on) => {
  const writes = engine(on, { sessionIds: [SESSION, "nouvelle-session"] });
  await measure($);
  await measure($);

  expect(writes.map((w) => w.path)).toEqual([
    READING_PATH,
    `${LOCALAPPDATA}\\LimitC\\sessions\\nouvelle-session.json`,
  ]);
});

test("toReading ne recopie que les champs du contrat", () => {
  const reading = toReading("s", "m", 1, {
    context: { ...CONTEXT, breakdown: {} } as any,
    rateLimits: [{ ...RATE_LIMITS[0]!, extra: true } as any],
  });
  expect(Object.keys(reading.context).sort()).toEqual([
    "percent",
    "tokens",
    "window",
  ]);
  expect(Object.keys(reading.rateLimits[0]!).sort()).toEqual([
    "kind",
    "percentUsed",
    "resetsAt",
  ]);
});

test("safeFileName neutralise les caractères dangereux", () => {
  expect(safeFileName("../../evil")).toBe("______evil");
  expect(safeFileName(SESSION)).toBe(SESSION);
});
