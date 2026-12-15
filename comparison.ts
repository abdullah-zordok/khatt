import { analyze, type Catalog } from "./coverage.ts";
import { resolveRecipe } from "./recipes.ts";
import type { Project } from "./projects.ts";
export function posterPair(p: Project) {
  return resolveRecipe(p.system.recipe).map((s) => ({
    ...s,
    size: (s.size * p.system.scale) / 100,
  }));
}
export function fontChanged(a: Project, b: Project) {
  return a.system.recipe.parts.some(
    (part, i) =>
      part.id !== b.system.recipe.parts[i].id ||
      part.w !== b.system.recipe.parts[i].w,
  );
}
export function coverageFor(p: Project, maps: Catalog) {
  const pair = posterPair(p);
  const gaps = new Map<string, number>();
  for (const [i, text] of [p.title, p.body, p.signature].entries()) {
    const part = pair[i ? 1 : 0],
      report = analyze(text, part.font, part.w, maps);
    if (report.kind === "unreadable") return null;
    if (report.kind === "ready")
      for (const { code, count } of report.missing)
        gaps.set(code, (gaps.get(code) ?? 0) + count);
  }
  return [...gaps].map(
    ([code, count]) => code + (count > 1 ? " × " + count : ""),
  );
}
export function nextSize(current: number, key: string, rtl: boolean) {
  if (key === "Home") return 0;
  if (key === "End") return 2;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key))
    return current;
  const forward =
    key === "ArrowDown" || key === (rtl ? "ArrowLeft" : "ArrowRight");
  return (current + (forward ? 1 : 2)) % 3;
}
