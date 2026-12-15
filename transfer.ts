import { builtins, fonts } from "./domain.ts";
import { clean, type Project } from "./projects.ts";
import { systemDefault } from "./system.ts";
export const maxTransfer = 32 * 1024;
const kind = "khatt.poster",
  version = 1;
export function safeTitle(value: string) {
  const text = value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]+/gu, " ")
    .replace(/\s+/gu, " ")
    .replace(/^[ .]+|[ .]+$/g, "");
  return text.replace(/^(con|aux|nul|prn|com[1-9]|lpt[1-9])(?:\.|$)/i, "_$&");
}
function shorten(value: string, n: number) {
  return value
    .slice(0, n)
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/[ .]+$/, "");
}
export function independentName(value: string, names: string[]) {
  const used = new Set(names.map((v) => safeTitle(v).toLowerCase()));
  const base = shorten(safeTitle(value), 64) || "KHATT";
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = " (" + n + ")";
    name = shorten(base, 64 - suffix.length) + suffix;
  }
  return name;
}
export function projectJSON(p: Project) {
  const { name, title, body, signature, design, format, scales, system } =
    clean(p);
  const { dir, parts } = system.recipe;
  return JSON.stringify(
    {
      kind,
      version,
      project: {
        name,
        title,
        body,
        signature,
        design,
        format,
        scales,
        typography: { dir, scale: system.scale, parts },
      },
    },
    null,
    2,
  );
}
function keys(value: unknown, list: string) {
  const expected = list.split(" ");
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== expected.length ||
    expected.some((k) => !Object.hasOwn(value, k))
  )
    throw Error("invalid");
}
export function parseTransfer(text: string): Project {
  if (new TextEncoder().encode(text).length > maxTransfer) throw Error("size");
  const data = JSON.parse(text);
  if (data?.kind !== kind) throw Error("kind");
  if (data.version !== version) throw Error("version");
  keys(data, "kind version project");
  const p = data.project;
  keys(p, "name title body signature design format scales typography");
  for (const v of [p.name, p.title, p.body, p.signature]) {
    if (typeof v !== "string" || /[\uD800-\uDFFF]/u.test(v))
      throw Error("invalid");
  }
  const t = p.typography;
  keys(t, "dir scale parts");
  if (!Array.isArray(t.parts) || t.parts.length !== 2) throw Error("invalid");
  for (const part of t.parts) {
    keys(part, "id w size line");
    if (
      typeof part.id !== "string" ||
      (!fonts.slice(0, builtins).some((f) => f.id === part.id) &&
        !/^khatt-[a-f0-9]{24}\.(?:woff2?|ttf|otf)$/.test(part.id))
    )
      throw Error("invalid");
  }
  // Reuse the storage bounds and weight validation. Local identity is never imported.
  return clean({
    ...p,
    id: "incoming",
    revision: "incoming",
    sourceLabel: "",
    system: {
      ...systemDefault,
      scale: t.scale,
      recipe: { ...systemDefault.recipe, dir: t.dir, parts: t.parts },
    },
  });
}
export async function readTransfer(file: File) {
  if (!file.size || file.size > maxTransfer) throw Error("size");
  if (!/\.json$/i.test(file.name)) throw Error("kind");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  return parseTransfer(text);
}
export function exportTransfer(p: Project) {
  const url = URL.createObjectURL(
    new Blob([projectJSON(p)], { type: "application/json" }),
  );
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = "khatt-" + independentName(p.name, []) + ".json";
    a.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
