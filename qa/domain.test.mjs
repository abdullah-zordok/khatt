import test from "node:test";
import { repairPlan, fitScale, lines, sizes } from "../poster.ts";
test("poster word boundaries and combining marks", () => {
  assert.deepEqual(
    lines("لُغَةٌ حَيَّةٌ\n𞸀", 3, (s) => s.length),
    ["لُغَةٌ", "حَيَّةٌ", "𞸀"],
  );
});
test("poster sizing and impossible fits", () => {
  assert.equal(
    fitScale((n) => n <= 84),
    84,
  );
  assert.equal(
    fitScale(() => false),
    null,
  );
  assert.equal(
    fitScale(() => true),
    150,
  );
  assert.deepEqual(sizes, [
    [1080, 1080],
    [1080, 1920],
    [1920, 1080],
  ]);
});
import assert from "node:assert/strict";
import {
  valid,
  initial,
  change,
  css,
  wrap,
  contrast,
  weight,
} from "../domain.ts";
test("settings validation", () => {
  assert.ok(valid(initial));
  for (const p of [
    { text: "a".repeat(301) },
    { font: 10 },
    { font: 5 },
    { dir: "auto" },
    { ink: "red" },
    { line: 4 },
    { v: 2 },
    { w: 999 },
  ])
    assert.equal(valid({ ...initial, ...p }), false);
});
test("real weights", () => {
  assert.equal(weight(0, 900), 700);
  assert.equal(weight(2, 649), 700);
  assert.equal(weight(5, 600), 400);
  assert.doesNotMatch(css(change(initial, 5)), /wght|650/);
});
test("preserves graphemes and explicit breaks", () => {
  assert.deepEqual(
    wrap("لُغَةٌ\nABC", 2, (t) => t.length),
    ["لُ", "غَ", "ةٌ", "AB", "C"],
  );
});
test("contrast", () =>
  assert.equal(contrast({ ...initial, ink: "#000000" }), 21));
