import {
  isolate,
  local,
  family,
  wrap,
  valid,
  within,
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
export function draw(
  canvas: HTMLCanvasElement,
  s: Spec,
  width: number,
  height: number,
  transparent: boolean,
  scale = 1,
  others: Spec[] = [],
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
  ctx.scale(scale, scale);
  const pad = width * 0.065;
  const limit = width - 2 * pad;
  function measure(sample: Spec, size: number) {
    ctx.font = sample.w + " " + size + "px " + family(sample.font);
    ctx.direction = sample.dir as CanvasDirection;
    ctx.textAlign = "center";
    const rows = wrap(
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
      h <= height * 0.86 &&
      metrics.every(
        (m) =>
          Math.max(m.actualBoundingBoxLeft, m.actualBoundingBoxRight) * 2 <=
          width * 0.96,
      );
    return { rows, up, down, h, step, fits };
  }
  let size = s.size;
  const fits = (n: number) =>
    measure(s, n).fits && others.every((o) => measure(o, n).fits);
  if (!fits(size)) {
    let low = 7,
      high = size;
    while (high - low > 1) {
      const mid = Math.floor((high + low) / 2);
      if (fits(mid)) low = mid;
      else high = mid;
    }
    size = low;
  }
  if (size < 8) throw Error("overflow");
  const { rows, up, down, h, step } = measure(s, size);
  if (!transparent) {
    ctx.fillStyle = s.paper;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = s.ink;
  const baseline = (height - h) / 2 + up;
  rows.forEach((t, i) => {
    const m = ctx.measureText(t);
    const x =
      s.align === "left"
        ? pad + m.actualBoundingBoxLeft
        : s.align === "right"
          ? width - pad - m.actualBoundingBoxRight
          : width / 2;
    ctx.fillText(t, x, baseline + i * step);
  });
  return { size, baseline, up, down, lines: rows.length };
}
