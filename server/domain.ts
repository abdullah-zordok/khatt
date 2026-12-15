import { z } from "zod";
import { fonts, builtins, valid, variable } from "../domain.ts";
import { clean } from "../projects.ts";
import { parseRecipe } from "../recipes.ts";
import { storedSystem } from "../system.ts";

const id = z.string().regex(/^[a-z0-9-]{1,80}$/),
  name = z.string().trim().min(1).max(80),
  index = z
    .int()
    .min(0)
    .max(builtins - 1);
const text = z.string().max(300),
  v = z.literal(1),
  ink = z.string(),
  paper = ink,
  dir = ink,
  line = z.number(),
  size = z.int(),
  w = z.int();
const spec = z
  .strictObject({
    v,
    text,
    font: index,
    w,
    size,
    line,
    align: z.string(),
    dir,
    ink,
    paper,
  })
  .refine(valid);
const part = z.strictObject({
  id: z
    .string()
    .refine(
      (value) =>
        fonts.slice(0, builtins).some((f) => f.id === value) ||
        /^khatt-[a-f0-9]{24}\.(woff2?|ttf|otf)$/.test(value),
    ),
  size,
  line,
  w,
});
const recipe = z
  .strictObject({
    v,
    title: text,
    layout: z.int(),
    dir,
    ink,
    paper,
    parts: z.array(part).length(2),
  })
  .transform(parseRecipe);
const system = z
  .strictObject({
    v,
    recipe,
    width: z.int(),
    scale: z.int(),
    template: z.int(),
  })
  .transform(storedSystem);
const poster = z
  .strictObject({
    id,
    revision: id,
    name,
    title: text,
    body: text,
    signature: text,
    sourceLabel: text,
    design: z.int(),
    format: z.int(),
    scales: z.array(z.int()).length(3),
    system,
  })
  .transform(clean);
const schema = z.strictObject({
  v,
  editor: spec,
  comparison: z.array(spec).min(2).max(4),
  sync: z.boolean(),
  pinned: z.boolean(),
  favorites: z.array(index).max(builtins),
  designs: z
    .array(z.strictObject({ title: text, group: text.optional(), s: spec }))
    .max(300),
  recipes: z.array(recipe).max(120),
  pair: recipe,
  systems: z.array(z.strictObject({ id, name, config: system })).max(100),
  posters: z.array(poster).max(100),
  versions: z.array(poster).max(500),
});
function unique(values: (number | string)[]) {
  if (new Set(values).size !== values.length) throw Error("duplicate");
}
function bytes(value: unknown) {
  const raw = JSON.stringify(value);
  if (
    !raw ||
    raw.includes("\\u0000") ||
    new TextEncoder().encode(raw).length > 512 * 1024
  )
    throw Error("invalid payload");
}
export function project(
  input: unknown,
  previous: unknown | null,
): { state: unknown; tables: Record<string, unknown[]> } {
  bytes(input);
  const data = schema.parse(input);
  const prior = previous === null ? null : schema.parse(previous);
  unique(data.favorites);
  unique(data.systems.map((x) => x.id));
  unique(data.posters.map((x) => x.id));
  unique([...data.posters, ...data.versions].map((x) => x.revision));
  if (data.versions.some((v) => !data.posters.some((p) => p.id === v.id)))
    throw Error("orphan");
  const first = data.comparison[0];
  if (
    JSON.stringify(first) !== JSON.stringify(data.editor) ||
    data.comparison.some(
      (c) =>
        c.text !== first.text ||
        c.dir !== first.dir ||
        c.align !== first.align ||
        c.ink !== first.ink ||
        c.paper !== first.paper ||
        (data.sync && (c.line !== first.line || c.size !== first.size)),
    )
  )
    throw Error("comparison");
  const old = [...(prior?.posters ?? []), ...(prior?.versions ?? [])];
  for (const p of [...data.posters, ...data.versions]) {
    const known = old.find((v) => v.revision === p.revision);
    if (known && JSON.stringify(known) !== JSON.stringify(p))
      throw Error("revision conflict");
  }
  const versions = data.posters.flatMap((p) => {
    const incoming = data.versions.filter((x) => x.id === p.id);
    if (incoming.length > 5) throw Error("history");
    const rows = [...incoming, ...old].filter(
      (x) => x.id === p.id && x.revision !== p.revision,
    );
    return rows
      .filter((x, i) => rows.findIndex((y) => y.revision === x.revision) === i)
      .slice(0, 5);
  });
  const state = { ...data, versions };
  bytes(state);
  const tables = {
    fonts: fonts
      .slice(0, builtins)
      .map((f, i) => ({ ...f, variable: variable(i) })),
    designs: [
      { kind: "editor", spec: data.editor },
      {
        kind: "comparison",
        columns: data.comparison,
        sync: data.sync,
        pinned: data.pinned,
      },
      ...data.designs.map((d) => ({ kind: "sample", ...d })),
      ...data.systems.map((d) => ({ kind: "system", ...d })),
    ],
    design_versions: versions,
    posters: data.posters,
    font_pairs: [
      { kind: "active", ...data.pair },
      ...data.recipes.map((r) => ({ kind: "saved", ...r })),
    ],
    favorites: data.favorites.map((i) => ({ fontId: fonts[i].id })),
  };
  if (Object.values(tables).reduce((n, t) => n + t.length, 0) > 2500)
    throw Error("rows");
  return { state, tables };
}