import { isolate } from "../domain.ts";
import { parseRecipe, defaults, resolveRecipe, pairCSS } from "../recipes.ts";
test("isolate mixed run only in presentation", () => {
  const text = "لُغَةٌ حيّة 2026 / Font";
  assert.deepEqual(
    wrap(text, 12, (s) => s.length),
    ["لُغَةٌ حيّة", "2026 / Font"],
  );
  assert.equal(isolate(text), "لُغَةٌ حيّة \u20662026 / Font\u2069");
});
test("recipe roundtrip, rejects unsupported weight, strips unrelated data", () => {
  const test = parseRecipe({ ...defaults, file: "ignore" });
  assert.deepEqual(test, defaults);
  assert.match(pairCSS(test), /\.khatt-body/);
  assert.throws(() =>
    parseRecipe({
      ...test,
      parts: [{ ...test.parts[0], w: 999 }, test.parts[1]],
    }),
  );
  assert.throws(
    () =>
      resolveRecipe({
        ...test,
        parts: [{ ...test.parts[0], id: "khatt-missing.ttf" }, test.parts[1]],
      }),
    /khatt-missing/,
  );
});
import {
  typeScale,
  systemDefault,
  parseSystem,
  systemCSS,
  switchFamily,
} from "../system.ts";
import { builtins } from "../domain.ts";
test("new families and legacy recipe", () => {
  assert.equal(builtins, 10);
  assert.equal(weight(6, 510), 400);
  assert.equal(weight(7, 650), 700);
  assert.equal(weight(8, 925), 800);
  assert.equal(weight(9, 299), 300);
  assert.equal(
    parseSystem(systemDefault).recipe.parts[0].id,
    "noto-kufi-arabic",
  );
  assert.equal(switchFamily(systemDefault, 0, 6).recipe.parts[0].w, 700);
});
test("fluid limits and linear midpoint", () => {
  for (const width of [320, 800, 1280]) {
    const scale = typeScale({ ...systemDefault, width });
    assert.equal(scale.length, 4);
    for (const s of scale)
      assert.equal(
        s.px,
        width === 320 ? s.min : width === 1280 ? s.max : (s.min + s.max) / 2,
      );
  }
  assert.equal(systemCSS(systemDefault).match(/clamp\(/g).length, 4);
});
test("reject corrupt system settings and missing references", () => {
  for (const patch of [
    { scale: 0 },
    { width: 1281 },
    { template: 3 },
    { v: 0 },
    { recipe: {} },
    {
      recipe: {
        ...defaults,
        parts: [
          { ...defaults.parts[0], id: "khatt-missing.woff2" },
          defaults.parts[1],
        ],
      },
    },
  ])
    assert.throws(() => parseSystem({ ...systemDefault, ...patch }));
});
import {
  loadShelf,
  shelfKey,
  previousKey,
  revise,
  missing,
  commit,
  comparison,
} from "../library.ts";
function memory() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
}
test("migrate once without losing the old system, even if the library is emptied", () => {
  const store = memory();
  store.setItem(previousKey, JSON.stringify(systemDefault));
  const before = loadShelf(store);
  assert.deepEqual(before.items[0].config, systemDefault);
  assert.deepEqual(loadShelf(store), before);
  const removed = revise(before, { type: "remove", id: "legacy" });
  commit(store, before, removed);
  assert.deepEqual(loadShelf(store).items, []);
  assert.deepEqual(revise(loadShelf(store), { type: "undo" }), before);
  assert.equal(store.getItem(previousKey), JSON.stringify(systemDefault));
  assert.throws(() => commit(store, before, before), /conflict/);
});
test("a copied system has independent data and a shared preview keeps both intact", () => {
  const original = { id: "one", config: systemDefault, name: "Original" };
  const copy = { ...original, id: "two" };
  const shelf = revise(
    { v: 2, items: [original] },
    { type: "add", entry: copy },
  );
  shelf.items[0].config.recipe.parts[0].size = 80;
  assert.equal(original.config.recipe.parts[0].size, 42);
  const both = comparison(...shelf.items, 390, 2);
  assert.ok(both.every((s) => s.width === 390 && s.template === 2));
  assert.equal(original.config.template, 0);
  assert.throws(() => comparison(original, original, 390, 2));
});
test("preserve unresolved imported references but never their files or invalid storage", () => {
  const store = memory(),
    config = structuredClone(systemDefault);
  config.recipe.parts[1].id = "khatt-abc.woff2";
  config.file = "NEVER";
  store.setItem(previousKey, JSON.stringify(config));
  const shelf = loadShelf(store);
  assert.deepEqual(missing(shelf.items[0].config), ["khatt-abc.woff2"]);
  assert.ok(!store.getItem(shelfKey).includes("NEVER"));
  store.setItem(shelfKey, "broken");
  assert.throws(() => loadShelf(store));
  assert.equal(store.getItem(shelfKey), "broken");
});
import { frequencies, analyze, mapKey } from "../coverage.ts";
test("count code points with marks, ignore nonprinting controls and directional isolates", () => {
  const points = frequencies(
    "لُ\nلُ\u200d\u200c\u061c\u2066𞸀𞸀\u2069\ufe0f\u202e",
  );
  assert.deepEqual(
    points.map((x) => [x.code, x.count]),
    [
      ["U+0644", 2],
      ["U+064F", 2],
      ["U+1EE00", 2],
    ],
  );
  assert.equal(frequencies("أ").length, 1);
  assert.equal(frequencies("أ").length, 2);
});
test("a broken map is not a missing character; choose a real weight without losing coverage", () => {
  const maps = new Map();
  assert.equal(analyze("x", 0, 500, maps).kind, "unreadable");
  assert.equal(analyze("\u200f\t", 0, 500, maps).kind, "empty");
  maps.set(mapKey(0, 500), new Set([97]));
  maps.set(mapKey(1, 500), new Set([98, 99]));
  maps.set(mapKey(2, 700), new Set([97, 98]));
  maps.set(mapKey(2, 400), new Set([97, 98, 99]));
  const result = analyze("abbc", 0, 600, maps);
  assert.equal(result.lost, 3);
  assert.deepEqual(
    result.options.map((x) => [x.font, x.w, x.remaining]),
    [
      [2, 400, 0],
      [2, 700, 1],
    ],
  );
  assert.equal(analyze("abbc", 2, 700, maps).options[0].w, 400);
});
test("actual subsets have different maps at different weights", async () => {
  const { create } = await import("fontkit");
  const { readFileSync } = await import("node:fs");
  const maps = new Map();
  for (const weight of [400, 700]) {
    const data = new Set();
    for (const subset of ["arabic", "latin"]) {
      const face = create(
        readFileSync(
          new URL(
            "../public/fonts/amiri-" + subset + "-" + weight + "-normal.woff2",
            import.meta.url,
          ),
        ),
      );
      for (const cp of face.characterSet)
        if (face.hasGlyphForCodePoint(cp)) data.add(cp);
    }
    maps.set(mapKey(2, weight), data);
  }
  const result = analyze("لُغَةٌ 2026 / Font 𞸀𞸀", 2, 700, maps);
  assert.deepEqual(
    result.missing.map((x) => [x.code, x.count]),
    [["U+1EE00", 2]],
  );
  assert.equal(result.options[0].remaining, 0);
});

