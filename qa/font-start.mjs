// node qa/font-start.mjs <build> <output> [test]
// No listener. Every browser request is fulfilled from an isolated Vite build.
import { chromium } from "playwright";
import { startInArabic } from "./language.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const build = resolve(process.argv[2]),
  out = resolve(process.argv[3]);
const origin = "http://127.0.0.1:5712";
const rewrite = new RegExp(
  "^" + JSON.parse(readFileSync("vercel.json")).rewrites[0].source + "$",
);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
startInArabic(browser);
const errors = [];
async function open(width, path, block = () => false) {
  const context = await browser.newContext({
    viewport: { width, height: width > 900 ? 900 : 844 },
    reducedMotion: "reduce",
    hasTouch: width < 768,
    serviceWorkers: "block",
  });
  const requests = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const file = resolve(
      build,
      "." +
        (url.pathname === "/" || rewrite.test(url.pathname)
          ? "/index.html"
          : url.pathname),
    );
    if (!file.startsWith(build + sep)) return route.abort();
    if (block(url)) return route.abort();
    const body = readFileSync(file);
    requests.push({ name: url.pathname, bytes: body.length });
    return route.fulfill({ path: file });
  });
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (
        document.querySelector(
          '.board canvas[style*="visible"],.fontStrip,.proofText,.guidePreview,.filmInner p,.handoff .vttFile:enabled',
        )
      ) {
        window.firstPreview = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document, {
      attributes: true,
      subtree: true,
      childList: true,
    });
  });
  assert.equal((await p.goto(origin + path)).status(), 200);
  return { p, context, requests };
}
async function settled(p) {
  await p.evaluate(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    await frame();
    await frame();
    await document.fonts.ready;
    await frame();
    await frame();
    await document.fonts.ready;
  });
}
const rows = [];
async function measure(width, path, attempt) {
  const { p, requests, context } = await open(width, path);
  await p.waitForFunction(() => window.firstPreview > 0);
  await settled(p);
  await p.waitForTimeout(350);
  await settled(p);
  const info = await p.evaluate(() => ({
    first: Math.round(window.firstPreview),
    faces: [...document.fonts].filter((f) => f.status === "loaded").length,
    visible: [...document.querySelectorAll(".entry,.fontStrip")].filter(
      (el) => el.getBoundingClientRect().top < innerHeight,
    ).length,
    canvas: document.querySelector(".board canvas")?.toDataURL(),
    overflow: document.documentElement.scrollWidth - innerWidth,
  }));
  const fonts = requests.filter((f) => f.name.endsWith(".woff2"));
  const total = (files) => files.reduce((n, f) => n + f.bytes, 0);
  const { canvas, ...metrics } = info;
  assert.equal(metrics.overflow, 0);
  const row = {
    width,
    path,
    attempt,
    ...metrics,
    count: fonts.length,
    fontBytes: total(fonts),
    total: total(requests),
    canvas: canvas && createHash("sha256").update(canvas).digest("hex"),
    fonts: fonts.map((f) => f.name),
  };
  rows.push(row);
  if (!attempt) {
    console.log(
      width,
      path,
      row.count,
      row.fontBytes,
      row.total,
      row.visible,
      "visible",
    );
    await p.screenshot({
      path: resolve(out, (path.slice(1) || "editor") + width + ".png"),
    });
  }
  await context.close();
}
try {
  if (process.argv[4] === "numbers") {
    const { checkNumbers } = await import("./numbers-browser.mjs");
    await checkNumbers(open, settled, out);
  } else if (process.argv[4] === "batch") {
    const { checkBatch } = await import("./batch-browser.mjs");
    await checkBatch(open, settled, out);
  } else if (process.argv[4] === "test") {
    await retryGuide();
    await flows();
  } else {
    for (const width of [390, 1440]) {
      for (const path of ["/", "/fonts", "/proofs"]) {
        for (let i = 0; i < 3; i++) await measure(width, path, i);
      }
    }
    writeFileSync(resolve(out, "requests.json"), JSON.stringify(rows, null, 2));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
async function retryGuide() {
  let fail = true;
  const { p, context, requests } = await open(
    390,
    "/proofs",
    (url) => fail && url.pathname.includes("noto-kufi-arabic-arabic"),
  );
  await p.locator(".guideLab [role=alert] button").waitFor();
  assert.equal(await p.locator(".proofText").count(), 0);
  fail = false;
  await p.locator(".guideLab [role=alert] button").tap();
  await settled(p);
  await p.locator(".proofText").first().waitFor();
  assert.equal(
    requests.filter((r) => r.name.includes("noto-kufi-arabic-arabic")).length,
    1,
  );
  assert.equal(
    requests.filter((r) => r.name.includes("cairo-arabic")).length,
    1,
  );
  console.log("Guide recovered after font retry");
  await context.close();
}

async function flows() {
  const text = "بَيْنَ السُّطُورِ 24h / ١٢٣";
  for (const width of [390, 1440]) {
    const { p, context, requests } = await open(width, "/fonts");
    await p.locator(".fontStrip[data-near]").first().waitFor();
    await settled(p);
    const files = () => requests.filter((r) => r.name.endsWith(".woff2"));
    assert.ok(files().length <= 8);
    assert.ok(!files().some((r) => r.name.includes("marhey")));
    await p.locator(".fontStrip .outline").last().focus();
    await p.waitForFunction(() =>
      [...document.fonts].some(
        (f) => f.family.includes("Marhey") && f.status === "loaded",
      ),
    );
    assert.ok(files().some((r) => r.name.includes("marhey")));
    await context.close();
    console.log("PASS on-demand gallery", width);
  }
  for (const width of [360, 390, 768, 1440]) {
    const { p, requests, context } = await open(width, "/");
    const q = (s) => p.locator(s);
    const preview = () => q('.board canvas[style*="visible"]').waitFor();
    const hasFace = (name) => requests.some((r) => r.name.includes(name));
    await preview();
    await settled(p);
    if (width === 390) {
      assert.equal(requests.filter((f) => f.name.endsWith(".woff2")).length, 4);
      assert.ok(!hasFace("marhey"));
    }
    assert.ok(!hasFace("font.worker"));
    const old = await q(".board canvas").evaluate((c) => c.toDataURL());
    if (width < 768) await q(".lang").tap();
    else await q(".lang").press("Enter");
    await q("#sampleInput").fill(text);
    await preview();
    assert.notEqual(
      await q(".board canvas").evaluate((c) => c.toDataURL()),
      old,
    );
    if (await q(".mobile select").isVisible())
      await q(".mobile select").selectOption("9");
    else await q(".entry button:first-child").nth(9).press("Enter");
    await preview();
    assert.ok(hasFace("marhey-arabic") && hasFace("marhey-latin"));
    assert.equal(await q(".editor h1").innerText(), "Marhey");
    assert.equal(await q(".board canvas").getAttribute("aria-label"), text);
    await q('header a[href="/fonts"]').click();
    await q(".fontStrip").last().scrollIntoViewIfNeeded();
    await q(".fontStrip[data-near]").last().waitFor();
    await settled(p);
    assert.match(
      await q(".glyphPrint")
        .last()
        .evaluate((el) => getComputedStyle(el).fontFamily),
      /Marhey/,
    );
    await q(".fontFilters .search input").fill("Ruqaa");
    await q(".fontStrip[data-near]").first().waitFor();
    assert.equal(await q(".fontStrip").count(), 1);
    await q(".fontStrip .outline").press("Enter");
    await preview();
    assert.equal(await q(".editor h1").innerText(), "Aref Ruqaa");
    assert.equal(await q("#sampleInput").inputValue(), text);
    await p.goBack();
    await q(".fontFilters").waitFor();
    await q(".fontFilters .search input").fill("");
    await q(".lang").click();
    await q(".fontStrip").first().scrollIntoViewIfNeeded();
    for (let i = 0; i < 10; i++) {
      const el = q(".fontStrip").nth(i);
      await el.scrollIntoViewIfNeeded();
      await p.waitForFunction(
        (i) =>
          document.querySelectorAll(".fontStrip")[i]?.hasAttribute("data-near"),
        i,
      );
    }
    await settled(p);
    assert.equal(await q(".fontStrip[data-near]").count(), 10);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const ready = await p.evaluate(() =>
      [...document.querySelectorAll(".glyphPrint")].every((el) => {
        const style = getComputedStyle(el);
        const family = style.fontFamily.split(",")[0].replaceAll('"', "");
        return [...document.fonts].some(
          (f) =>
            f.family.replaceAll('"', "") === family && f.status === "loaded",
        );
      }),
    );
    assert.ok(ready);
    if (width === 390) {
      await q(".fontFilters .importFont").tap();
      const file = q(".fontDialog input[type=file]");
      await file.setInputFiles({
        name: "bad.woff2",
        mimeType: "font/woff2",
        buffer: Buffer.from("bad"),
      });
      await q(".fontDialog input[type=checkbox]").check();
      await q(".fontDialog .red").tap();
      await q("#fontError").waitFor();
      await file.setInputFiles("public/fonts/cairo-arabic-wght-normal.woff2");
      await q(".fontDialog .red").tap();
      await q(".localNote").waitFor();
      await preview();
      assert.ok(hasFace("font.worker"));
      assert.equal(
        await p.evaluate(
          () =>
            [...document.fonts].filter(
              (f) => f.family.includes("khatt-") && f.status === "loaded",
            ).length,
        ),
        1,
      );
      await p.reload();
      await preview();
      assert.equal(await q(".entry").count(), 10);
    }
    await context.close();
    console.log(
      "PASS",
      width,
      "edit, language, selection, filter, back, all faces on scroll" +
        (width === 390 ? " and invalid + valid local import" : ""),
    );
  }
  for (const path of ["/", "/compare"]) {
    let fail = true;
    const { p, context, requests } = await open(
      1440,
      path,
      (url) => fail && url.pathname.includes("noto-naskh-arabic-arabic"),
    );
    if (path === "/compare") await p.locator(".wrapToggle").click();
    const retry = p
      .locator(path === "/" ? ".stage .notice button" : ".wrapRetry")
      .first();
    await retry.waitFor();
    fail = false;
    await retry.press("Enter");
    await p
      .locator(path === "/" ? '.board canvas[style*="visible"]' : ".wrapLines")
      .last()
      .waitFor();
    if (path === "/compare") await p.locator(".wrapLines").nth(1).waitFor();
    assert.equal(
      requests.filter((r) => r.name.includes("cairo-arabic")).length,
      1,
    );
    assert.equal(
      requests.filter((r) => r.name.includes("noto-naskh-arabic-latin")).length,
      1,
    );
    await context.close();
    console.log("PASS selective retry", path);
  }
  const { p, context } = await open(390, "/guide");
  const weight = p.locator(".guideControls select").last();
  await p.locator(".guidePreview").waitFor();
  const before = await weight.inputValue();
  await weight.selectOption("700");
  await p.locator(".guideControls .row button").first().tap();
  assert.equal(await weight.inputValue(), before);
  await p.locator(".guidePreview").waitFor();
  await p.locator('.guideMenu a[href="/proofs"]').tap();
  await p.locator(".labTools input[type=range]").press("Home");
  await p.locator(".proofText").first().waitFor();
  await p.goBack();
  await p.locator(".guidePreview").waitFor();
  console.log("PASS guide weight, undo, proof, back");
  await context.close();
}
