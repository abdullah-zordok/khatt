import { resolve } from "node:path";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { readFileSync } from "node:fs";
export async function round5(p, browser, root) {
  p.setDefaultTimeout(15000);
  const q = (s) => p.locator(s);
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const view = (width) =>
    p.setViewportSize({
      width,
      height: width === 1440 ? 900 : width === 768 ? 1024 : 844,
    });
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.waitForTimeout(210);
    await p.screenshot({
      path: resolve("qa/regression-output/round5/" + name + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("dialog[open]")].every(
            (d) => d.scrollWidth <= d.clientWidth + 1,
          ),
      ),
      name + " overflow",
    );
  };
  const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const text = "لُغَةٌ حَيَّةٌ · ڭ ڭ ڠ · 2026 / Font";
  await p.goto(root);
  const before = await storage();
  await view(1440);
  await q(".entry").nth(3).locator("button").first().click();
  await q(".textBox textarea").fill(text);
  await q(".coverageOpen").focus();
  await p.keyboard.press("Enter");
  await q(".coverageDialog .shortfall").waitFor();
  const codes = () => q(".missingGlyphs code").allTextContents();
  assert.deepEqual(await codes(), ["U+06AD", "U+06A0"]);
  assert.match(await q(".missingGlyphs li").first().innerText(), /٢/);
  assert.equal(await q(".coverageProofs .coverageSample").count(), 2);
  await shot("desktop");
  await view(390);
  await shot("mobile");
  await q(".coverageText textarea").fill("لُغَةٌ حَيَّةٌ · سۤ سۤ · ڭ 𞸀𞸀");
  assert.deepEqual(await codes(), ["U+06E4", "U+06AD", "U+1EE00"]);
  await shot("marks");
  await q(".coverageText textarea").fill("ڠ ڠ 🪐");
  await q(".remainingCodes").waitFor();
  assert.equal(await q(".remainingCodes").innerText(), "U+1FA90");
  await btn("تطبيق الخط");
  assert.deepEqual(await codes(), ["U+1FA90"]);
  assert.equal(await q(".fontChoice").count(), 0);
  await btn("تراجع عن الاستبدال");
  await view(360);
  await shot("partial360");
  await view(390);
  await q(".coverageText textarea").fill("\u2066\u200d\u200f\t");
  assert.equal(await q(".coverageSummary").count(), 0);
  await q(".coverageText textarea").fill(text);
  await btn("تطبيق الخط");
  await q(".coverageDialog .covered").waitFor();
  await shot("result");
  await p.keyboard.press("Escape");
  assert.equal(
    await p.evaluate(() => document.activeElement.className),
    "coverageOpen",
  );
  await btn("تغطية النص");
  await btn("تراجع عن الاستبدال");
  await q(".coverageDialog .shortfall").waitFor();
  await btn("إغلاق");
  assert.equal(await q(".mobile select").inputValue(), "3");
  await btn("قارن الخطوط");
  await btn("تثبيت الأول");
  await btn("تغطية النص");
  await q(".coverageDialog .shortfall").waitFor();
  assert.ok(await p.getByRole("button", { name: "تطبيق الخط" }).isDisabled());
  await btn("إغلاق");
  await btn("تثبيت الأول");
  await btn("تغطية النص");
  await q(".coverageDialog .shortfall").waitFor();
  await view(1440);
  await shot("feature");
  await view(390);
  await shot("feature-mobile");
  await view(360);
  await shot("ar360");
  await view(390);
  await q(".coverageTabs button").nth(1).click();
  await q(".coverageDialog .covered").waitFor();
  await q(".coverageTabs button").first().click();
  await btn("تطبيق الخط");
  await btn("إغلاق");
  await view(768);
  await shot("arabic");
  await btn("EN");
  await btn("Text coverage");
  await q(".coverageDialog .covered").waitFor();
  await shot("en768");
  await btn("Undo replacement");
  await view(360);
  await shot("en360");
  await view(390);
  await shot("en390");
  await view(1440);
  await shot("en1440");
  await btn("Close");
  await p.goto(root);
  await view(390);
  await btn("استيراد خط");
  await q(".fontDialog input[type=file]").setInputFiles(
    resolve("public/fonts/noto-naskh-arabic-arabic-wght-normal.woff2"),
  );
  await q(".fontDialog input[type=checkbox]").check();
  await btn("تحميل الخط");
  await q(".localNote").waitFor();
  await q(".textBox textarea").fill("إِلَى بَيْتِي أَمْشِي · Font");
  await btn("تغطية النص");
  await q(".shortfall").waitFor();
  assert.ok((await codes()).includes("U+0046"));
  await shot("imported");
  await btn("إغلاق");
  await q(".mobile select").evaluate((select) => {
    for (const v of ["1", "10", "3", "0", "10", "3"]) {
      select.value = v;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await q(".textBox textarea").fill(text);
  await btn("تغطية النص");
  await q(".shortfall").waitFor();
  assert.deepEqual(await codes(), ["U+06AD", "U+06A0"]);
  await btn("تطبيق الخط");
  await btn("إغلاق");
  await btn("نسخ CSS");
  assert.match(
    await p.evaluate(() => navigator.clipboard.readText()),
    /Noto Naskh Arabic/,
  );
  await btn("تصدير");
  await q(".exportSizes button").nth(1).click();
  await q('canvas[style*="visible"][width="1080"]').waitFor();
  const downloaded = p.waitForEvent("download");
  await btn("تنزيل PNG");
  const file = resolve("qa/regression-output/round5/sample.png");
  await (await downloaded).saveAs(file);
  const png = PNG.sync.read(readFileSync(file));
  assert.equal(png.width, 1080);
  assert.equal(png.height, 1080);
  assert.equal(
    await q("canvas").evaluate((c) => c.toDataURL().split(",")[1]),
    readFileSync(file).toString("base64"),
  );
  assert.equal(await storage(), before);
  const context = await browser.newContext({
    viewport: { width: 768, height: 1024 },
  });
  try {
    const missing = await context.newPage();
    await missing.goto(root);
    await missing.locator(".textBox textarea").fill(text);
    let blocked = 0;
    await context.route(
      "**/noto-naskh-arabic-arabic-wght-normal.woff2",
      (route) => {
        blocked++;
        return route.abort();
      },
    );
    await missing.locator(".coverageOpen").click();
    await missing
      .locator(".coverageError[role=alert]")
      .waitFor({ timeout: 12000 });
    assert.ok(blocked > 0);
    assert.equal(await missing.locator(".missingGlyphs").count(), 0);
    await missing.screenshot({
      path: resolve("qa/regression-output/round5/read-error.png"),
    });
    await context.unrouteAll();
    await missing.getByRole("button", { name: "إعادة الفحص" }).click();
    await missing.locator(".covered").waitFor();
    await missing.goto(root + "compare");
    await missing.locator(".textBox textarea").fill("𞸀𞸀");
    await missing.locator(".coverageOpen").click();
    await missing.locator(".coverageTabs button").nth(1).click();
    await missing.locator(".coverageText textarea").fill("حُرُوف");
    await missing.locator(".covered").waitFor();
    assert.equal(
      await missing.locator(".coverageTabs [aria-pressed=true]").count(),
      1,
    );
    assert.equal(await missing.locator(".missingGlyphs").count(), 0);
  } finally {
    await context.close();
  }
  console.log(
    "Round 5 glyph maps, pin, repeated marks, supplementary planes, retry, rapid changes, privacy, CSS and PNG passed",
  );
}