import {
  editorSystem,
  reviseWork,
  saved,
  openProject,
  readProjects,
  writeProjects,
} from "../projects.ts";
const draft7 = {
  id: "",
  dirty: false,
  name: "",
  revision: "",
  source: "",
  sourceLabel: "",
  title: "عَرَبِيّ",
  body: "",
  signature: "",
  design: 1,
  format: 0,
  scale: 100,
  scales: [100, 100, 100],
  system: editorSystem(initial),
};
test("format scale is isolated and words are shared", () => {
  const d = reviseWork(reviseWork(draft7, { scale: 65 }), { format: 2 });
  assert.equal(d.scale, 100);
  assert.deepEqual(d.scales, [65, 100, 100]);
  const item = saved(reviseWork(d, { scale: 127, title: "فَنّ" }), "A");
  assert.equal(openProject(item).scale, 127);
  assert.equal(reviseWork(openProject(item), { format: 0 }).scale, 65);
  assert.deepEqual(draft7.scales, [100, 100, 100]);
  assert.equal(openProject(item).title, "فَنّ");
});
test("projects reject corrupt and stale storage without writes", () => {
  let raw = null;
  const store = { getItem: () => raw, setItem: (_, s) => (raw = s) };
  const item = saved(draft7, "One");
  writeProjects(store, [], [item]);
  const before = raw;
  assert.throws(() => writeProjects(store, [], []));
  assert.equal(raw, before);
  assert.throws(() => saved(draft7, "  "));
  assert.throws(() => saved({ ...draft7, scales: [0, 80, 90] }, "Bad"));
  raw = '{"v":9}';
  assert.throws(() => readProjects(store));
  assert.throws(() => writeProjects(store, [], []));
  assert.equal(raw, '{"v":9}');
});
test("saved projects only keep explicit text and font settings", () => {
  const system = editorSystem({ ...initial, text: "private editor text" });
  const p = saved(
    { ...draft7, system, file: "secret binary", debug: "ignored" },
    "Demo",
  );
  assert.doesNotMatch(
    JSON.stringify(p),
    /private editor|secret binary|ignored/,
  );
  system.recipe.parts[0].w = 550;
  assert.equal(p.system.recipe.parts[0].w, 650);
});

