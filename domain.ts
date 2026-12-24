export const fonts = [
  {
    id: "noto-naskh-arabic",
    ar: "نوتو نسخ",
    en: "Noto Naskh Arabic",
    by: "The Noto Project Authors",
    range: [400, 700],
    tags: [1, 4],
  },
  {
    id: "noto-kufi-arabic",
    ar: "نوتو كوفي",
    en: "Noto Kufi Arabic",
    by: "Google LLC",
    range: [100, 900],
    tags: [2, 3],
  },
  {
    id: "amiri",
    ar: "أميري",
    en: "Amiri",
    by: "The Amiri Project Authors",
    range: [400, 700],
    tags: [1, 4],
  },
  {
    id: "cairo",
    ar: "القاهرة",
    en: "Cairo",
    by: "The Cairo Project Authors",
    range: [200, 1000],
    tags: [3, 4],
  },
  {
    id: "reem-kufi",
    ar: "ريم كوفي",
    en: "Reem Kufi",
    by: "The Reem Kufi Project Authors",
    range: [400],
    tags: [2, 3],
  },
  {
    id: "lalezar",
    ar: "لاله زار",
    en: "Lalezar",
    by: "The Lalezar Project Authors",
    range: [400],
    tags: [3],
  },
  {
    id: "aref-ruqaa",
    ar: "عارف رقعة",
    en: "Aref Ruqaa",
    by: "The Aref Ruqaa Project Authors",
    range: [400, 700],
    tags: [3, 5],
  },
  {
    id: "el-messiri",
    ar: "المسيري",
    en: "El Messiri",
    by: "The El Messiri Project Authors",
    range: [400, 700],
    tags: [3, 4],
  },
  {
    id: "changa",
    ar: "تشانغا",
    en: "Changa",
    by: "The Changa Project Authors",
    range: [200, 800],
    tags: [2, 3],
  },
  {
    id: "marhey",
    ar: "مرحي",
    en: "Marhey",
    by: "The Marhey Project Authors",
    range: [300, 700],
    tags: [3],
  },
].map((f) => ({ ...f, license: "OFL 1.1" }));
export const builtins = fonts.length;
export const local = (i: number) => i >= builtins;
export const variable = (i: number) =>
  local(i) ? fonts[i].range.length === 2 : [0, 1, 3, 8, 9].includes(i);
export const weight = (i: number, w: number) =>
  variable(i)
    ? Math.max(fonts[i].range[0], Math.min(fonts[i].range[1], w))
    : fonts[i].range.length === 2 && w >= 550
      ? 700
      : fonts[i].range[0];
export const family = (i: number) =>
  local(i)
    ? '"' + fonts[i].id.split(".")[0] + '", sans-serif'
    : '"' + fonts[i].en + '", "' + fonts[i].en + ' Latin", sans-serif';
export function faces(i: number, w: number) {
  const f = fonts[i];
  if (local(i))
    return (
      '@font-face {\n  font-family: "' +
      f.id.split(".")[0] +
      '";\n  font-weight: ' +
      f.range.join(" ") +
      ';\n  src: url("/fonts/' +
      f.id +
      '");\n}'
    );
  return ["arabic", "latin"]
    .map(
      (s) =>
        '@font-face {\n  font-family: "' +
        f.en +
        (s === "latin" ? " Latin" : "") +
        '";\n  font-weight: ' +
        (variable(i) ? f.range.join(" ") : w) +
        ';\n  src: url("/fonts/' +
        f.id +
        "-" +
        s +
        "-" +
        (variable(i) ? "wght" : w) +
        '-normal.woff2") format("woff2");\n  font-display: swap;\n}',
    )
    .join("\n");
}
export const initial = {
  v: 1,
  text: "خَطّ",
  font: 0,
  w: 650,
  size: 220,
  line: 1.7,
  align: "center",
  dir: "rtl",
  ink: "#111111",
  paper: "#ffffff",
};
// `wish` is the weight the person chose. A font without it shows its nearest
// weight in `w`, and the choice returns with the next font that has it.
export type Spec = typeof initial & { wish?: number };
export const change = (s: Spec, font: number): Spec => {
  const wish = s.wish ?? s.w;
  return { ...s, font, w: weight(font, wish), wish };
};
// The same memory for the strict recipe files, which only store `w`.
export function weightMemory() {
  const kept = new Map<number, { shown: number; wish: number }>();
  return (slot: number, font: number, w: number) => {
    const last = kept.get(slot);
    const wish = last?.shown === w ? last.wish : w;
    const shown = weight(font, wish);
    kept.set(slot, { shown, wish });
    return shown;
  };
}
export const within = (n: number, min: number, max: number) =>
  Number.isInteger(n) && n >= min && n <= max;
