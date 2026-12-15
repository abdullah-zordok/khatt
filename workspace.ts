import { builtins, valid, type Spec } from "./domain.ts";
import { parseRecipe, type Recipe } from "./recipes.ts";
import { loadShelf, previousKey, shelfKey } from "./library.ts";
import { key, readProjects, readVersions } from "./projects.ts";

const sessionKey = "khatt-restored-v1",
  collection = "khatt-v1",
  recipesKey = "khatt-recipes-v1";
const keys = [sessionKey, collection, recipesKey, shelfKey, previousKey, key];
type Session = {
  editor: Spec;
  comparison: Spec[];
  sync: boolean;
  pinned: boolean;
  pair: Recipe;
};
export function restored(): Session | undefined {
  try {
    const x = JSON.parse(localStorage.getItem(sessionKey) ?? "null");
    if (
      x &&
      valid(x.editor) &&
      Array.isArray(x.comparison) &&
      x.comparison.length >= 2 &&
      x.comparison.length <= 4 &&
      x.comparison.every(valid) &&
      typeof x.sync === "boolean" &&
      typeof x.pinned === "boolean"
    )
      return { ...x, pair: parseRecipe(x.pair) };
  } catch {}
}
function safeSpec(s: Spec) {
  const { v, text, font, w, size, line, align, dir, ink, paper } = s;
  if (!valid(s) || font >= builtins)
    throw Error(
      "Switch imported editor and comparison fonts to built-in fonts before saving. اختر خطوط الفهرس أولًا.",
    );
  return { v, text, font, w, size, line, align, dir, ink, paper };
}
export function capture(
  session: Session,
  lib: { favs: number[]; items: { title: string; group?: string; s: Spec }[] },
) {
  const editor = safeSpec(session.editor);
  const comparison = session.comparison.map((c, i) =>
    i
      ? safeSpec({
          ...editor,
          font: c.font,
          w: c.w,
          size: session.sync ? editor.size : c.size,
          line: session.sync ? editor.line : c.line,
        })
      : editor,
  );
  const recipes: Recipe[] = JSON.parse(
    localStorage.getItem(recipesKey) ?? "[]",
  );
  return {
    v: 1,
    editor,
    comparison,
    sync: session.sync,
    pinned: session.pinned,
    pair: parseRecipe(session.pair),
    favorites: lib.favs.slice(),
    designs: lib.items.map(({ title, group, s }) => ({
      title,
      ...(group === undefined ? {} : { group }),
      s: safeSpec(s),
    })),
    recipes: recipes.map(parseRecipe),
    systems: loadShelf({
      getItem: (k) => localStorage.getItem(k),
      setItem: () => {},
    }).items,
    posters: readProjects(localStorage),
    versions: readVersions(localStorage),
  };
}
type Snapshot = ReturnType<typeof capture>;
export function replaceLocal(x?: Snapshot) {
  const before = keys.map((k) => localStorage.getItem(k));
  const next = x
    ? [
        {
          editor: x.editor,
          comparison: x.comparison,
          pinned: x.pinned,
          sync: x.sync,
          pair: x.pair,
        },
        { v: 1, favs: x.favorites, items: x.designs },
        x.recipes,
        { v: 2, items: x.systems },
        null,
        { v: 1, items: x.posters, versions: x.versions },
      ]
    : [];
  let written = 0;
  try {
    for (const k of keys) {
      const value = next[written];
      if (value == null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(value));
      written++;
    }
  } catch (e) {
    while (written > 0) {
      const i = --written;
      const old = before[i];
      if (old === null) localStorage.removeItem(keys[i]);
      else localStorage.setItem(keys[i], old);
    }
    throw e;
  }
}