import { archiveName, fileName, pack } from "../pack.ts";
test("poster archive preserves Arabic and removes paths and direction controls", () => {
  assert.equal(
    archiveName("../ مِدَاد \\ :\u202e ١"),
    "khatt-مِدَاد-١-posters.zip",
  );
  assert.equal(archiveName("..."), "khatt-posters.zip");
  assert.equal(new Set([0, 1, 2].map(fileName)).size, 3);
  assert.ok(archiveName("ج".repeat(500)).length < 70);
});
test("ZIP encoding is sequential and stops on failure", async () => {
  const calls = [],
    steps = [];
  await assert.rejects(
    pack(
      [0, 1, 2],
      async (i) => {
        calls.push(i);
        if (i === 1) throw Error("failure");
        return new Blob(["data"], { type: "image/png" });
      },
      (n) => steps.push(n),
    ),
  );
  assert.deepEqual(calls, [0, 1]);
  assert.deepEqual(steps, [1]);
  for (const invalid of [[], [2, 2], [3], [-1]])
    await assert.rejects(
      pack(
        invalid,
        () => {},
        () => {},
      ),
    );
});

import {
  independentName,
  projectJSON,
  parseTransfer,
  readTransfer,
  maxTransfer,
} from "../transfer.ts";
test("transfer v1 strips workspace identifiers and preserves diacritics", () => {
  const p = saved(
    {
      ...draft7,
      sourceLabel: "private system",
      system: {
        ...draft7.system,
        recipe: { ...draft7.system.recipe, title: "private recipe" },
      },
    },
    "صَفْحَة",
  );
  const json = projectJSON(p),
    restored = parseTransfer(json);
  assert.equal(restored.title, p.title);
  assert.deepEqual(restored.scales, p.scales);
  assert.ok(
    !json.includes(p.id) &&
      !json.includes(p.revision) &&
      !json.includes("private"),
  );
  assert.equal(projectJSON(restored), json);
});
test("strict project format rejects unsupported, malformed and unbounded input", async () => {
  const sample = projectJSON(saved(draft7, "Poster"));
  for (const mutate of [
    (r) => (r.kind = "recipe"),
    (r) => (r.version = 2),
    (r) => (r.project.title = "x".repeat(301)),
    (r) => (r.project.design = 3),
    (r) => (r.project.format = -1),
    (r) => (r.project.scales = [1, 2, 3]),
    (r) => (r.project.scales = [100, 100, 100, 100]),
    (r) => (r.project.typography.scale = 999),
    (r) => (r.project.typography.parts[0].file = "bytes"),
    (r) => (r.project.typography.parts[0].id = "random-font"),
    (r) => (r.project.typography.parts[0].line = 0),
    (r) => (r.project.typography.parts[0].w = 1001),
    (r) => (r.project.name = null),
    (r) => (r.project.typography.dir = "auto"),
    (r) => (r.project.signature = "\ud800"),
    (r) => delete r.project.body,
  ]) {
    const obj = JSON.parse(sample);
    mutate(obj);
    assert.throws(() => parseTransfer(JSON.stringify(obj)));
  }
  await assert.rejects(
    readTransfer(new File([new Uint8Array([255, 255])], "bad.json")),
  );
  await assert.rejects(
    readTransfer(new File(["x".repeat(maxTransfer + 1)], "bad.json")),
    /size/,
  );
  assert.throws(() => parseTransfer("{"));
});
test("safe independent names with case, Arabic and long names", () => {
  assert.equal(independentName("../ مِدَاد \u202E", ["مِدَاد"]), "مِدَاد (2)");
  assert.equal(independentName("A", ["a", "a (2)"]), "A (3)");
  assert.equal(independentName("CON", []), "_CON");
  const name = "خ".repeat(64);
  assert.equal(independentName(name, [name]).length, 64);
});

import { fontChanged, nextSize, coverageFor } from "../comparison.ts";
test("comparison detects different font ids even with the same abbreviated name", () => {
  const a = structuredClone(draft7),
    b = structuredClone(draft7);
  assert.equal(fontChanged(a, b), false);
  a.system.recipe.parts[0].id = "khatt-12345678aaaaaaaaaaaaaaaa.woff2";
  b.system.recipe.parts[0].id = "khatt-12345678bbbbbbbbbbbbbbbb.woff2";
  assert.ok(fontChanged(a, b));
});
test("comparison arrow direction wraps at both ends", () => {
  assert.equal(nextSize(0, "ArrowLeft", false), 2);
  assert.equal(nextSize(0, "ArrowRight", true), 2);
  assert.equal(nextSize(2, "ArrowLeft", true), 0);
  assert.equal(nextSize(2, "Home", false), 0);
  assert.equal(nextSize(0, "End", false), 2);
});
test("comparison separates missing glyph counts from unavailable maps", () => {
  const p = { ...draft7, title: "لُغَةٌ", body: "🪐🪐", signature: "🪐" };
  assert.equal(coverageFor(p, new Map()), null);
  const map = new Map([
    [
      "noto-naskh-arabic-wght",
      new Set(Array.from(p.title, (c) => c.codePointAt(0))),
    ],
  ]);
  assert.deepEqual(coverageFor(p, map), ["U+1FA90 × 3"]);
});

