import { storedSystem, type SystemConfig } from "./system.ts";
import { fonts } from "./domain.ts";
export type Entry = { id: string; name: string; config: SystemConfig };
export type Shelf = {
  v: 2;
  items: Entry[];
  deleted?: { entry: Entry; index: number };
};
export const shelfKey = "khatt-systems-v2";
export const previousKey = "khatt-system-v1";
export function missing(c: SystemConfig) {
  return [
    ...new Set(
      c.recipe.parts
        .map((p) => p.id)
        .filter((id) => !fonts.some((f) => f.id === id)),
    ),
  ];
}
function cleanEntry(raw: any): Entry {
  if (
    typeof raw?.id !== "string" ||
    !/^[-a-z0-9]{1,80}$/.test(raw.id) ||
    typeof raw.name !== "string" ||
    !raw.name.trim() ||
    raw.name.length > 80
  )
    throw Error("entry");
  return {
    id: raw.id,
    name: raw.name.trim(),
    config: storedSystem(raw.config),
  };
}
export function validateShelf(raw: any): Shelf {
  if (raw?.v !== 2 || !Array.isArray(raw.items)) throw Error("invalid");
  const items: Entry[] = raw.items.map(cleanEntry);
  if (new Set(items.map((e) => e.id)).size !== items.length)
    throw Error("duplicate");
  const result: Shelf = { v: 2, items };
  if (raw.deleted) {
    const entry = cleanEntry(raw.deleted.entry);
    if (
      items.some((i) => i.id === entry.id) ||
      !Number.isInteger(raw.deleted.index) ||
      raw.deleted.index < 0
    )
      throw Error("deleted");
    result.deleted = { entry, index: raw.deleted.index };
  }
  return result;
}
export function loadShelf(store: Pick<Storage, "getItem" | "setItem">): Shelf {
  const data = store.getItem(shelfKey);
  if (data !== null) return validateShelf(JSON.parse(data));
  const previous = store.getItem(previousKey);
  if (previous === null) return { v: 2, items: [] };
  const config = storedSystem(JSON.parse(previous));
  const migrated: Shelf = {
    v: 2,
    items: [{ id: "legacy", name: config.recipe.title.trim() || "01", config }],
  };
  store.setItem(shelfKey, JSON.stringify(migrated));
  return migrated;
}
type Action =
  | { type: "add"; entry: Entry }
  | { type: "remove"; id: string }
  | { type: "edit"; id: string; config?: SystemConfig; name?: string }
  | { type: "undo" };
export function revise(s: Shelf, action: Action): Shelf {
  const next = validateShelf(s);
  if (action.type === "add") next.items.unshift(action.entry);
  else if (action.type === "undo") {
    if (!next.deleted) throw Error("nothing");
    next.items.splice(next.deleted.index, 0, next.deleted.entry);
    delete next.deleted;
  } else {
    const index = next.items.findIndex((e) => e.id === action.id);
    if (index < 0) throw Error("absent");
    const item = next.items[index];
    if (action.type === "remove") {
      next.deleted = { entry: item, index };
      next.items.splice(index, 1);
    } else {
      if (action.name !== undefined) item.name = action.name;
      if (action.config) item.config = action.config;
    }
  }
  return validateShelf(next);
}
export function commit(
  store: Pick<Storage, "getItem" | "setItem">,
  current: Shelf,
  next: Shelf,
) {
  if (JSON.stringify(loadShelf(store)) !== JSON.stringify(current))
    throw Error("conflict");
  store.setItem(shelfKey, JSON.stringify(validateShelf(next)));
}
export function comparison(
  a: Entry,
  b: Entry,
  width: number,
  template: number,
) {
  if (a.id === b.id) throw Error("same");
  return [a, b].map((item) =>
    storedSystem({ ...item.config, width, template }),
  );
}
