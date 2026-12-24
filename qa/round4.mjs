import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
export async function round4(p, root) {
  const q = (s) => p.locator(s);
  const view = (width) =>
    p.setViewportSize({
      width,
      height: width === 1440 ? 900 : width === 768 ? 1024 : 844,
    });
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const library = () => q(".shelfLink").click();
  const state = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem("khatt-systems-v2")));
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.waitForTimeout(220);
    await p.screenshot({
      path: resolve("qa/regression-output/round4/" + name + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " viewport",
    );
  };
  const original = {
    v: 1,
    scale: 100,
    width: 768,
    template: 0,
    recipe: {
      v: 1,
      title: "صفحات المدينة",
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
  await p.evaluate((old) => {
    localStorage.removeItem("khatt-systems-v2");
    localStorage.setItem("khatt-system-v1", JSON.stringify(old));
  }, original);
  await view(1440);
  await p.goto(root + "system");
  await library();
  assert.deepEqual((await state()).items[0].config, original);
  await btn("نسخ");
  await btn("تسمية");
  await q(".systemShelf dialog input").fill("دفتر الرِّقعة");
  await btn("حفظ");
  await btn("فتح وتعديل");
  await q(".systemPart select").first().selectOption("6");
  await q(".systemPart select").nth(1).selectOption("400");
  await q(".labSettings input[type=range]").fill("118");
  await q(".swatches input").first().fill("#832017");
  await btn("منتج");
  await btn("تحديث النظام");
  assert.deepEqual((await state()).items[1].config, original);
  await p.reload();
  await library();
  assert.equal((await state()).items[0].name, "دفتر الرِّقعة");
  await btn("فتح وتعديل");
  assert.equal(await q(".labSettings input[type=range]").inputValue(), "118");
  await library();
  await btn("حفظ الحالي باسم");
  await q(".systemShelf dialog input").fill("نسخة للحذف");
  await btn("حفظ");
  await btn("حذف");
  await p.reload();
  await library();
  await btn("تراجع عن الحذف");
  assert.equal((await state()).items.length, 3);
  await btn("حذف");
  await btn("العودة للمختبر");
  await library();
  await p.mouse.move(0, 0);
  await shot("arabic");
  await view(360);
  await shot("library360");
  await view(1440);
  await btn("مقارنة نظامين");
  await btn("مجلّة");
  await q(".dualPaper").waitFor();
  await shot("desktop");
  const papers = q(".dualPaper .proofPaper");
  assert.equal(await papers.count(), 2);
  assert.equal(
    await papers.nth(0).innerText(),
    await papers.nth(1).innerText(),
  );
  assert.equal(
    await papers.nth(0).evaluate((el) => el.style.width),
    await papers.nth(1).evaluate((el) => el.style.width),
  );
  await view(768);
  await shot("tablet");
  await view(390);
  await q(".compareTools4 input").fill("360");
  await shot("mobile");
  await btn("الفروق");
  assert.equal(await q(".dualPaper").count(), 0);
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot("feature-mobile");
  await view(360);
  await btn("EN");
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot("english360");
  await btn("Proofs");
  await q(".dualPaper").waitFor();
  await btn("Select B");
  await btn("عربي");
  await view(1440);
  await q(".compareTools4 input").fill("820");
  await btn("ثنائي اللغة");
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot("feature");
  await btn("عرض CSS");
  await shot("result");
  const output = await q(".compareSystems dialog pre").innerText();
  assert.match(output, /Noto Kufi Arabic/);
  assert.doesNotMatch(output, /Aref Ruqaa/);
  const download = p.waitForEvent("download");
  await btn("تنزيل CSS");
  const file = readFileSync(await (await download).path(), "utf8");
  assert.equal(file, output);
  await btn("نسخ CSS");
  // The copy opens with a note about the font files, then the exact CSS.
  const [note, ...copied] = (
    await p.evaluate(() => navigator.clipboard.readText())
  )
    .replaceAll("\r", "")
    .split("\n");
  assert.match(note, /^\/\* .*\/fonts.* \*\/$/);
  assert.equal(copied.join("\n"), file);
  await btn("اختيار أ");
  await btn("عرض CSS");
  assert.match(await q(".compareSystems dialog pre").innerText(), /Aref Ruqaa/);
  await btn("إغلاق");
  assert.deepEqual((await state()).items[1].config, original);
  await btn("المكتبة");
  await btn("العودة للمختبر");
  const fontPath = resolve(
    "public/fonts/noto-naskh-arabic-arabic-wght-normal.woff2",
  );
  async function provide() {
    await q(".fontDialog input[type=file]").setInputFiles(fontPath);
    await q(".fontDialog input[type=checkbox]").check();
    await btn("تحميل الخط");
    await q(".fontDialog").waitFor({ state: "hidden" });
  }
  await btn("استيراد خط");
  await provide();
  await library();
  await btn("حفظ الحالي باسم");
  await q(".systemShelf dialog input").fill("ملف مؤقت");
  await btn("حفظ");
  const stored = await state();
  assert.match(stored.items[0].config.recipe.parts[0].id, /^khatt-/);
  assert.ok(JSON.stringify(stored).length < 5000);
  await p.reload();
  await library();
  await q(".shelfRow [role=alert]").waitFor();
  assert.ok(await q(".shelfRow .outline").first().isDisabled());
  await shot("missing");
  await btn("استيراد الملف الأصلي");
  await provide();
  await q(".shelfRow [role=alert]").waitFor({ state: "detached" });
  await btn("فتح وتعديل");
  assert.equal(await q(".systemPart select").first().inputValue(), "10");
  assert.deepEqual(
    await p.evaluate(() => JSON.parse(localStorage.getItem("khatt-system-v1"))),
    original,
  );
  console.log(
    "Round 4 migration, editing, undo, shared proofs, export and font recovery passed",
  );
}
