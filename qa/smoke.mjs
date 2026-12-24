import { round15 } from "./round15.mjs";
import { round14 } from "./round14.mjs";
import { round13 } from "./round13.mjs";
import { round12 } from "./round12.mjs";
import { round11 } from "./round11.mjs";
import { round10 } from "./round10.mjs";
import { round9plus } from "./round9plus.mjs";
import { round9 } from "./round9.mjs";
import { round8 } from "./round8.mjs";
import { round7 } from "./round7.mjs";
import { round6 } from "./round6.mjs";
import { round5 } from "./round5.mjs";
import { round4 } from "./round4.mjs";
import { startInArabic } from "./language.mjs";
import { round3 } from "./round3.mjs";
import { preview } from "vite";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
for (let i = 3; i <= 9; i++)
  mkdirSync(resolve("qa/regression-output/round" + i), { recursive: true });
const start = (port) =>
  preview({ preview: { host: "127.0.0.1", port, strictPort: true } });
const server = await start(4712).catch((e) => {
  if (e.code === "EACCES" || e.code === "EADDRINUSE") return start(14712);
  throw e;
});
let browser;
try {
  const local = resolve(
    process.env.LOCALAPPDATA || ".",
    "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
  );
  browser = await chromium.launch({
    executablePath: existsSync(chromium.executablePath())
      ? undefined
      : existsSync(local)
        ? local
        : undefined,
  });
  startInArabic(browser);
  const p = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.addInitScript(() => {
    window.metrics = { cls: 0 };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        if (!e.hadRecentInput) metrics.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => {
      metrics.lcp = l.getEntries().at(-1).startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  const q = (s) => p.locator(s),
    btn = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.waitForTimeout(180);
    await p.screenshot({
      path: resolve("qa/regression-output/" + name + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflow",
    );
  };
  await p.goto(server.resolvedUrls.local[0]);
  await q("canvas").first().waitFor();
  await shot("desktop");
  console.log(await p.evaluate(() => metrics));
  for (const width of [768, 360, 390]) {
    await p.setViewportSize({ width, height: 844 });
    await shot("editor" + width);
  }
  await q("textarea").first().fill("لُغَةٌ حيّة 2026 / Font");
  await btn("ضبط الخط");
  await shot("adjust390");
  await q("input[type=range]").nth(1).press("ArrowLeft");
  await btn("قارن الخطوط");
  await shot("mobile-compare");
  await p.setViewportSize({ width: 1440, height: 900 });
  await shot("compare");
  const weight = q('input[aria-label="الوزن"]').first();
  const before = await q("canvas")
    .first()
    .evaluate((c) => c.toDataURL());
  const b = await weight.boundingBox();
  await p.mouse.move(b.x + b.width * 0.82, b.y + 15);
  await p.mouse.down();
  await p.mouse.move(b.x + 2, b.y + 15, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(200);
  assert.notEqual(
    (await q("canvas")
      .first()
      .evaluate((c) => c.toDataURL())) === before,
    true,
  );
  await btn("CSS");
  assert.match(
    await p.evaluate(() => navigator.clipboard.readText()),
    /@font-face/,
  );
  await btn("إضافة خط");
  await btn("إضافة خط");
  await shot("four");
  await p.setViewportSize({ width: 390, height: 844 });
  await btn("ضبط الخط");
  await q(".columns .dark").first().click();
  await p.waitForTimeout(2200);
  await shot("export");
  await q(".exportSizes button").nth(1).click();
  await p.locator('canvas[style*="visible"][width="1080"]').waitFor();
  const pending = p.waitForEvent("download");
  await btn("تنزيل PNG");
  const path = resolve("qa/regression-output/sample.png");
  await (await pending).saveAs(path);
  const png = PNG.sync.read(readFileSync(path));
  assert.equal(png.width, 1080);
  assert.equal(png.height, 1080);
  let ink = 0;
  for (let i = 0; i < png.data.length; i += 4)
    if (png.data[i] < 150) {
      ink++;
      const x = (i / 4) % 1080,
        y = Math.floor(i / 4320);
      assert.ok(x > 5 && x < 1075 && y > 5 && y < 1075);
    }
  assert.ok(ink > 1000);
  assert.ok(
    await q("canvas").evaluate(
      (c, v) => c.toDataURL().split(",")[1] === v,
      readFileSync(path).toString("base64"),
    ),
  );
  await btn("استيراد");
  await q("dialog textarea").fill('{"v":1}');
  await btn("تأكيد");
  await q("[role=alert]").waitFor();
  await p.keyboard.press("Escape");
  await btn("العودة للمحرّر");
  assert.equal(
    await q(".textBox textarea").inputValue(),
    "لُغَةٌ حيّة 2026 / Font",
  );
  await q(".mobile select").selectOption("5");
  assert.equal(await q('input[aria-label="الوزن"]').count(), 0);
  await btn("حفظ نسخة");
  await q("dialog[open] input").first().fill("Test");
  await q("dialog[open] input").last().fill("Group");
  await btn("تأكيد");
  for (const href of ["/collection", "/pairing", "/fonts", "/compare", "/"]) {
    await q('nav a[href="' + href + '"]').click();
    await shot("ar" + href.slice(1));
    await btn("EN");
    await shot("en" + href.slice(1));
    await btn("عربي");
  }
  await p.goBack();
  await p.reload();
  await q(".columns canvas").first().waitFor();
  assert.ok(p.url().endsWith("/compare"));
  await q('nav a[href="/collection"]').click();
  await btn("تعديل الاسم");
  await q("dialog[open] input").first().fill("Test 2");
  await btn("تأكيد");
  await p.getByText("Test 2").waitFor();
  await btn("حذف");
  await btn("تأكيد");
  assert.equal(await q("article").count(), 0);
  await btn("تصدير");
  await btn("نسخ إعداد العينة");
  const data = JSON.parse(
    await p.evaluate(() => navigator.clipboard.readText()),
  );
  await btn("استيراد");
  await q("dialog textarea").fill(
    JSON.stringify({ ...data, text: "إِلَى بَيْتِي أَمْشِي", w: 700 }),
  );
  await btn("تأكيد");
  await q("canvas").waitFor();
  await p.getByRole("checkbox").check();
  await p.waitForFunction(
    () =>
      document.querySelector("canvas").getContext("2d").getImageData(0, 0, 1, 1)
        .data[3] === 0,
  );
  await q("input[type=number]").first().fill("5000");
  assert.ok(await p.getByRole("button", { name: "تنزيل PNG" }).isDisabled());
  await q("input[type=number]").first().fill("1080");
  await q("canvas").waitFor();
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await btn("نسخ CSS");
  await q("dialog textarea").waitFor();
  await p.keyboard.press("Escape");
  await p.evaluate(() => localStorage.setItem("khatt-v1", "bad"));
  await p.reload();
  await q("canvas").waitFor();
  for (const path of ["fonts", "collection", "pairing", "compare", "export"]) {
    await p.goto(server.resolvedUrls.local[0] + path);
    await q("main h1").waitFor();
    await btn("EN");
    await p.setViewportSize({ width: 360, height: 800 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path + " EN 360",
    );
  }
  await p.goto(server.resolvedUrls.local[0]);
  await q(".textBox textarea").fill("إِلَى بَيْتِي أَمْشِي");
  await btn("تصدير");
  await q("canvas").waitFor();
  await q("canvas").screenshot({
    path: resolve("qa/regression-output/marks.png"),
  });
  await btn("العودة للمحرّر");
  await btn("عرض");
  await shot("proof360");
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 1440, height: 900 });
  await btn("عرض");
  await shot("proof");
  await btn("إنهاء العرض");
  await btn("استيراد خط");
  const input = q(".fontDialog input[type=file]");
  const provide = async (file) => {
    await input.setInputFiles(file);
    await q(".fontDialog input[type=checkbox]").check();
    await btn("تحميل الخط");
  };
  for (const [name, size, msg] of [
    ["broken.txt", 200, "امتداد"],
    ["broken.ttf", 50, "تالف"],
    ["large.ttf", 5242881, "حجم"],
  ]) {
    await provide({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(size),
    });
    await q(".fontDialog [role=alert]").filter({ hasText: msg }).waitFor();
  }
  await shot("import-error");
  await q('.fontDialog button[aria-label="إغلاق"]').click();
  await btn("استيراد خط");
  await shot("import-font");
  const pathFont = resolve(
    "public/fonts/noto-naskh-arabic-arabic-wght-normal.woff2",
  );
  await provide(pathFont);
  await p.waitForTimeout(1200);

  await q(".localNote").waitFor({ timeout: 10000 });
  await q(".editor canvas").waitFor();
  await p.waitForTimeout(1300);
  await q(".toast").waitFor({ state: "hidden" });
  await shot("local-editor");
  const painted = () => q(".editor canvas").evaluate((c) => c.toDataURL());
  const old = await painted();
  await q('input[aria-label="الوزن"]').press("Home");
  await p.waitForTimeout(150);
  assert.notEqual(old === (await painted()), true);
  await q('input[aria-label="الوزن"]').press("End");
  await btn("قارن الخطوط");
  await q(".columns canvas").first().waitFor();
  await shot("local-compare");
  await q(".columns .dark").first().click();
  await q("canvas").waitFor();
  const pngDownload = p.waitForEvent("download");
  await btn("تنزيل PNG");
  await (await pngDownload).saveAs(resolve("qa/regression-output/local.png"));
  assert.ok(
    PNG.sync
      .read(readFileSync(resolve("qa/regression-output/local.png")))
      .data.some((v) => v < 128),
  );
  await p.goBack();
  await btn("توليف الخطين الأولين");
  await q('input[placeholder="اسم الوصفة"]').fill("تركيبة تجريبية");
  await btn("حفظ");
  await btn("نسخ CSS للزوج");
  const code = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(code, /\.khatt-title/);
  assert.match(code, /\.khatt-body/);
  assert.doesNotMatch(code, /base64/);
  const downloaded = p.waitForEvent("download");
  await btn("تصدير الوصفة");
  const json = readFileSync(await (await downloaded).path());
  assert.ok(json.length < 1024);
  await q(".toast").waitFor({ state: "hidden" });
  await shot("recipe-desktop");
  await p.setViewportSize({ width: 768, height: 900 });
  await shot("recipe768");
  await p.reload();
  await btn("تركيبة تجريبية");
  await q(".recipeTools [role=status]")
    .filter({ hasText: "غير متاح" })
    .waitFor();
  await shot("missing-font");
  await btn("استيراد خط");
  await provide(pathFont);
  await q(".fontDialog").waitFor({ state: "hidden" });
  const importRecipe = (buffer) =>
    q(".fileLabel input").setInputFiles({
      name: "pair.json",
      mimeType: "application/json",
      buffer,
    });
  await importRecipe(Buffer.from("{}"));
  await q(".recipeTools [role=status]")
    .filter({ hasText: "غير صالحة" })
    .waitFor();
  await importRecipe(json);
  await q(".recipeTools [role=status]")
    .filter({ hasText: "استُعيدت" })
    .waitFor();
  await btn("تركيبة تجريبية");
  await btn("حذف الوصفة");
  await btn("إلغاء");
  await btn("حذف الوصفة");
  await btn("تأكيد الحذف");
  await btn("EN");
  await p.setViewportSize({ width: 360, height: 800 });
  await q(".toast").waitFor({ state: "hidden" });
  await shot("recipe-en360");
  await btn("Import font");
  await provideEnglish();
  async function provideEnglish() {
    await input.setInputFiles(
      resolve("public/fonts/amiri-arabic-700-normal.woff2"),
    );
    await q(".fontDialog input[type=checkbox]").check();
    await btn("Load font");
    await q(".fontDialog").waitFor({ state: "hidden" });
    assert.equal(await q(".recipeRange select").first().inputValue(), "700");
  }
  await round3(p, server.resolvedUrls.local[0]);
  await round4(p, server.resolvedUrls.local[0]);
  await round5(p, browser, server.resolvedUrls.local[0]);
  await round6(browser, server.resolvedUrls.local[0]);
  await round7(browser, server.resolvedUrls.local[0]);
  await round8(browser, server.resolvedUrls.local[0]);
  await round9(browser, server.resolvedUrls.local[0]);
  await round9plus(browser, server.resolvedUrls.local[0]);
  await round10(browser, server.resolvedUrls.local[0]);
  await round11(browser, server.resolvedUrls.local[0]);
  await round12(browser, server.resolvedUrls.local[0]);
  await round13(browser, server.resolvedUrls.local[0]);
  await round14(browser, server.resolvedUrls.local[0]);
  await round15(browser, server.resolvedUrls.local[0]);
  assert.deepEqual(errors, []);
  const failure = await browser.newPage();
  failure.setDefaultTimeout(5000);
  await failure.route("**/noto-naskh-arabic-arabic-*.woff2", (route) =>
    route.abort(),
  );
  await failure.goto(server.resolvedUrls.local[0] + "export");
  await failure.getByText(/تعذّر تحميل/).waitFor();
  assert.ok(
    await failure.getByRole("button", { name: "تنزيل PNG" }).isDisabled(),
  );
  await failure.unrouteAll();
  await failure.getByText(/إعادة المحاولة/).click();
  await failure.locator("canvas").waitFor();
  await failure.close();
  console.log("PASS", ink, "ink pixels");
} finally {
  await browser?.close();
  await server.close();
}
