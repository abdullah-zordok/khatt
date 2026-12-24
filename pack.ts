import { sizes } from "./poster.ts";

export function archiveName(project: string) {
  const normalized = project
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{Nd}]+/gu, "-")
    .replace(/^[-\p{M}]+/u, "");
  const stem = Array.from(normalized).slice(0, 42).join("").replace(/-+$/, "");
  return "khatt" + (stem ? "-" + stem : "") + "-posters.zip";
}
export function fileName(i: number) {
  return ["square", "story", "wide"][i] + "-" + sizes[i].join("x") + ".png";
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});
async function crc32(blob: Blob) {
  let crc = -1;
  const reader = blob.stream().getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const byte of value)
        crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    }
  } finally {
    reader.releaseLock();
  }
  return (crc ^ -1) >>> 0;
}
// ZIP32 STORE: PNGs are already compressed. Keep the compressed Blob references,
// reading only chunks for CRC. No dates from the device, extra fields or comments.
export async function pack(
  selection: number[],
  encode: (index: number) => Promise<Blob>,
  progress: (finished: number) => void,
) {
  if (
    !selection.length ||
    new Set(selection).size !== selection.length ||
    selection.some((i) => !Number.isInteger(i) || !sizes[i])
  )
    throw Error("selection");
  return zipImages(
    selection.map(fileName),
    (i) => encode(selection[i]),
    progress,
  );
}
export async function zipImages(
  names: string[],
  encode: (index: number) => Promise<Blob>,
  progress: (finished: number) => void,
) {
  if (
    !names.length ||
    names.length > 24 ||
    new Set(names).size !== names.length ||
    names.some((name) => !/^[-a-z0-9]{1,80}\.png$/.test(name))
  )
    throw Error("names");
  return store(
    names,
    async (index) => {
      const png = await encode(index);
      if (!png.size || png.type !== "image/png" || png.size > 0x10000000)
        throw Error("png");
      return png;
    },
    progress,
  );
}
export function zipFiles(entries: { name: string; blob: Blob }[]) {
  const names = entries.map((e) => e.name);
  if (
    !names.length ||
    new Set(names).size !== names.length ||
    names.some((name) => !/^(?:[a-z0-9-]{1,40}\/)*[A-Za-z0-9.-]{1,80}$/.test(name)) ||
    entries.some((e) => !e.blob.size)
  )
    throw Error("names");
  return store(
    names,
    async (i) => entries[i].blob,
    () => {},
  );
}
async function store(
  names: string[],
  encode: (index: number) => Promise<Blob>,
  progress: (finished: number) => void,
) {
  const files: BlobPart[] = [],
    directory: BlobPart[] = [];
  let offset = 0,
    length = 0;
  for (const [index, filename] of names.entries()) {
    const png = await encode(index);
    const crc = await crc32(png);
    const name = new TextEncoder().encode(filename);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x800, true);
    header.setUint16(12, 33, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, png.size, true);
    header.setUint32(22, png.size, true);
    header.setUint16(26, name.length, true);
    files.push(header, name, png);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer).set(new Uint8Array(header.buffer, 4), 6);
    central.setUint32(42, offset, true);
    directory.push(central, name);
    offset += header.byteLength + name.length + png.size;
    length += central.byteLength + name.length;
    if (offset + length > 0xffffffff) throw Error("zip32");
    progress(directory.length / 2);
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, names.length, true);
  end.setUint16(10, names.length, true);
  end.setUint32(12, length, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], { type: "application/zip" });
}
export function pngFrom(canvas: HTMLCanvasElement, index: number) {
  return new Promise<Blob>((resolve, reject) => {
    const [w, h] = sizes[index];
    if (canvas.width !== w || canvas.height !== h) throw Error("dimensions");
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("encode"))),
      "image/png",
    );
  });
}
