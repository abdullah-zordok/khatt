import { builtins, fonts, local, variable, weight } from "./domain.ts";

// Count scalar values without normalizing composed letters or stripping vowel marks.
export function frequencies(text: string) {
  const counts = new Map<number, number>();
  for (const char of text) {
    if (
      /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(
        char,
      )
    )
      continue;
    const point = char.codePointAt(0)!;
    counts.set(point, (counts.get(point) ?? 0) + 1);
  }
  return [...counts].map(([point, count]) => ({
    point,
    count,
    char: String.fromCodePoint(point),
    code: "U+" + point.toString(16).toUpperCase().padStart(4, "0"),
  }));
}
export function mapKey(font: number, w: number) {
  const f = fonts[font];
  return local(font)
    ? f.id
    : f.id + "-" + (variable(font) ? "wght" : weight(font, w));
}
export type GlyphMap = ReadonlySet<number>;
export type Catalog = Map<string, GlyphMap>;
export function analyze(
  text: string,
  font: number,
  w: number,
  catalog: Catalog,
) {
  const list = frequencies(text);
  if (!list.length) return { kind: "empty" } as const;
  const active = catalog.get(mapKey(font, w));
  if (!active) return { kind: "unreadable" } as const;
  const missing = list.filter((item) => !active.has(item.point));
  const total = list.reduce((sum, item) => sum + item.count, 0);
  const lost = missing.reduce((sum, item) => sum + item.count, 0);
  const options = [] as {
    font: number;
    w: number;
    remaining: number;
    unresolved: number;
  }[];
  for (let i = 0; i < builtins && lost; i++) {
    // Try the closest real weight first. A static family can cover more at another weight.
    const target = weight(i, w);
    for (const next of variable(i)
      ? [target]
      : [...new Set([target, ...fonts[i].range])]) {
      if (i === font && next === w) continue;
      const alternate = catalog.get(mapKey(i, next));
      if (!alternate) continue;
      // Never solve one omission at the expense of a previously covered character.
      if (
        list.some(
          (item) => active.has(item.point) && !alternate.has(item.point),
        )
      )
        continue;
      const left = missing.filter((item) => !alternate.has(item.point));
      if (left.length === missing.length) continue;
      options.push({
        font: i,
        w: next,
        remaining: left.length,
        unresolved: left.reduce((sum, item) => sum + item.count, 0),
      });
    }
  }
  options.sort(
    (a, b) =>
      a.remaining - b.remaining ||
      a.unresolved - b.unresolved ||
      Math.abs(a.w - w) - Math.abs(b.w - w) ||
      a.font - b.font,
  );
  return {
    kind: "ready",
    total,
    lost,
    distinct: list.length,
    missing,
    options,
  } as const;
}
