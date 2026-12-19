import { fonts, within, type Spec } from "./domain.ts";
import { storedSystem, systemDefault, type SystemConfig } from "./system.ts";
import type { Draft } from "./poster.ts";

export type Work = Draft & {
  scales: number[];
  system: SystemConfig;
  sourceLabel: string;
  dirty: boolean;
  id: string;
  name: string;
  revision: string;
};
export type Project = Omit<Work, "dirty" | "source" | "scale">;
export const key = "khatt-posters-v1";
export function editorSystem(s: Spec): SystemConfig {
  const recipe = {
    ...systemDefault.recipe,
    dir: s.dir,
    parts: [
      { id: fonts[s.font].id, w: s.w, size: 42, line: s.line },
      systemDefault.recipe.parts[1],
    ],
  };
  return { ...systemDefault, recipe };
}
export function newPoster(s: Spec, en: boolean): Work {
  return {
    source: "",
    system: editorSystem(s),
    sourceLabel: "",
    id: "",
    name: "",
    revision: "",
    dirty: false,
    scales: [100, 100, 100],
    title: s.text,
    body: en ? "The rhythm of Arabic letters" : "إِيقَاعُ الحُرُوفِ العَرَبِيَّةِ",
    signature: "KHATT   /   01",
    design: 0,
    format: 0,
    scale: 100,
  };
}
export function reviseWork(d: Work, v: Partial<Work>): Work {
  const format = v.format ?? d.format;
  const scales = d.scales.map((n, i) => (i === format ? (v.scale ?? n) : n));
  return {
    ...d,
    ...v,
    format,
    scales,
    scale: scales[format],
    dirty: d.dirty || Object.keys(v).some((k) => k !== "format"),
  };
}
export function openProject(p: Project): Work {
  return { ...p, source: "@snapshot", scale: p.scales[p.format], dirty: false };
}
export function clean(p: Project): Project {
  const {
    id,
    name,
    revision,
    title,
    body,
    signature,
    format,
    design,
    scales,
    sourceLabel,
    system,
  } = p;
  if (
    ![id, revision].every(
      (x) => typeof x === "string" && /^[a-z0-9-]{1,80}$/.test(x),
    ) ||
    ![name, title, body, signature, sourceLabel].every(
      (s, i) => typeof s === "string" && s.length <= [64, 300, 300, 90, 80][i],
    ) ||
    !name.trim() ||
    !within(format, 0, 2) ||
    !within(design, 0, 2) ||
    !Array.isArray(scales) ||
    scales.length !== 3 ||
    !scales.every((n) => within(n, 30, 150))
  )
    throw Error("invalid");
  return {
    id,
    name: name.trim(),
    revision,
    title,
    body,
    signature,
    format,
    design,
    scales: [...scales],
    sourceLabel,
    system: storedSystem(system),
  };
}
export function readProjects(storage: Pick<Storage, "getItem">): Project[] {
  const data = storage.getItem(key);
  if (data === null) return [];
  const raw = JSON.parse(data);
  if (raw?.v !== 1 || !Array.isArray(raw.items)) throw Error("invalid");
  const items: Project[] = raw.items.map(clean);
  if (new Set(items.map((p) => p.id)).size !== items.length)
    throw Error("invalid");
  return items;
}
export function writeProjects(
  storage: Pick<Storage, "getItem" | "setItem">,
  before: Project[],
  after: Project[],
) {
  const current = readProjects(storage);
  if (JSON.stringify(current) !== JSON.stringify(before))
    throw Error("conflict");
  const items = after.map(clean);
  if (new Set(items.map((p) => p.id)).size !== items.length)
    throw Error("invalid");
  storage.setItem(key, JSON.stringify({ v: 1, items }));
  return items;
}
export function saved(d: Work, name: string): Project {
  return clean({
    ...d,
    id: d.id || crypto.randomUUID(),
    name,
    revision: crypto.randomUUID(),
  });
}
export const discardMessage = (en: boolean) =>
  en ? "Replace unsaved changes?" : "هل تريد استبدال التعديلات غير المحفوظة؟";
