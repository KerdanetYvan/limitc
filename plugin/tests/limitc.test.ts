import { expect, test } from "claude-code/testing";
import { PLUGIN_VERSION, register } from "../hooks/register.js";

// La correspondance avec plugin.json est vérifiée par scripts/check-versions.mjs.
test("le module exporte register et une version SemVer", () => {
  expect(typeof register).toBe("function");
  expect(PLUGIN_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
});