import { combine, differences, fields as editFields } from "../selective.ts";
test("selective transfer keeps identities, title marks and format scales isolated", () => {
  const base = saved(
    {
      ...draft7,
      format: 2,
      title: "مَدَى",
      body: "أ",
      signature: "2026",
      scales: [88, 112, 88],
    },
    "Draft",
  );
  const file = saved(
    {
      ...draft7,
      format: 1,
      title: "مَدًى 2026 / Font",
      body: "ب",
      signature: "2001",
      scales: [150, 30, 100],
      system: systemDefault,
      design: 2,
    },
    "File",
  );
  const before = JSON.stringify([base, file]);
  assert.equal(differences(base, base).length, 0);
  assert.equal(differences(base, file).length, 8);
  for (let mask = 0; mask < 256; mask++) {
    const pick = editFields.filter((_, i) => mask & (1 << i));
    const result = combine(base, file, pick);
    for (const key of ["title", "body", "signature", "design"])
      assert.equal(result[key], (pick.includes(key) ? file : base)[key]);
    assert.deepEqual(
      result.system,
      pick.includes("type") ? file.system : base.system,
    );
    assert.deepEqual(
      result.scales,
      ["square", "story", "wide"].map(
        (k, i) => (pick.includes(k) ? file : base).scales[i],
      ),
    );
    assert.equal(result.format, base.format);
    assert.equal(result.id, "");
    result.scales[0] = 50;
    result.system.recipe.parts[0].size = 96;
  }
  assert.equal(JSON.stringify([base, file]), before);
});

test("one-point search includes odd scales and never enlarges in batch", () => {
  assert.equal(
    fitScale((n) => n <= 103),
    103,
  );
  const scales = Object.freeze([108, 150, 99]);
  const plan = repairPlan(
    scales,
    [true, false, true],
    [true, true, false],
    (i, n) => {
      assert.equal(i, 0);
      assert.ok(n < 108);
      return n === 105 || n === 90;
    },
  );
  assert.deepEqual(plan, [{ i: 0, before: 108, after: 105 }]);
  assert.deepEqual(
    repairPlan(
      [30, 31, 150],
      [true, true, true],
      [true, true, true],
      (i, n) => i === 1 && n === 30,
    ),
    [
      { i: 0, before: 30, after: null },
      { i: 1, before: 31, after: 30 },
      { i: 2, before: 150, after: null },
    ],
  );
});

import { parseList, seriesName } from "../series.ts";
import { zipImages } from "../pack.ts";
test("series keeps duplicate and marked lines, counts blanks and rejects excess", () => {
  const a = parseList("  مَدًى \r\n \nمَدًى\u2028Font 2026");
  assert.deepEqual(a.titles, ["مَدًى", "مَدًى", "Font 2026"]);
  assert.equal(a.blanks, 1);
  for (const s of ["", "  \t\r\n", "\u200d", "x".repeat(301), "X\n".repeat(9)])
    assert.equal(parseList(s).valid, false);
  assert.ok(parseList(("X".repeat(300) + "\n").repeat(8)).valid);
});
test("24 unique numbered files, invalid names refused, serial export", async () => {
  const names = Array.from({ length: 24 }, (_, i) =>
    seriesName(Math.floor(i / 3), i % 3),
  );
  assert.equal(new Set(names).size, 24);
  assert.throws(() => seriesName(8, 0));
  let pending = false,
    done = 0;
  const encode = async () => {
    assert.ok(!pending);
    pending = true;
    await Promise.resolve();
    pending = false;
    return new Blob(["x"], { type: "image/png" });
  };
  await zipImages(names, encode, (n) => (done = n));
  assert.equal(done, 24);
  for (const invalid of [
    [],
    ["../x.png"],
    [names[0], names[0]],
    [...names, "x.png"],
  ])
    await assert.rejects(zipImages(invalid, encode, () => {}));
});

