import { fonts, builtins } from "./domain";
export const sessionCoverage = new Map<string, ReadonlySet<number>>();
type Meta = {
  points: Uint32Array;
  range: number[];
  name: string;
  error?: string;
};
function inspect(bytes: ArrayBuffer) {
  return new Promise<Meta>((resolve, reject) => {
    const worker = new Worker(new URL("./font.worker.ts", import.meta.url), {
      type: "module",
    });
    const end = () => {
      worker.terminate();
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      end();
      reject(Error("invalid"));
    }, 8000);
    worker.onmessage = (e) => {
      end();
      resolve(e.data);
    };
    worker.onerror = () => {
      end();
      reject(Error("invalid"));
    };
    worker.postMessage(bytes);
  });
}
const loaded: FontFace[] = [];
export function release() {
  loaded.splice(0).forEach((face) => document.fonts.delete(face));
  sessionCoverage.clear();
  fonts.splice(builtins);
}
export async function addFont(
  file: File,
  required: string[] = [],
  parts: { id: string; w: number }[] = [],
) {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw Error("extension");
  if (!file.size || file.size > 5 * 1024 * 1024) throw Error("size");
  const bytes = await file.arrayBuffer();
  const magic = new DataView(bytes);
  if (
    (
      {
        ttf: 0x10000,
        otf: 0x4f54544f,
        woff: 0x774f4646,
        woff2: 0x774f4632,
      } as Record<string, number>
    )[ext] !== magic.getUint32(0)
  )
    throw Error("invalid");
  if (ext.startsWith("woff") && magic.getUint32(16) > 24 * 1024 * 1024)
    throw Error("size");
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 24);
  const id = "khatt-" + hash + "." + ext;
  if (required.length && !required.includes(id)) throw Error("mismatch");
  const existing = fonts.findIndex((f) => f.id === id);
  if (existing >= 0) return existing;
  if (loaded.length >= 4) throw Error("limit");
  const face = new FontFace(id.split(".")[0], bytes);
  await face.load();
  const { range, name, error, points } = await inspect(bytes);
  if (error) throw Error(error);
  if (
    parts.some(
      (p) => p.id === id && (p.w < range[0] || p.w > range[range.length - 1]),
    )
  )
    throw Error("unsupportedWeight");
  face.weight = range.join(" ");
  document.fonts.add(face);
  loaded.push(face);
  sessionCoverage.set(id, new Set(points));
  return (
    fonts.push({
      id,
      en: name + " · " + hash.slice(0, 4),
      ar: name + " · " + hash.slice(0, 4),
      by: "",
      tags: [],
      license: "Local",
      range,
    }) - 1
  );
}
