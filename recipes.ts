import { fonts, initial, valid, within, css, type Spec } from "./domain.ts";
export type Part = { id: string; w: number; size: number; line: number };
export type Recipe = {
  v: 1;
  title: string;
  parts: Part[];
  layout: number;
  ink: string;
  paper: string;
  dir: string;
};
export const defaults: Recipe = {
  v: 1,
  title: "",
  layout: 0,
  ink: initial.ink,
  paper: initial.paper,
  dir: initial.dir,
  parts: [
    { id: fonts[1].id, w: 650, size: 42, line: 1.6 },
    { id: fonts[0].id, w: 400, size: 22, line: 1.9 },
  ],
};
export function parseRecipe(r: any): Recipe {
  if (
    r?.v !== 1 ||
    typeof r.title !== "string" ||
    r.title.length > 60 ||
    !Array.isArray(r.parts) ||
    r.parts.length !== 2 ||
    !within(r.layout, 0, 2)
  )
    throw Error();
  const { title, layout, ink, paper, dir } = r;
  if (!valid({ ...initial, ink, paper, dir })) throw Error();
  const parts = r.parts.map(({ id, size, w, line }: Part) => {
    if (
      typeof id !== "string" ||
      !/^[a-z0-9.-]{1,80}$/.test(id) ||
      !within(size, 16, 96) ||
      !within(w, 1, 1000) ||
      typeof line !== "number" ||
      line < 1.2 ||
      line > 3
    )
      throw Error();
    const font = fonts.findIndex((f) => f.id === id);
    if (font >= 0 && !valid({ ...initial, font, w, size, line })) throw Error();
    return { id, size, w, line };
  });
  return { v: 1, title, layout, ink, paper, dir, parts };
}
export function resolveRecipe(recipe: Recipe): Spec[] {
  const r = parseRecipe(recipe);
  return r.parts.map(({ id, size, w, line }) => {
    const font = fonts.findIndex((f) => f.id === id);
    if (font < 0) throw Error(id);
    return {
      ...initial,
      font,
      w,
      size,
      line,
      ink: r.ink,
      paper: r.paper,
      dir: r.dir,
      align: r.dir === "rtl" ? "right" : "left",
    };
  });
}
export function pairCSS(r: Recipe) {
  return resolveRecipe(r)
    .map((s, i) =>
      css(s).replace(".sample", i ? ".khatt-body" : ".khatt-title"),
    )
    .join("\n\n");
}
export function readRecipes(): Recipe[] {
  try {
    const rows = JSON.parse(localStorage.getItem("khatt-recipes-v1") || "[]");
    if (Array.isArray(rows)) return rows.map(parseRecipe);
  } catch {}
  return [];
}
