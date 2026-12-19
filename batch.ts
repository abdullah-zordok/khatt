import { frequencies, type GlyphMap } from "./coverage.ts";

export const widths = [112, 160, 216] as const;
export const padding = 16;
export const fontSize = 16;
export const maxRows = 40;
export const maxLength = 100;

export function parseLines(raw: string) {
  const rows = raw
    .split("\n")
    .map((text, index) => ({ text, index }))
    .filter((r) => r.text.trim());
  if (rows.length > maxRows) return { rows: [], issue: "count" } as const;
  if (rows.some((r) => Array.from(r.text).length > maxLength))
    return { rows: [], issue: "length" } as const;
  return { rows, issue: null } as const;
}

export function measureLabel(
  text: string,
  glyphs: GlyphMap,
  measure: () => number,
) {
  const chars = frequencies(text);
  const missing = chars.filter((c) => !glyphs.has(c.point)).map((c) => c.code);
  if (!chars.length || missing.length)
    return { missing, width: null, overflows: null };
  const width = measure();
  if (!Number.isFinite(width) || width <= 0)
    return { missing, width: null, overflows: null };
  return {
    missing,
    width,
    overflows: widths.map((w) =>
      Math.max(0, Math.ceil(width + 2 * padding - w)),
    ),
  };
}
export type Measurement = ReturnType<typeof measureLabel>;
export function problem(m: Measurement) {
  return !m.overflows || m.overflows.some((n) => n > 0);
}
export function lineRange(raw: string, index: number) {
  const lines = raw.split("\n");
  const start = lines
    .slice(0, index)
    .reduce((n, line) => n + line.length + 1, 0);
  return [start, start + lines[index].length] as const;
}
