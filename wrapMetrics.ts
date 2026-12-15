export function faceMatches(
  family: string,
  weight: string,
  expected: string,
  w: number,
) {
  const values = weight
    .split(/\s+/)
    .map((n) => (n === "normal" ? 400 : n === "bold" ? 700 : Number(n)));
  return (
    family.replace(/^"|"$/g, "") === expected.replace(/^"|"$/g, "") &&
    values[0] <= w &&
    w <= values[values.length - 1]
  );
}
export function metrics(height: number, lineHeight: number, overflow: number) {
  if (!height || !lineHeight || !Number.isFinite(height / lineHeight))
    throw Error("layout");
  return {
    lines: Math.max(1, Math.round(height / lineHeight)),
    overflow: overflow > 0.5 ? Math.ceil(overflow) : 0,
  };
}
export function measureBlock(block: HTMLElement) {
  const box = block.getBoundingClientRect();
  // Hanging spaces in pre-wrap can extend a Range without widening the CSS scroll area.
  const extra = block.scrollWidth - block.clientWidth;
  return metrics(
    box.height,
    parseFloat(getComputedStyle(block).lineHeight),
    extra,
  );
}
