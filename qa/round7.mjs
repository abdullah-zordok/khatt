import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
const systemDefault = {
  v: 1,
  width: 768,
  scale: 100,
  template: 0,
  recipe: {
    v: 1,
    title: "مداد",
    layout: 0,
    dir: "rtl",
    ink: "#111111",
    paper: "#ffffff",
    parts: [
      { id: "noto-kufi-arabic", w: 650, size: 42, line: 1.6 },
      { id: "noto-naskh-arabic", w: 400, size: 22, line: 1.9 },
    ],
  },
};
export async function round7(browser, root) {
  const p = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const q = (s) => p.locator(s),
    ready = () => q(".getPoster:enabled").waitFor(),
    file = (n) => resolve("qa/regression-output/round7/" + n + ".png");
  const key = "khatt-posters-v1",
    get = () => p.evaluate((k) => localStorage.getItem(k), key);
  const fields = q(".posterEdit textarea"),
    cards = q(".previewSizes button"),
    slider = q(".postScale input"),
    project = q(".projectTrigger"),
    input = q(".projectsDialog input"),
    rows = q(".openProject");
  const openList = () => project.press("Enter"),
    close = () => p.keyboard.press("Escape");
  const save = async (name) => {
    await openList();
    await input.fill(name);
    await input.press("Enter");
    await q(".projectsDialog [role=status]")
      .filter({ hasText: /حُفظ|Saved/ })
      .waitFor();
  };
  async function shot(name) {
    await p.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
    });
    await p.waitForTimeout(140);
    await p.screenshot({ path: file(name) });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("dialog[open]")].every(
            (d) => d.scrollWidth <= d.clientWidth + 1,
          ),
      ),
      name,
    );
  }
  async function exportSelected(i, name) {
    await cards.nth(i).tap();
    await ready();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      q(".getPoster").tap(),
    ]);
    const bytes = readFileSync(await download.path()),
      png = PNG.sync.read(bytes);
    assert.deepEqual(
      [png.width, png.height],
      [
        [1080, 1080],
        [1080, 1920],
        [1920, 1080],
      ][i],
    );
    for (const canvas of [
      q(".posterSheet canvas"),
      cards.nth(i).locator("canvas"),
    ])
      assert.ok(
        (await canvas.evaluate((c) => c.toDataURL().split(",")[1])) ===
          bytes.toString("base64"),
      );
    writeFileSync(file(name), bytes);
  }
  await p.goto(root);
  const library = JSON.stringify({
    v: 2,
    items: [{ id: "ink", name: "مداد · Ink", config: systemDefault }],
  });
  await p.evaluate(
    (value) => localStorage.setItem("khatt-systems-v2", value),
    library,
  );
  for (const en of [false, true])
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      await p.goto(root + "posters");
      if (en) await q(".lang").tap();
      const before = await get();
      await q(".posterEdit select").selectOption("ink");
      await fields.first().fill(en ? "TYPE" : "مِدَاد");
      await fields.nth(1).fill(en ? "Letterforms in motion" : "بَيْنَ السُّطُورِ");
      await fields.last().fill("01 / 2026");
      await cards.nth(1).tap();
      await slider.press("PageUp");
      await slider.press("PageUp");
      assert.notEqual(await slider.inputValue(), "100");
      await cards.nth(2).press("Enter");
      assert.equal(await slider.inputValue(), "100");
      await slider.press("PageUp");
      await cards.first().tap();
      assert.equal(await slider.inputValue(), "100");
      await ready();
      await p.mouse.move(0, 0);
      assert.equal(await get(), before);
      const title = (en ? "Ink " : "مداد ") + width;
      await shot(
        en
          ? "en" + width
          : width === 1440
            ? "desktop"
            : width === 390
              ? "mobile"
              : "ar" + width,
      );
      await save(title);
      await shot(
        en
          ? "projects-en" + width
          : width === 1440
            ? "feature"
            : width === 390
              ? "feature-mobile"
              : "projects-ar" + width,
      );
      await close();
      const persist = JSON.parse(await get()).items[0];
      assert.deepEqual(persist.scales, [100, 124, 112]);
      if (!en && width === 1440)
        await p.evaluate(() => localStorage.removeItem("khatt-systems-v2"));
      await p.reload();
      if (en) await q(".lang").tap();
      await openList();
      await rows.first().tap();
      await ready();
      assert.equal(await fields.first().inputValue(), en ? "TYPE" : "مِدَاد");
      await cards.nth(1).tap();
      assert.equal(await slider.inputValue(), "124");
      if (!en && width === 1440) {
        assert.equal(await q(".posterEdit select").inputValue(), "@snapshot");
        await p.evaluate(
          (value) => localStorage.setItem("khatt-systems-v2", value),
          library,
        );
        await exportSelected(0, "square");
        await exportSelected(1, "story");
        await exportSelected(2, "result");
        await shot("arabic");
        await fields.first().fill("تعديل");
        await openList();
        p.once("dialog", (dlg) => dlg.dismiss());
        await rows.first().click();
        await close();
        assert.equal(await fields.first().inputValue(), "تعديل");
        await openList();
        p.once("dialog", (dlg) => dlg.accept());
        await rows.first().click();
        await openList();
        await q(".deleteProject").first().tap();
        assert.equal(await rows.count(), 0);
        await q(".restoreProject").tap();
        await q(".copyProject").first().click();
        assert.equal(await rows.count(), 2);
        await q(".deleteProject").first().tap();
        assert.equal(await rows.count(), 1);
        await q(".restoreProject").tap();
        assert.equal(await rows.count(), 2);
        await rows.first().tap();
        await fields.first().fill("نُسْخَة");
        await save("تجربة");
        await close();
        assert.equal(JSON.parse(await get()).items[1].title, "مِدَاد");
        await fields.first().fill("ABCDEFGHIJK");
        await slider.press("End");
        await q(".previewSizes .attention").first().waitFor();
        await shot("clipping");
        await fields.first().fill("🪐");
        await p.getByText(/U\+1FA90/).waitFor();
        assert.equal(await q(".previewSizes .attention").count(), 3);
      }
      assert.equal(
        await p.evaluate(() => localStorage.getItem("khatt-systems-v2")),
        library,
      );
    }
  await p.goto(root);
  await p.getByRole("button", { name: "استيراد خط", exact: true }).click();
  async function importFont(f) {
    await q(".fontDialog input[type=file]").setInputFiles(
      resolve("public/fonts/" + f),
    );
    await q(".fontDialog input[type=checkbox]").check();
    await p.getByRole("button", { name: "تحميل الخط", exact: true }).click();
  }
  const font = "noto-naskh-arabic-arabic-wght-normal.woff2";
  await importFont(font);
  await q(".localNote").waitFor();
  await q(".quickOut button").first().click();
  await ready();
  await save("ملف محلي");
  await close();
  const stored = await get();
  assert.match(stored, /khatt-[a-f0-9]{24}/);
  assert.doesNotMatch(stored, /data:|base64/);
  await p.reload();
  await openList();
  await rows.first().tap();
  await q(".recoverPoster").waitFor();
  assert.ok(await q(".getPoster").isDisabled());
  await shot("missing");
  await q(".recoverPoster").tap();
  await importFont("amiri-arabic-700-normal.woff2");
  await q(".fontDialog [role=alert]").waitFor();
  await importFont(font);
  await ready();
  assert.equal(await get(), stored);
  await fields.first().fill("فَشَل");
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await openList();
  await input.press("Enter");
  await q(".projectsDialog [role=alert]").waitFor();
  await shot("storage");
  assert.equal(await get(), stored);
  await close();
  assert.equal(await fields.first().inputValue(), "فَشَل");
  assert.deepEqual(errors, []);
  await p.close();
  console.log(
    "PASS projects, touch, keyboard, persistence, relink, storage failure and three PNGs",
  );
}
