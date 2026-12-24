import { chromium } from "playwright";
import { startInArabic } from "./language.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const [dir, out, step] = process.argv.slice(2);
const build = resolve(dir),
  evidence = resolve(out, step);
mkdirSync(evidence, { recursive: true });
const rewrites = JSON.parse(readFileSync("vercel.json", "utf8")).rewrites;
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  const dest = rewrites.find((r) =>
    new RegExp("^" + r.source + "$").test(url),
  )?.destination;
  const file = resolve(
    build,
    "." + (url === "/" ? "/index.html" : dest || url),
  );
  if (
    !file.startsWith(build + sep) ||
    !existsSync(file) ||
    file.endsWith(sep)
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = readFileSync(file);
    res
      .writeHead(200, {
        "Content-Type":
          {
            ".js": "text/javascript",
            ".html": "text/html",
            ".css": "text/css",
            ".svg": "image/svg+xml",
            ".woff2": "font/woff2",
          }[extname(file)] || "application/octet-stream",
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok, fail) =>
  server.once("error", fail).listen(5712, "127.0.0.1", ok),
);
const root = "http://127.0.0.1:5712",
  errors = [];
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  startInArabic(browser);
  const page = async (width = 390) => {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      hasTouch: width <= 390,
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const p = await context.newPage();
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    return p;
  };
  const snap = async (p, id) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: resolve(evidence, id + ".png"),
      fullPage: true,
    });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      id,
    );
  };
  const p = await page(),
    q = (s) => p.locator(s);
  if (step === "extra") {
    const { measureDraft } = await import("./lab-cost.mjs");
    await measureDraft(page, root, evidence);
    const { round8 } = await import("./round8.mjs");
    mkdirSync("qa/regression-output/round8", { recursive: true });
    await round8(browser, root + "/");
  } else if (step === "conflict") {
    await conflicts({ page, root, snap, evidence });
  } else if (step === "before") {
    assert.equal((await p.request.get(root + "/guide")).status(), 404);
    await p.goto(root + "/");
    await q('nav [href="/guide"]').click();
    await q(".guidePreview").waitFor();
    await snap(p, "guide");
    console.log("Confirmed direct guide 404; client navigation works");
  } else {
    await runTests({ page, p, q, root, snap, evidence, step });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
async function runTests(ctx) {
  const { p, q, root, snap, step } = ctx;
  const goto = async (path) =>
    assert.equal((await p.goto(root + path)).status(), 200);
  await goto("/guide");
  await q(".guidePreview").waitFor();
  await snap(p, "guide");
  const key = "khatt-project-guide-v1";
  const file = "public/fonts/cairo-arabic-wght-normal.woff2";
  const id =
    "khatt-" +
    createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 24) +
    ".woff2";
  const read = () => p.evaluate((k) => localStorage.getItem(k), key);
  await q(".guideControls select").last().selectOption("700");
  await q(".guideControls .dark").dblclick();
  const source = JSON.parse(await read());
  assert.equal(source.revision, 1);
  source.parts[0] = { ...source.parts[0], id, w: 643 };
  await p.evaluate(
    ([k, r]) => localStorage.setItem(k, JSON.stringify(r)),
    [key, source],
  );
  const old = await read();
  await p.reload();
  assert.equal(await q(".guideControls .dark").count(), 0);
  await q(".relinkGuide input").setInputFiles(
    "public/fonts/amiri-arabic-400-normal.woff2",
  );
  await q(".relinkGuide [role=alert]").waitFor();
  assert.equal(await read(), old);
  await q(".relinkGuide input").setInputFiles(file);
  await q(".guidePreview").waitFor();
  assert.equal(await q(".guideControls select").last().inputValue(), "643");
  await q(".guideControls .outline").click();
  assert.match(
    await p.evaluate(() => navigator.clipboard.readText()),
    /font-weight: 643;/,
  );
  await q('[href="/proofs"]').tap();
  await q(".proofText").first().waitFor();
  await p.goBack();
  await q(".guidePreview").waitFor();
  assert.equal(await read(), old);
  await p.evaluate((k) => localStorage.removeItem(k), key);
  await goto("/guide");
  await q(".guidePreview").waitFor();
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error("quota");
    };
  });
  await q(".guideControls .dark").click();
  assert.match(await q(".guideControls [role=status]").textContent(), /تعذر/);
  await p.reload();
  await q(".guidePreview").waitFor();
  await p.evaluate(
    ([k, r]) => localStorage.setItem(k, JSON.stringify(r)),
    [key, source],
  );
  await q(".guideControls .dark").click();
  await q(".guideControls [role=alert]").waitFor();
  assert.equal(await read(), old);
  await p.evaluate((k) => localStorage.removeItem(k), key);
  let release;
  const delayed = new Promise((ok) => {
    release = ok;
  });
  await p.route("**/fonts/noto-kufi*.woff2", async (r) => {
    await delayed;
    r.continue();
  });
  await p.goto(root + "/proofs", { waitUntil: "domcontentloaded" });
  await q(".labTools").waitFor();
  assert.equal(await q(".proofText").count(), 0);
  release();
  await q(".proofText").first().waitFor();
  await q(".labTools select").selectOption("0");
  await q(".labTools [type=range]").press("Home");
  await q(".proofCases .labWarning").first().waitFor();
  assert.equal(await q(".proofText").count(), 3);
  await snap(p, "proofs");
  await q(".labTools input").first().fill(" ");
  assert.equal(await q(".proofText").count(), 0);
  console.log(
    "PASS guide relink 643, mismatch, save failure, concurrent change, duplicate save, direct routes, delayed fonts, overflow, empty",
  );
  if (step !== "one") await subtitleTests(ctx);
}
async function subtitleTests(ctx) {
  const { p, q, root, snap, step } = ctx;
  assert.equal((await p.goto(root + "/subtitles")).status(), 200);
  const load = async (buffer) =>
    q(".fileCue input").setInputFiles({
      name: "sample.srt",
      mimeType: "text/plain",
      buffer,
    });
  const text = "مَرْحَبًا 24h / ١٢٣ <b> &";
  await load(
    Buffer.from(
      "\ufeff1\r\n00:00:01,000 --> 00:00:04,000\r\n" +
        text +
        "\r\n\r\n\r\n2\r\n00:00:03,000 --> 00:00:05,000\r\nحُرُوفٌ عَرَبِيَّةٌ",
    ),
  );
  await p.waitForFunction(
    (t) => document.querySelector(".cueText").value === t,
    text,
  );
  const warning = q(".capEdit [role=status]"),
    field = q(".cueText"),
    start = q(".timePair input").first();
  assert.match(await warning.textContent(), /تداخل 1 ث/);
  await load(
    Buffer.from("1\n00:00:01,000 --> 24:00:00,000\nShould not replace"),
  );
  await q(".captions [role=alert]").waitFor();
  assert.equal(await field.inputValue(), text);
  await load(Buffer.from([255, 255]));
  await q(".captions [role=alert]").waitFor();
  assert.equal(await field.inputValue(), text);
  await snap(p, "bad-file");
  await q(".cueList button").last().tap();
  await start.fill("00:00:04.000");
  assert.equal(await warning.textContent(), "");
  await q(".undoCue").tap();
  assert.equal(await start.inputValue(), "00:00:03.000");
  await q(".cueList button").first().tap();
  await field.focus();
  await field.evaluate((el) => el.setSelectionRange(2, 5));
  await q(".capSwitch button").last().tap();
  await q(".capScreen .row button").nth(1).tap();
  assert.equal(await q(".filmInner p").innerText(), text);
  assert.equal(await q(".filmInner b").count(), 0);
  await q(".playCues").tap();
  await p.waitForTimeout(200);
  await q(".playCues").tap();
  assert.notEqual(
    await q(".capScreen .row bdi").last().innerText(),
    "00:00:01.000",
  );
  await snap(p, "portrait");
  await q(".capSwitch button").first().tap();
  await p.waitForFunction(() => document.activeElement.className === "cueText");
  assert.deepEqual(
    await field.evaluate((el) => [el.selectionStart, el.selectionEnd]),
    [2, 5],
  );
  await field.fill("سَطْرٌ\nثَانٍ\nثَالِث");
  assert.match(await warning.innerText(), /الأسطر 3/);
  await q(".splitCue").tap();
  await q(".splitPreview button").tap();
  assert.equal(await q(".cueList button").count(), 3);
  assert.equal(await q(".timePair input").last().inputValue(), "");
  await q(".undoCue").tap();
  assert.equal(await field.inputValue(), "سَطْرٌ\nثَانٍ\nثَالِث");
  await q(".undoCue").tap();
  assert.equal(await field.inputValue(), text);
  await q(".addCue").tap();
  await field.fill("manual");
  await q(".undoCue").tap();
  await q(".undoCue").tap();
  await p.evaluate(() => {
    window.parentStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw Error("quota");
    };
  });
  await q(".saveCues").tap();
  await q(".captions [role=alert]").waitFor();
  assert.equal(await field.inputValue(), text);
  await p.evaluate(() => {
    Storage.prototype.setItem = window.parentStorage;
  });
  await q(".saveCues").tap();
  await p.reload();
  assert.equal(await field.inputValue(), text);
  await q(".lang").tap();
  await q(".cueList button").last().tap();
  await start.fill("00:00:04.000");
  assert.equal(await warning.textContent(), "");
  await q(".saveCues").tap();
  await q("header .logo").tap();
  await p.goBack();
  assert.equal(await start.inputValue(), "00:00:04.000");
  console.log(
    "PASS SRT, failed import retained, 1s overlap, time edit + undo, mixed text, portrait, playback, caret, split, manual add, tab save, back",
  );
  if (step !== "two") await handoffTests(ctx);
}
async function handoffTests({ p, q, root, snap, page, evidence, step }) {
  await q('.guideMenu [href="/handoff"]').tap();
  const download = async (selector, name) => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      q(selector).press("Enter"),
    ]);
    const file = resolve(evidence, name);
    await d.saveAs(file);
    return readFileSync(file, "utf8");
  };
  const vtt = await download(".vttFile", "edited.vtt");
  assert.ok(
    vtt.includes("00:00:04.000 --> 00:00:05.000") &&
      vtt.includes("مَرْحَبًا 24h / ١٢٣ &lt;b&gt; &amp;"),
  );
  const parsed = await p.evaluate(async (text) => {
    const video = document.createElement("video"),
      track = document.createElement("track");
    video.append(track);
    track.track.mode = "hidden";
    const done = new Promise((ok, bad) => {
      track.onload = ok;
      track.onerror = bad;
    });
    track.src = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
    await done;
    return Array.from(track.track.cues, (c) => [
      c.startTime,
      c.endTime,
      c.getCueAsHTML().textContent,
    ]);
  }, vtt);
  assert.deepEqual(parsed, [
    [1, 4, "مَرْحَبًا 24h / ١٢٣ <b> &"],
    [4, 5, "حُرُوفٌ عَرَبِيَّةٌ"],
  ]);
  const css = await download(".cssFile", "edited.css");
  assert.ok(
    css.includes(".khatt-button") &&
      css.includes("video::cue") &&
      !css.includes("base64"),
  );
  assert.ok(
    (await download(".reportFile", "review.txt")).includes("No warnings"),
  );
  await snap(p, "handoff");
  let clicks = 0;
  p.on("download", () => clicks++);
  await q(".cssFile").dblclick();
  await p.waitForTimeout(250);
  assert.equal(clicks, 1);
  await p.goBack();
  await q(".timePair input").first().fill("24:00:00.000");
  assert.ok(await q(".playCues").isDisabled());
  await q("header .red").tap();
  await q(".handoff [role=alert]").waitFor();
  await snap(p, "invalid-time");
  assert.ok(await q(".vttFile").isDisabled());
  await p.goBack();
  await q(".undoCue").tap();
  await q(".removeCue").tap();
  await q(".removeCue").tap();
  await q("header .red").tap();
  assert.ok(await q(".vttFile").isDisabled());
  console.log("PASS WebVTT browser parser, CSS, report, empty, invalid time");
  await p.close({ runBeforeUnload: false });
  const poster = await page(390);
  await poster.goto(root + "/posters");
  await poster.locator(".getPoster:enabled").waitFor();
  const expected = await poster
    .locator(".previewSizes canvas")
    .evaluateAll((nodes) => nodes.map((c) => c.toDataURL().split(",")[1]));
  assert.equal(expected.length, 3);
  const digests = expected.map((data, i) => [
    i,
    createHash("sha256").update(Buffer.from(data, "base64")).digest("hex"),
  ]);
  await poster.locator(".packTrigger").tap();
  const [zip] = await Promise.all([
    poster.waitForEvent("download"),
    poster.locator(".packDownload").tap(),
  ]);
  const path = resolve(evidence, "posters.zip");
  await zip.saveAs(path);
  execFileSync("python", [
    "-B",
    "qa/check_pack.py",
    path,
    JSON.stringify(digests),
  ]);
  await poster.close();
  console.log(
    "PASS independent zipfile, CRC, dimensions, three matching canvas SHA-256",
  );
  if (step === "three") return;
  await conflicts({ page, root, snap, evidence });
  const results = [];
  for (const w of [360, 390, 768, 1440])
    for (const lang of ["ar", "en"]) {
      const b = await page(w);
      for (const [path, ready] of [
        ["guide", ".guidePreview"],
        ["proofs", ".proofText"],
        ["subtitles", ".playCues:enabled"],
        ["handoff", ".vttFile:enabled"],
      ]) {
        const started = performance.now();
        assert.equal((await b.goto(root + "/" + path)).status(), 200);
        await b.locator(ready).first().waitFor({ state: "attached" });
        const elapsed = Math.round(performance.now() - started);
        if (lang === "en") await b.locator(".lang").press("Enter");
        assert.equal(await b.locator("html").getAttribute("lang"), lang);
        if (path === "proofs")
          await b.locator(".labTools select").selectOption("1");
        if (path === "subtitles" && w < 740)
          await b.locator(".capSwitch button").last().tap();
        await snap(b, path + "-" + lang + "-" + w);
        const bytes = await b.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .reduce((n, r) => n + r.encodedBodySize, 0),
        );
        results.push({ w, lang, path, elapsed, bytes });
      }
      await b.close();
    }
  writeFileSync(
    resolve(evidence, "metrics.json"),
    JSON.stringify(results, null, 2),
  );
  console.log(
    "PASS 32 visual checks; slowest local page",
    results.sort((a, b) => b.elapsed - a.elapsed)[0],
  );
}
async function conflicts({ page, root, snap, evidence }) {
  const a = await page(1440),
    b = await a.context().newPage();
  b.setDefaultTimeout(15000);
  b.on("pageerror", (e) => errors.push(e.message));
  const key = "khatt-project-guide-v1";
  const path = "public/fonts/cairo-arabic-wght-normal.woff2";
  const id = (file) =>
    "khatt-" +
    createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 24) +
    ".woff2";
  const upload = async (tab, file) => {
    await tab.locator("header .logo").click();
    await tab.locator(".importFont:visible").first().click();
    const dlg = tab.locator("dialog[open]");
    await dlg.locator("input[type=file]").setInputFiles(file);
    await dlg.locator("input[type=checkbox]").check();
    await dlg.locator(".red").click();
    await dlg.waitFor({ state: "hidden" });
  };
  await a.goto(root + "/subtitles");
  const field = a.locator(".cueText");
  const old = await field.inputValue();
  await field.fill("مُسَوَّدَةٌ 24h ١٢٣");
  await a.locator('.guideMenu [href="/guide"]').click();
  await b.goto(root + "/guide");
  await b.locator(".guideControls .dark:enabled").click();
  const raw = await b.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  raw.title = "Local";
  raw.parts[0] = { ...raw.parts[0], w: 643, id: id(path) };
  await b.evaluate(
    (r) => localStorage.setItem("khatt-recipes-v1", JSON.stringify([r])),
    raw,
  );
  await upload(b, path);
  await b.locator('header [href="/guide"]').click();
  await b.locator(".guideControls select").first().selectOption("0");
  await b.locator(".guideControls .dark:enabled").click();
  assert.equal(
    await b.locator(".guideControls select").last().inputValue(),
    "643",
  );
  await a.locator(".guideControls select").last().selectOption("700");
  await a.locator(".guideControls .dark:enabled").click();
  await a.locator(".guideControls [role=alert] button").click();
  await a.locator(".relinkGuide input").setInputFiles(path);
  await a.locator(".guidePreview").waitFor();
  assert.equal(
    await a.locator(".guideControls select").last().inputValue(),
    "643",
  );
  await a.locator('.guideMenu [href="/subtitles"]').click();
  assert.equal(await field.inputValue(), "مُسَوَّدَةٌ 24h ١٢٣");
  await a.locator(".undoCue").click();
  assert.equal(await field.inputValue(), old);
  await a.locator('.guideMenu [href="/handoff"]').click();
  const [d] = await Promise.all([
    a.waitForEvent("download"),
    a.locator(".cssFile").click(),
  ]);
  await d.saveAs(resolve(evidence, "local.css"));
  const localCSS = readFileSync(resolve(evidence, "local.css"), "utf8");
  assert.match(localCSS, /font-weight: 643;/);
  assert.ok(!localCSS.includes(id(path)) && !localCSS.includes("data:"));
  await b.close();
  const amiri = "public/fonts/amiri-arabic-400-normal.woff2";
  raw.parts[0].id = id(amiri);
  await a.evaluate(
    ([k, r]) => localStorage.setItem(k, JSON.stringify(r)),
    [key, raw],
  );
  await a.goto(root + "/guide");
  await a.locator(".relinkGuide").waitFor();
  await upload(a, amiri);
  await a.locator(".editor h1").waitFor();
  await a.locator('header [href="/guide"]').click();
  await a.locator(".invalidGuide").waitFor();
  await snap(a, "invalid-weight");
  assert.deepEqual(
    await a.evaluate((k) => JSON.parse(localStorage.getItem(k)), key),
    raw,
  );
  await a.locator("header .logo").click();
  await a.locator(".editor h1").waitFor();
  await a.close();
  console.log(
    "PASS two tabs, relink retained unsaved cue + undo, local CSS, hidden guide unsupported weight did not interrupt editor",
  );
}
