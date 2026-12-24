import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
export async function round9(browser, root) {
  const folder = resolve("qa/regression-output/round9"),
    url = root + "posters";
  const errors = [];
  async function context() {
    const page = await browser.newPage({
      hasTouch: true,
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 960 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.goto(url);
    return page;
  }
  const a = await context(),
    b = await context(),
    q = (s) => b.locator(s);
  const store = (p) => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  async function shot(name) {
    await b.evaluate(async () => {
      await document.fonts.ready;
      document.querySelector(".transferBody")?.scrollTo(0, 0);
      scrollTo(0, 0);
    });
    await b.waitForTimeout(150);
    await b.screenshot({ path: resolve(folder, name + ".png") });
    assert.ok(
      await b.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("dialog[open],.transferBody")].every(
            (d) => d.scrollWidth <= d.clientWidth + 1,
          ),
      ),
      name + " overflow",
    );
  }
  const ready = (p) => p.locator(".getPoster:enabled").waitFor();
  async function pngs(p) {
    const hashes = [];
    for (let i = 0; i < 3; i++) {
      await p.locator(".previewSizes button").nth(i).tap();
      await ready(p);
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        p.locator(".getPoster").tap(),
      ]);
      hashes.push(
        createHash("sha256")
          .update(readFileSync(await dl.path()))
          .digest("hex"),
      );
    }
    return hashes;
  }
  async function save(p, name) {
    await p.locator(".projectTrigger").press("Enter");
    await p.locator(".projectsDialog input").fill(name);
    await p.locator(".projectsDialog input").press("Enter");
    await p
      .locator(".projectsDialog [role=status]")
      .filter({ hasText: /حُفظ|Saved/ })
      .waitFor();
  }
  async function exportJSON(name) {
    const [dl] = await Promise.all([
      a.waitForEvent("download"),
      a.locator(".exportProject").first().tap(),
    ]);
    const path = resolve(folder, name + ".json");
    await dl.saveAs(path);
    await a.keyboard.press("Escape");
    return path;
  }
  const sample = "مِدَاد",
    body = "جَمَالُ الحُرُوفِ",
    project = "صَفْحَة";
  await a.locator(".posterEdit textarea").first().fill(sample);
  await a.locator(".posterEdit textarea").nth(1).fill(body);
  await a.locator(".posterEdit textarea").last().fill("2026 / 01");
  await a.locator(".postScale input").press("PageUp");
  await a.locator(".previewSizes button").nth(1).tap();
  await a.locator(".postScale input").press("PageDown");
  const images = await pngs(a);
  await save(a, project);
  const path = await exportJSON("poster"),
    raw = readFileSync(path, "utf8"),
    obj = JSON.parse(raw);
  assert.equal(obj.version, 1);
  assert.equal(obj.project.title, sample);
  assert.deepEqual(obj.project.scales, [112, 88, 100]);
  assert.equal(await store(b), "{}");
  const review = q(".projectReview"),
    confirm = q(".acceptTransfer"),
    input = q(".transferFile");
  async function load(path) {
    const [chooser] = await Promise.all([
      b.waitForEvent("filechooser"),
      q(".importProject").tap(),
    ]);
    await chooser.setFiles(path);
    await review.waitFor();
    await q(".acceptTransfer:enabled").waitFor();
  }
  const jsonFile = (value) => ({
    name: "project.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      typeof value === "string" ? value : JSON.stringify(value),
    ),
  });
  for (const en of [true, false])
    for (const width of [1440, 768, 390, 360]) {
      await b.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      await b.goto(url);
      if (en) await q(".lang").tap();
      const before = await store(b);
      await q(".projectTrigger").press("Enter");
      if (width === 390)
        await shot(en ? "projects-mobile" : "projects-ar-mobile");
      await load(path);
      await shot(
        en
          ? width === 1440
            ? "desktop"
            : width === 390
              ? "mobile"
              : "en" + width
          : width === 1440
            ? "ar-desktop"
            : width === 390
              ? "ar-mobile"
              : "ar" + width,
      );
      assert.equal(await store(b), before);
      await b.keyboard.press("Escape");
      await review.waitFor({ state: "hidden" });
      assert.equal(await q(".posterEdit textarea").first().inputValue(), "خَطّ");
      assert.equal(await store(b), before);
      if (!en && [1440, 390].includes(width)) {
        const clipped = structuredClone(obj);
        clipped.project.title = "ABCDEFG";
        clipped.project.scales = [150, 70, 90];
        await load(jsonFile(clipped));
        await q(".transferSizes [data-alert=true]").first().waitFor();
        await shot(width === 1440 ? "feature" : "feature-mobile");
        await q(".cancelTransfer").tap();
      }
      await b.keyboard.press("Escape");
    }
  await b.setViewportSize({ width: 1440, height: 960 });
  await save(b, project);
  await b.keyboard.press("Escape");
  await q(".posterEdit textarea").first().fill("تَعْدِيل");
  const before = await store(b);
  await q(".projectTrigger").press("Enter");
  await load(path);
  await shot("arabic");
  const nameInput = q(".transferFooter input");
  await nameInput.fill("../");
  assert.ok(await confirm.isDisabled());
  await nameInput.fill(project);
  b.once("dialog", (d) => d.dismiss());
  await confirm.tap();
  assert.equal(await store(b), before);
  assert.equal(await q(".posterEdit textarea").first().inputValue(), "تَعْدِيل");
  await b.evaluate(() => {
    window.write = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  b.once("dialog", (d) => d.accept());
  await confirm.tap();
  await q(".transferFooter [role=alert]").waitFor();
  await shot("storage");
  assert.equal(await store(b), before);
  assert.equal(await q(".posterEdit textarea").first().inputValue(), "تَعْدِيل");
  await b.evaluate(() => {
    Storage.prototype.setItem = window.write;
  });
  b.once("dialog", (d) => d.accept());
  await confirm.tap();
  await review.waitFor({ state: "hidden" });
  await ready(b);
  const saved = await b.evaluate(
    () => JSON.parse(localStorage.getItem("khatt-posters-v1")).items,
  );
  assert.equal(saved.length, 2);
  assert.notEqual(saved[0].id, saved[1].id);
  assert.equal(saved[0].name, project + " (2)");
  assert.equal(saved[1].name, project);
  assert.equal(saved[0].title, sample);
  assert.equal(saved[0].body, body);
  assert.deepEqual(saved[0].scales, [112, 88, 100]);
  assert.deepEqual(await pngs(b), images);
  await shot("result");
  await q(".projectTrigger").tap();
  await shot("projects");
  const stored = await store(b);
  for (const [bad, pattern] of [
    ["{", /تالف/],
    [{ ...obj, version: 3 }, /إصدار/],
    ["x".repeat(32769), /32/],
    [{ v: 1, parts: [] }, /JSON/],
  ]) {
    await input.setInputFiles(jsonFile(bad));
    await q(".projectsDialog [role=alert]")
      .filter({ hasText: pattern })
      .waitFor();
    assert.ok(!(await review.isVisible()));
    assert.equal(await store(b), stored);
  }
  await b.keyboard.press("Escape");
  await a.goto(root);
  await a.getByRole("button", { name: "استيراد خط", exact: true }).click();
  async function link(p, file) {
    await p
      .locator(".fontDialog input[type=file]")
      .setInputFiles(resolve("public/fonts/" + file));
    await p.locator(".fontDialog input[type=checkbox]").check();
    await p.getByRole("button", { name: "تحميل الخط", exact: true }).click();
  }
  const font = "noto-naskh-arabic-arabic-wght-normal.woff2";
  await link(a, font);
  await a.locator(".localNote").waitFor();
  await a.locator(".quickOut button").first().click();
  await ready(a);
  const sessionImages = await pngs(a);
  await save(a, "محلي");
  const localFile = await exportJSON("session");
  const data = readFileSync(localFile, "utf8");
  assert.match(data, /khatt-[a-f0-9]{24}/);
  assert.doesNotMatch(data, /base64|data:|revision/);
  await q(".projectTrigger").tap();
  await load(localFile);
  await q(".transferWarn").waitFor();
  await shot("missing");
  assert.equal(await store(b), stored);
  await confirm.tap();
  await q(".recoverPoster").tap();
  await link(b, "amiri-arabic-700-normal.woff2");
  await q(".fontDialog [role=alert]").waitFor();
  await link(b, font);
  await ready(b);
  assert.deepEqual(await pngs(b), sessionImages);
  await a.close();
  await b.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS independent contexts, 6 PNG hashes, strict transfer, cancel, storage, missing font and both locales",
  );
}