import { reconcile } from "../series.ts";
test("back preserves repeated titles, fit and exclusions without leaking to new items", () => {
  const prev = [
    { title: "نُور", include: false, scales: [99, 90, 81] },
    { title: "نُور", include: true, scales: [51, 61, 70] },
  ];
  const base = [100, 100, 100];
  const rows = reconcile(["نُور", "مَدَى", "نُور"], prev, base);
  assert.deepEqual(rows, [
    prev[0],
    { title: "مَدَى", include: true, scales: base },
    prev[1],
  ]);
  assert.equal(prev.length, 2);
});

import { faceMatches, metrics } from "../wrapMetrics.ts";
import { sampleRules, css as wrapCSS, initial as wrapSpec } from "../domain.ts";
test("proof authoring uses the copied rules and full size", () => {
  const sample = { ...wrapSpec, text: "مَدًى 2026", size: 173 };
  assert.ok(wrapCSS(sample).includes(sampleRules(sample)));
  assert.match(sampleRules(sample), /font-size: 173px;/);
  assert.match(sampleRules(sample), /overflow-wrap: anywhere/);
});
test("matching face and requested weight are required, fractional line boxes rounded", () => {
  assert.ok(faceMatches("Noto", "400 700", '"Noto"', 650));
  assert.ok(!faceMatches("Noto", "400", '"Noto"', 650));
  assert.ok(!faceMatches("Noto Latin", "400 700", '"Noto"', 650));
  assert.deepEqual(metrics(154.18, 51.4, 0), { lines: 3, overflow: 0 });
  assert.deepEqual(metrics(30, 30, 17), { lines: 1, overflow: 17 });
  assert.throws(() => metrics(0, 30, 0));
});

import { scanSizes } from "../fitTitle.ts";
test("shared maximum examines the full integer range even with discontinuities", async () => {
  const scan = (sync) =>
    scanSizes(
      2,
      sync,
      1,
      (n) => [
        { lines: n === 318 || n <= 40 ? 1 : 2, overflow: 0 },
        { lines: 1, overflow: n > 50 ? 1 : 0 },
      ],
      new AbortController().signal,
      () => {},
    );
  const a = await scan(true),
    b = await scan(false);
  assert.deepEqual(
    a.map((x) => x.size),
    [40, 40],
  );
  assert.deepEqual(
    b.map((x) => x.size),
    [318, 50],
  );
  assert.equal(a[0].larger.lines, 2);
});
test("fit endpoints, impossible and cancellation", async () => {
  const test = async (max, signal = new AbortController().signal) =>
    (
      await scanSizes(
        1,
        true,
        1,
        (n) => [{ lines: n <= max ? 1 : 2, overflow: 0 }],
        signal,
        () => {},
      )
    )[0];
  assert.equal((await test(320)).size, 320);
  assert.equal((await test(16)).size, 16);
  assert.equal(await test(15), null);
  await assert.rejects(test(320, AbortSignal.abort()));
});