export function valid(s: any): s is Spec {
  return (
    s?.v === 1 &&
    typeof s.text === "string" &&
    s.text.length <= 300 &&
    within(s.font, 0, fonts.length - 1) &&
    within(s.w, 1, 1000) &&
    weight(s.font, s.w) === s.w &&
    (s.wish === undefined || within(s.wish, 1, 1000)) &&
    within(s.size, 16, 320) &&
    typeof s.line === "number" &&
    s.line >= 1.2 &&
    s.line <= 3 &&
    ["left", "right", "center"].includes(s.align) &&
    ["rtl", "ltr"].includes(s.dir) &&
    [s.ink, s.paper].every(
      (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
    )
  );
}
export type WrapMethod = "wrap" | "balance";
export function css(s: Spec, method?: WrapMethod) {
  return faces(s.font, s.w) + "\n.sample {" + sampleRules(s, method) + "\n}";
}
export function sampleRules(s: Spec, method?: WrapMethod) {
  return (
    "\n  font-family: " +
    family(s.font) +
    ";\n  font-weight: " +
    s.w +
    ";\n  font-size: " +
    s.size +
    "px;\n  line-height: " +
    s.line +
    ";\n  direction: " +
    s.dir +
    ";\n  text-align: " +
    s.align +
    ";\n  color: " +
    s.ink +
    ";\n  background: " +
    s.paper +
    ";\n  font-synthesis: none;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;" +
    (method ? "\n  text-wrap: " + method + ";" : "")
  );
}
export function contrast(s: Spec) {
  function lum(c: string) {
    return [1, 3, 5].reduce((sum, n, i) => {
      const v = parseInt(c.slice(n, n + 2), 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][i] *
          (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      );
    }, 0.05);
  }
  const r = lum(s.ink) / lum(s.paper);
  return Math.max(r, 1 / r);
}
// Isolate Latin expressions at paint time only. Never edit the stored sample.
export function isolate(text: string) {
  return text.replace(
    /[A-Za-z0-9]+(?:[ \t]+\/[ \t]+[A-Za-z0-9]+)+/g,
    (run) => "\u2066" + run + "\u2069",
  );
}
// Vowel marks and Quranic signs. Letter dots, hamza and madda are part of the
// letters, so they are not in this set.
const vowels =
  /[\u0610-\u061a\u064b-\u0652\u0656-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed\u08d3-\u08e1\u08e3-\u08ff]/g;
export const withoutMarks = (text: string) => text.replace(vowels, "");
export function wrap(
  text: string,
  width: number,
  measure: (t: string) => number,
) {
  const rows: string[] = [];
  const seg = new Intl.Segmenter("ar", { granularity: "grapheme" });
  for (const paragraph of text.split("\n")) {
    let row = "";
    for (const token of paragraph.match(
      /[A-Za-z0-9]+(?:[ \t]+\/[ \t]+[A-Za-z0-9]+)+|\S+|\s+/gu,
    ) ?? []) {
      if (measure(row + token) <= width) {
        row += token;
        continue;
      }
      if (row.trim()) rows.push(row.trimEnd());
      row = "";
      for (const { segment } of seg.segment(token.trimStart())) {
        if (row && measure(row + segment) > width) {
          rows.push(row);
          row = "";
        }
        row += segment;
      }
    }
    rows.push(row);
  }
  return rows;
}
