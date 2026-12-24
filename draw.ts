import {
  isolate,
  local,
  family,
  wrap,
  valid,
  within,
  withoutMarks,
  type Spec,
} from "./domain";
export async function ready(s: Spec) {
  const names = family(s.font)
    .split(", ")
    .slice(0, local(s.font) ? 1 : 2);
  await Promise.all(
    names.map(async (n) => {
      const loaded = await document.fonts.load(s.w + " 48px " + n, "خَطّ Font");
      if (!loaded.length) throw Error("Font missing");
    }),
  );
}
export type View = {
  // Box whose line breaks and proportions the image must repeat.
  reference?: number[];
  marks?: boolean;
  zoom?: number;
  x?: number;
  y?: number;
};
type Placed = { rows: string[]; xs: number[]; baseline: number; step: number };
function print(ctx: CanvasRenderingContext2D, p: Placed, plain = false) {
  p.rows.forEach((row, i) =>
    ctx.fillText(
      plain ? withoutMarks(row) : row,
      p.xs[i],
      p.baseline + i * p.step,
    ),
  );
}
const rgb = (c: string) =>
  [1, 3, 5].map((n) => parseInt(c.slice(n, n + 2), 16));
const tints = ["#c32618", "#0b5fd0", "#ff9d2e", "#1fb37a"];
export function markColor(s: Spec) {
  const gap = (c: string) =>
    Math.min(
      ...[s.ink, s.paper].map((o) =>
        Math.hypot(...rgb(o).map((v, i) => v - rgb(c)[i])),
      ),
    );
  return (
    tints.find((c) => gap(c) > 150) ??
    tints.reduce((a, b) => (gap(b) > gap(a) ? b : a))
  );
}
function layer(
  from: CanvasRenderingContext2D,
  p: Placed,
  plain: boolean,
  width = from.canvas.width,
  height = from.canvas.height,
  transform = from.getTransform(),
) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(transform);
  ctx.font = from.font;
  ctx.direction = from.direction;
  ctx.textAlign = from.textAlign;
  // Antialiasing depends on the ink, so the layers use the real one.
  ctx.fillStyle = from.fillStyle;
  print(ctx, p, plain);
  return { ctx, image: ctx.getImageData(0, 0, c.width, c.height) };
}
export type Marks = "none" | "fused" | "split";
const verdicts = new Map<string, Marks>();
// The marks may only be coloured when the letters print identically without
// them: same advance on every line, and no letter ink outside the full text.
function separable(
  ctx: CanvasRenderingContext2D,
  p: Placed,
  width: number,
  height: number,
): Marks {
  if (p.rows.every((row) => withoutMarks(row) === row)) return "none";
  const key = JSON.stringify([ctx.font, ctx.direction, p, width, height]);
  const known = verdicts.get(key);
  if (known) return known;
  let verdict: Marks = "split";
  if (
    p.rows.some(
      (row) =>
        Math.abs(
          ctx.measureText(row).width -
            ctx.measureText(withoutMarks(row)).width,
        ) > 0.05,
    )
  )
    verdict = "fused";
  else {
    const [full, plain] = [false, true].map(
      (o) =>
        layer(ctx, p, o, Math.ceil(width), Math.ceil(height), new DOMMatrix())
          .image.data,
    );
    let letters = 0,
      moved = 0;
    for (let i = 3; i < full.length; i += 4) {
      if (plain[i] > 127) letters++;
      if (plain[i] > full[i] + 48) moved++;
    }
    if (moved > letters * 0.001) verdict = "fused";
  }
  if (verdicts.size > 60) verdicts.clear();
  verdicts.set(key, verdict);
  return verdict;
}
// Recolour finished pixels. The text is always shaped once, with its marks, and
// every pixel keeps the opacity of the normal rendering.
function tint(ctx: CanvasRenderingContext2D, p: Placed, s: Spec) {
  const { ctx: out, image } = layer(ctx, p, false);
  const plain = layer(ctx, p, true).image.data;
  const ink = rgb(s.ink),
    mark = rgb(markColor(s)),
    data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const all = data[i + 3];
    if (!all) continue;
    const share = Math.min(all, plain[i + 3]) / all;
    for (let c = 0; c < 3; c++)
      data[i + c] = ink[c] * share + mark[c] * (1 - share);
  }
  out.putImageData(image, 0, 0);
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(out.canvas, 0, 0);
  ctx.restore();
}
export function draw(
  canvas: HTMLCanvasElement,
  s: Spec,
  width: number,
  height: number,
  transparent: boolean,
  scale = 1,
  others: Spec[] = [],
  { reference, marks = false, zoom = 1, x = 0, y = 0 }: View = {},
) {
  if (
    !valid(s) ||
    !s.text.trim() ||
    !within(width, 1, 4096) ||
    !within(height, 1, 4096)
  )
    throw Error("invalid");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  // Lay out in the reference box, then enlarge the finished composition.
  const enlarge = reference ? width / reference[0] : 1;
  const wide = reference ? reference[0] : width;
  const tall = height / enlarge;
  const pad = wide * 0.065;
  const limit = wide - 2 * pad;
  function measure(sample: Spec, size: number, room: number, kept?: string[]) {
    ctx.font = sample.w + " " + size + "px " + family(sample.font);
    ctx.direction = sample.dir as CanvasDirection;
    ctx.textAlign = "center";
    const rows =
      kept ??
      wrap(
        sample.text,
        limit,
        (t) => ctx.measureText(isolate(t)).width,
      ).map(isolate);
    const metrics = rows.map((t) => ctx.measureText(t));
    const up = Math.max(
      size * 0.7,
      ...metrics.map((m) => m.actualBoundingBoxAscent),
    );
    const down = Math.max(
      size * 0.25,
      ...metrics.map((m) => m.actualBoundingBoxDescent),
    );
    const step = Math.max(size * sample.line, up + down + size * 0.04);
    const h = up + down + (rows.length - 1) * step;
    const fits =
      [
        ...sample.text.matchAll(/[A-Za-z0-9]+(?:[ \t]+\/[ \t]+[A-Za-z0-9]+)+/g),
      ].every(([run]) => ctx.measureText(isolate(run)).width <= limit) &&
      h <= room * 0.86 &&
      metrics.every(
        (m) =>
          Math.max(m.actualBoundingBoxLeft, m.actualBoundingBoxRight) * 2 <=
          wide * 0.96,
      );
    return { rows, up, down, h, step, fits };
  }
  function largest(size: number, fits: (n: number) => boolean) {
    if (fits(size)) return size;
    let low = 7,
      high = size;
    while (high - low > 1) {
      const mid = Math.floor((high + low) / 2);
      if (fits(mid)) low = mid;
      else high = mid;
    }
    return low;
  }
  const room = reference ? reference[1] : tall;
  let size = largest(
    s.size,
    (n) => measure(s, n, room).fits && others.every((o) => measure(o, n, room).fits),
  );
  const { rows } = measure(s, size, room);
  // A shallower image keeps the same lines and only makes them smaller.
  if (tall < room) size = largest(size, (n) => measure(s, n, tall, rows).fits);
  if (size < 8) throw Error("overflow");
  const { up, down, h, step } = measure(s, size, tall, rows);
  const baseline = (tall - h) / 2 + up;
  const placed = {
    rows,
    baseline,
    step,
    xs: rows.map((t) => {
      const m = ctx.measureText(t);
      return s.align === "left"
        ? pad + m.actualBoundingBoxLeft
        : s.align === "right"
          ? wide - pad - m.actualBoundingBoxRight
          : wide / 2;
    }),
  };
  // These two come from the font file. The alef is measured from its glyph.
  const alef = ctx.measureText("ا");
  const state: Marks = marks ? separable(ctx, placed, wide, tall) : "none";
  if (!transparent) {
    ctx.fillStyle = s.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const k = scale * enlarge * zoom;
  ctx.setTransform(k, 0, 0, k, -x * scale, -y * scale);
  ctx.fillStyle = s.ink;
  if (state === "split") tint(ctx, placed, s);
  else print(ctx, placed);
  return {
    size,
    baseline,
    step,
    lines: rows.length,
    ascent: alef.fontBoundingBoxAscent,
    descent: alef.fontBoundingBoxDescent,
    alef: alef.actualBoundingBoxAscent,
    marks: state,
  };
}