import { lineWidths, sameWidths } from "../balanceMetrics.ts";
test("bidi runs on a line form one span, hard blank lines retained", () => {
  const rect = (left, right, top) => ({ left, right, top, bottom: top + 10 });
  assert.deepEqual(
    lineWidths([rect(50, 60, 0), rect(3, 42, 0), rect(12, 20, 41)], 0, 20, 3),
    { widths: [57, 0, 8], last: 8, spread: 57 },
  );
  assert.equal(lineWidths([], 0, 20, 1), null);
  assert.equal(lineWidths([rect(0, 30, 52)], 0, 20, 2), null);
  assert.ok(sameWidths([15.2, 41.4], [15, 41]));
  assert.ok(!sameWidths([15, 41], [15, 40]));
});
test("wrap overrides follow pre-wrap without changing existing CSS", () => {
  for (const method of ["balance", "wrap"]) {
    const css = wrapCSS(wrapSpec, method);
    assert.ok(css.endsWith("text-wrap: " + method + ";\n}"));
    assert.ok(css.includes("white-space: pre-wrap;"));
  }
  assert.ok(!wrapCSS(wrapSpec).includes("text-wrap:"));
});

import { weightMemory, withoutMarks } from "../domain.ts";
test("the chosen weight returns after a font that lacks it", () => {
  const naskh = { ...initial, w: 650 };
  const reem = change(naskh, 4);
  assert.equal(reem.w, 400);
  assert.ok(valid(reem));
  assert.equal(change(reem, 0).w, 650);
  assert.equal(change(change(change(naskh, 2), 5), 1).w, 650);
  // An explicit new choice replaces the remembered one.
  assert.equal(change({ ...change(reem, 0), w: 500, wish: 500 }, 0).w, 500);
  // Samples saved before the field existed still load.
  assert.ok(valid(initial));
  assert.equal(valid({ ...initial, wish: "650" }), false);
  const recall = weightMemory();
  assert.equal(recall(0, 4, 650), 400);
  assert.equal(recall(1, 4, 700), 400);
  assert.equal(recall(0, 1, 400), 650);
  assert.equal(recall(0, 1, 300), 300);
  const c = switchFamily(systemDefault, 0, 5, recall);
  assert.equal(c.recipe.parts[0].w, 400);
  assert.equal(switchFamily(c, 0, 1, recall).recipe.parts[0].w, 650);
});
test("only vowel marks are removed, never dots, hamza or madda", () => {
  assert.equal(withoutMarks("مَدِينَةُ الحُرُوفِ"), "مدينة الحروف");
  assert.equal(withoutMarks("ٱلرَّحْمَٰن"), "ٱلرحمن");
  assert.equal(withoutMarks("آأإؤئپچگڭ — Font 2026"), "آأإؤئپچگڭ — Font 2026");
  assert.equal(withoutMarks("ا\u0653ا\u0654ا\u0655"), "ا\u0653ا\u0654ا\u0655");
});
import { kitFiles, localCSS, previewPage, needsFonts } from "../webKit.ts";
import { zipFiles } from "../pack.ts";
import { pairCSS as pairedCSS } from "../recipes.ts";
import { existsSync } from "node:fs";
test("web package lists real files and licences for every built-in font", () => {
  for (let i = 0; i < builtins; i++) {
    const code = css(change(initial, i));
    assert.ok(needsFonts(code));
    const { files, licences } = kitFiles(code);
    assert.equal(files.length, 2);
    assert.equal(licences.length, 1);
    for (const f of [...files, ...licences])
      assert.ok(existsSync(new URL("../public/fonts/" + f, import.meta.url)), f);
    assert.doesNotMatch(localCSS(code), /url\("\//);
  }
  const pair = kitFiles(pairedCSS(defaults));
  assert.equal(pair.files.length, 4);
  assert.equal(pair.licences.length, 2);
  assert.deepEqual(
    kitFiles('@font-face { src: url("/fonts/khatt-0123.woff2"); }'),
    { files: [], licences: [] },
  );
  const page = previewPage(pairedCSS(defaults), "<b>حُروف</b>", "rtl");
  assert.match(page, /class="khatt-title">&lt;b&gt;حُروف/);
  assert.match(page, /class="khatt-body"/);
});
test("package archive refuses unsafe names", async () => {
  const blob = new Blob(["x"]);
  assert.ok((await zipFiles([{ name: "fonts/a.woff2", blob }])).size > 100);
  for (const name of ["../a.css", "/a.css", "a b.css", "fonts\\a.css"])
    await assert.rejects(async () => zipFiles([{ name, blob }]));
});
