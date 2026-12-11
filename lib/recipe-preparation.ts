export type PreparationBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] };

export function parsePreparation(text: string): PreparationBlock[] {
  const blocks: PreparationBlock[] = [];
  for (const part of text.trim().split(/\n\s*\n+/)) {
    const lines = part.split("\n").map(line => line.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.length === 1 && /^#{1,2}\s+/.test(lines[0])) {
      blocks.push({ type: "heading", text: lines[0].replace(/^#{1,2}\s+/, "") });
      continue;
    }
    if (lines.every(line => /^(?:\d+[.)]|[-*])\s+/.test(line))) {
      const ordered = /^\d+[.)]\s+/.test(lines[0]);
      blocks.push({ type: "list", ordered, items: lines.map(line => line.replace(/^(?:\d+[.)]|[-*])\s+/, "")) });
      continue;
    }
    blocks.push({ type: "paragraph", text: lines.join(" ") });
  }
  return blocks;
}

export function isStructuredPreparation(text: string) {
  return text.includes("\n") || /^\s*#{1,2}\s+|^\s*(?:\d+[.)]|[-*])\s+/m.test(text);
}
