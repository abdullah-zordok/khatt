import { family, isolate, type Spec } from "./domain.ts";
export const sizes = [
  [1080, 1080],
  [1080, 1920],
  [1920, 1080],
] as const;
export type Draft = {
  title: string;
  body: string;
  signature: string;
  format: number;
  design: number;
  scale: number;
  source: string;
};
export function fitScale(fits: (n: number) => boolean, ceiling = 150) {
  // Search from largest to smallest because word wrapping is discontinuous.
  for (let n = Math.min(150, ceiling); n >= 30; n--) if (fits(n)) return n;
  return null;
}
export function repairPlan(
  scales: number[],
  selected: boolean[],
  clipped: boolean[],
  fits: (i: number, n: number) => boolean,
) {
  return scales.flatMap((before, i) =>
    selected[i] && clipped[i]
      ? [{ i, before, after: fitScale((n) => fits(i, n), before - 1) }]
      : [],
  );
}
export function lines(
  text: string,
  width: number,
  measure: (s: string) => number,
) {
  return text.split("\n").flatMap((paragraph) => {
    const result: string[] = [];
    let row = "";
    for (const token of paragraph.match(/\S+\s*/gu) ?? []) {
      if (row && measure((row + token).trimEnd()) > width) {
        result.push(row.trimEnd());
        row = "";
      }
      row += token;
    }
    return [...result, row.trimEnd()];
  });
}
function artwork(c: CanvasRenderingContext2D, w: number, h: number, d: number) {
  const red = "#e63622",
    ink = "#10191d";
  c.fillStyle = ["#ffffff", ink, "#ff5641"][d];
  c.fillRect(0, 0, w, h);
  c.save();
  c.scale(w / 1080, h / 1080);
  function disk(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  if (d === 0) {
    c.fillStyle = red;
    c.beginPath();
    c.moveTo(-10, 340);
    c.bezierCurveTo(345, 330, 465, 20, 885, -10);
    c.lineTo(520, -10);
    c.bezierCurveTo(260, 25, 230, 220, -10, 190);
    c.fill();
    disk(853, 166, 90, ink);
    c.fillStyle = ink;
    for (let i = 0; i < 12; i++) c.fillRect(89 + i * 16, 873, 7, 112);
  } else if (d === 1) {
    c.strokeStyle = "#5cddd2";
    c.lineWidth = 7;
    for (let i = 0; i < 21; i++) {
      c.beginPath();
      c.arc(-105, 440 + i * 8, 510 - i * 17, 0, Math.PI * 2);
      c.stroke();
    }
    disk(246, 233, 75, "#ff6653");
    disk(918, 945, 31, "#5cddd2");
  } else {
    c.fillStyle = ink;
    for (let i = 0; i < 9; i++) c.fillRect(i * 120, 1040 - i * 36, 121, 400);
    disk(245, 868, 96, "#fff");
    c.fillStyle = ink;
    c.fillRect(80, 72, 920, 9);
  }
  c.restore();
}
export function paint(
  canvas: HTMLCanvasElement,
  d: Draft,
  pair: Spec[],
  measureOnly = false,
) {
  const [w, h] = sizes[d.format],
    c = canvas.getContext("2d")!;
  if (!measureOnly) {
    canvas.width = w;
    canvas.height = h;
    artwork(c, w, h, d.design);
  }
  const side = d.design === 1,
    center = d.design === 0;
  const x = side ? w * 0.43 : w * 0.08,
    width = side ? w * 0.49 : w * 0.84;
  const top = h * (center ? 0.34 : side ? 0.09 : 0.12),
    bottom = h * (center ? 0.78 : side ? 0.78 : 0.62);
  const factor =
    (d.scale / 100) * (d.format === 1 ? 1.23 : d.format === 2 ? 1.14 : 1);
  const blocks = [d.title, d.body, d.signature].map((text, i) => {
    const s = pair[i ? 1 : 0];
    const size = Math.round(
      factor * [side ? 144 : 183, 51, 34][i] * (i ? s.size / 22 : s.size / 42),
    );
    const font = s.w + " " + size + "px " + family(s.font);
    const dir = /^\P{Letter}*\p{Script=Arabic}/u.test(text)
      ? "rtl"
      : /\p{Letter}/u.test(text)
        ? "ltr"
        : s.dir === "rtl"
          ? "rtl"
          : "ltr";
    c.font = font;
    c.direction = dir;
    c.textAlign = "left";
    const max = i === 2 ? w * (center ? 0.58 : side ? 0.39 : 0.8) : width;
    const rows = text.trim()
      ? lines(text, max, (line) => c.measureText(isolate(line)).width).map(
          (line) => {
            const run = isolate(line),
              m = c.measureText(run);
            return {
              run,
              left: m.actualBoundingBoxLeft,
              width: m.actualBoundingBoxRight + m.actualBoundingBoxLeft,
              up: m.actualBoundingBoxAscent,
              down: m.actualBoundingBoxDescent,
            };
          },
        )
      : [];
    const step = Math.max(
      size * Math.min(s.line, 1.65),
      ...rows.map((r) => r.up + r.down + size * 0.1),
    );
    const height = rows.length
      ? rows[0].up + step * (rows.length - 1) + rows.at(-1)!.down
      : 0;
    return { rows, font, dir, max, height, step };
  });
  const total =
    blocks[0].height + blocks[1].height + (blocks[1].rows.length ? 48 : 0);
  let y = top + Math.max(0, (bottom - top - total) / 2);
  let overflow = total > bottom - top;
  blocks.forEach(({ rows, font, dir, max, height, step }, i) => {
    if (!rows.length) return;
    if (i === 2) {
      y = h * (center ? 0.86 : side ? 0.84 : 0.66);
      if (height > h * (center ? 0.06 : side ? 0.08 : 0.07)) overflow = true;
    }
    c.font = font;
    c.direction = dir as CanvasDirection;
    c.textAlign = "left";
    c.fillStyle = side ? (i === 2 ? "#5cddd2" : "white") : "#10191d";
    rows.forEach((row, j) => {
      const left = i === 2 && center ? w * 0.34 : x;
      const dx =
        center && i !== 2
          ? (max - row.width) / 2
          : dir === "rtl"
            ? max - row.width
            : 0;
      const baseline = y + rows[0].up + j * step;
      if (
        row.width > max ||
        baseline - row.up < h * 0.07 ||
        baseline + row.down > h * 0.93
      )
        overflow = true;
      if (!measureOnly) c.fillText(row.run, left + dx + row.left, baseline);
    });
    y += height + 48;
  });
  return overflow;
}
