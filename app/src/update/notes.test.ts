import { describe, expect, it } from "vitest";
import { plainNotes } from "./notes";

describe("plainNotes", () => {
  it("transforme la section du CHANGELOG en texte brut", () => {
    const markdown = [
      "### Added",
      "",
      "- **app:** Updates in one click (#11)",
      "- **flyout:** `Plugin` banner (#12)",
      "",
      "",
      "",
      "### Fixed",
      "",
      "- Something",
    ].join("\n");
    expect(plainNotes(markdown)).toBe(
      [
        "Added",
        "",
        "• app: Updates in one click (#11)",
        "• flyout: Plugin banner (#12)",
        "",
        "Fixed",
        "",
        "• Something",
      ].join("\n"),
    );
  });

  it("laisse un texte simple tel quel", () => {
    expect(plainNotes("Corrections diverses.")).toBe("Corrections diverses.");
  });
});
