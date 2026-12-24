import { within, fonts, faces, family, weight } from "./domain.ts";
import {
  parseRecipe,
  resolveRecipe,
  defaults,
  type Recipe,
} from "./recipes.ts";
export type SystemConfig = {
  v: 1;
  recipe: Recipe;
  scale: number;
  width: number;
  template: number;
};
export const systemDefault: SystemConfig = {
  v: 1,
  recipe: defaults,
  scale: 100,
  width: 820,
  template: 0,
};
export const roles = ["headline", "subheading", "body", "caption"];
export function storedSystem(raw: any): SystemConfig {
  if (
    raw?.v !== 1 ||
    !within(raw.width, 320, 1280) ||
    !within(raw.scale, 75, 150) ||
    !within(raw.template, 0, 2)
  )
    throw Error("invalid");
  const recipe = parseRecipe(raw.recipe);

  return {
    v: 1,
    recipe,
    scale: raw.scale,
    width: raw.width,
    template: raw.template,
  };
}
export function parseSystem(raw: unknown): SystemConfig {
  const c = storedSystem(raw);
  resolveRecipe(c.recipe);
  return c;
}
export function switchFamily(
  c: SystemConfig,
  part: number,
  i: number,
  recall?: (slot: number, font: number, w: number) => number,
) {
  const parts = c.recipe.parts.map((p, j) =>
    part === j
      ? { ...p, id: fonts[i].id, w: recall ? recall(j, i, p.w) : weight(i, p.w) }
      : p,
  );
  return { ...c, recipe: { ...c.recipe, parts } };
}
const rounded = (n: number) => Math.round(n * 10000) / 10000;
export function typeScale(c: SystemConfig) {
  const [head, body] = resolveRecipe(c.recipe);
  return roles.map((role, index) => {
    const s = index < 2 ? head : body;
    const factor = c.scale / 100;
    const max = Math.max(
      12,
      Math.round(
        factor *
          [head.size * 1.6, head.size * 0.82, body.size, body.size * 0.74][
            index
          ],
      ),
    );
    const min = Math.min(
      max,
      Math.max(12, Math.round(max * [0.54, 0.7, 0.82, 0.88][index])),
    );
    const slope = (max - min) / 960;
    const intercept = min - 320 * slope;
    const px = rounded(
      Math.min(max, Math.max(min, intercept + c.width * slope)),
    );
    const fluid =
      "clamp(" +
      min +
      "px, " +
      rounded(intercept) +
      "px + " +
      rounded(100 * slope) +
      "vw, " +
      max +
      "px)";
    return { role, px, fluid, min, max, font: s.font, w: s.w, line: s.line };
  });
}
export function systemCSS(c: SystemConfig) {
  const styles = typeScale(c);
  const files = [...new Set(styles.map((s) => faces(s.font, s.w)))];
  return (
    styles
      .map(
        (s) =>
          ".khatt-" +
          s.role +
          " {\n  font-family: " +
          family(s.font) +
          ";\n  font-weight: " +
          s.w +
          ";\n  font-size: " +
          s.fluid +
          ";\n  line-height: " +
          s.line +
          ";\n  color: " +
          c.recipe.ink +
          ";\n  background-color: " +
          c.recipe.paper +
          ";\n  font-synthesis: none;\n  overflow-wrap: anywhere;\n}",
      )
      .join("\n\n") +
    "\n\n" +
    files.join("\n")
  );
}
