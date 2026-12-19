export type Cue = { start: string; end: string; text: string };
export const maxCues = 150,
  maxChars = 500,
  maxBytes = 256 * 1024;
export const demo: Cue[] = [
  {
    start: "00:00:01.000",
    end: "00:00:04.000",
    text: "مَدِينَةُ الحُرُوفِ · 24h / ١٢٣",
  },
  { start: "00:00:03.000", end: "00:00:05.000", text: "بَيْنَ السُّطُورِ حِكَايَةٌ" },
];
export function millis(value: string) {
  const parts = /^(\d{2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
  if (!parts) return NaN;
  const [, h, m, s, ms] = parts.map(Number);
  return h < 24 ? ((h * 60 + m) * 60 + s) * 1000 + ms : NaN;
}
export function clock(n: number) {
  if (!Number.isFinite(n) || n < 0 || n >= 86400000) return "";
  return new Date(n).toISOString().slice(11, 23);
}
export function parseSRT(bytes: ArrayBuffer): Cue[] {
  if (!bytes.byteLength || bytes.byteLength > maxBytes) throw Error("size");
  const mark =
    new DataView(bytes).byteLength >= 2 ? new DataView(bytes).getUint16(0) : 0;
  const raw = new TextDecoder(
    mark === 65534 ? "utf-16le" : mark === 65279 ? "utf-16be" : "utf-8",
    { fatal: true },
  )
    .decode(bytes)
    .replace(/\r\n?/g, "\n");
  if (/[\0-\x08\x0b-\x1f\ufffd]/.test(raw)) throw Error("encoding");
  const rows = raw.split("\n");
  const result: Cue[] = [];
  let i = 0;
  while (i < rows.length) {
    if (!rows[i].trim()) {
      i++;
      continue;
    }
    if (/^\d+$/.test(rows[i].trim())) i++;
    const match =
      /^\s*(\d\d:\d\d:\d\d[,.]\d{3})\s*-->\s*(\d\d:\d\d:\d\d[,.]\d{3})\s*$/.exec(
        rows[i++] || "",
      );
    if (
      !match ||
      !Number.isFinite(millis(match[1])) ||
      !Number.isFinite(millis(match[2]))
    )
      throw Error("format");
    const lines = [];
    while (i < rows.length && rows[i].trim()) {
      if (rows[i].includes("-->")) throw Error("format");
      lines.push(rows[i++]);
    }
    const text = lines.join("\n");
    if (!text || text.length > maxChars || result.length >= maxCues)
      throw Error("limit");
    result.push({
      start: match[1].replace(",", "."),
      end: match[2].replace(",", "."),
      text,
    });
  }
  if (!result.length) throw Error("empty");
  return result;
}
export function timing(cues: Cue[]) {
  const rows = cues.map((c) => {
    const start = millis(c.start),
      end = millis(c.end);
    return {
      start,
      end,
      invalid: !(end > start),
      empty: c.text.split("\n").some((l) => !l.trim()),
      overlap: 0,
    };
  });
  for (const a of rows)
    for (const b of rows) {
      if (a === b || a.invalid || b.invalid) continue;
      a.overlap = Math.max(
        a.overlap,
        Math.min(a.end, b.end) - Math.max(a.start, b.start),
      );
    }
  return rows;
}
// A proposed boundary is never a new timestamp. The author must supply it.
export function splitAtWord(text: string) {
  const gaps = Array.from(text.matchAll(/\s+/gu)).filter(
    (m) => m.index > 0 && m.index + m[0].length < text.length,
  );
  const best = gaps.sort(
    (a, b) =>
      Math.abs(a.index - text.length / 2) - Math.abs(b.index - text.length / 2),
  )[0];
  return best
    ? [text.slice(0, best.index), text.slice(best.index + best[0].length)]
    : null;
}

export function canDeliver(cues: Cue[]) {
  const rows = timing(cues);
  return (
    rows.length > 0 &&
    rows.every(
      (r, i) =>
        !r.invalid &&
        !r.empty &&
        (!i || r.start >= rows[i - 1].start) &&
        !cues[i].text.includes("\0"),
    )
  );
}
export function webVTT(cues: Cue[]) {
  if (!canDeliver(cues)) throw Error("Invalid cues");
  return (
    "WEBVTT\n\n" +
    cues
      .map((c) => {
        const text = c.text
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        return (
          clock(millis(c.start)) +
          " --> " +
          clock(millis(c.end)) +
          "\n" +
          text +
          "\n"
        );
      })
      .join("\n")
  );
}
