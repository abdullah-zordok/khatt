import { measureBlock } from "./wrapMetrics.ts";
type Segment = { left: number; right: number; top: number; bottom: number };
export function lineWidths(
  segments: Segment[],
  top: number,
  height: number,
  count: number,
) {
  const bounds = Array.from({ length: count }, () => ({
    left: Infinity,
    right: -Infinity,
  }));
  for (const r of segments) {
    const i = Math.floor(((r.top + r.bottom) / 2 - top) / height);
    if (!bounds[i] || !Number.isFinite(r.left + r.right) || r.right < r.left)
      return null;
    const b = bounds[i];
    b.left = Math.min(b.left, r.left);
    b.right = Math.max(b.right, r.right);
  }
  const widths = bounds.map((b) => Math.max(0, b.right - b.left));
  if (!widths.some(Boolean)) return null;
  return {
    widths,
    last: widths[count - 1],
    spread: Math.max(...widths) - Math.min(...widths),
  };
}
export function readLines(el: HTMLElement) {
  const box = measureBlock(el);
  const base = el.getBoundingClientRect();
  const text = el.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return { ...box, stats: null };
  // Read ranges on intact text, excluding hanging whitespace at the line edges.
  const range = document.createRange(),
    segments: DOMRect[] = [];
  for (const match of (text.textContent ?? "").matchAll(/\S+/gu)) {
    range.setStart(text, match.index);
    range.setEnd(text, match.index + match[0].length);
    segments.push(...Array.from(range.getClientRects()));
  }
  return {
    ...box,
    stats: lineWidths(segments, base.top, base.height / box.lines, box.lines),
  };
}
export function sameWidths(a: number[], b: number[]) {
  return (
    a.length === b.length &&
    a.every((v, i) => Math.round(v) === Math.round(b[i]))
  );
}
