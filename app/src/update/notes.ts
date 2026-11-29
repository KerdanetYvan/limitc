/**
 * Notes de version en texte brut (SPEC §14). `latest.json` reprend la section du CHANGELOG, en
 * Markdown : on retire les titres et le gras, et les listes deviennent des puces « • ».
 */
export function plainNotes(markdown: string): string {
  return markdown
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/^\s*[-*]\s+/, "• "),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
