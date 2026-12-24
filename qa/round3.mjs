import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
export async function round3(p, root) {
  p.setDefaultTimeout(12000);
  const q = (s) => p.locator(s);
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const view = (width) =>
    p.setViewportSize({
      width,
      height: width === 1440 ? 900 : width === 768 ? 1000 : 844,
    });
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.waitForTimeout(280);
    await p.screenshot({
      path: resolve("qa/regression-output/round3/" + name + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " viewport overflow",
    );
  };
  const visit = (path) => p.goto(root + path);
  await view(1440);
  await visit("fonts");
  assert.equal(await q(".fontStrip").count(), 10);
  await q(".textBox textarea").fill("سَطْرٌ مِنْ حُرُوفٍ · 2026 / Font");
  await q(".fontStrip").nth(6).scrollIntoViewIfNeeded();
  await p.evaluate(() =>
    document.querySelectorAll(".fontStrip")[6].scrollIntoView(),
  );
  await shot("gallery");
  for (const i of [6, 7, 8, 9]) {
    const node = q(".glyphPrint").nth(i);
    assert.ok(
      await node.evaluate(async (el) => {
        const c = getComputedStyle(el);
        return (
          (
            await document.fonts.load(
              c.fontWeight + " 40px " + c.fontFamily,
              "رِقْعَة 123",
            )
          ).length >= 2
        );
      }),
    );
  }
  await view(360);
  await p.evaluate(() =>
    document.querySelectorAll(".fontStrip")[6].scrollIntoView(),
  );
  await shot("gallery360");
  await view(1440);
  await visit("pairing");
  await btn("بناء نظام متجاوب من الوصفة");
  await q(".proofPaper").waitFor();
  await shot("desktop");
  assert.ok((await q(".printArt").boundingBox()).height > 160);
  assert.equal(await q(".labFoot .problem").count(), 0);
  await btn("360 px");
  await view(390);
  await shot("mobile");
  assert.ok((await q(".printArt").boundingBox()).height > 100);
  assert.equal(await q(".labFoot .problem").count(), 0);
  await btn("فحص الحروف");
  await shot("feature-mobile");
  await view(768);
  await shot("tablet");
  await btn("فحص الحروف");
  await view(360);
  await btn("منتج");
  await shot("product360");
  await btn("EN");
  await shot("en360");
  await btn("عربي");
  await view(1440);
  await btn("768 px");
  await q(".systemPart select").first().selectOption("6");
  await q(".labSettings input[type=range]").fill("110");
  await btn("ثنائي اللغة");
  await shot("feature");
  await btn("حفظ النظام");
  await btn("منتج");
  await btn("تراجع");
  assert.ok(await q(".template2").isVisible());
  const ink = q(".swatches input").first();
  await ink.fill("#eeeeee");
  await q(".labFoot .problem").waitFor();
  await shot("warning");
  await btn("تراجع");
  await p.reload();
  await btn("استعادة");
  await q(".template2").waitFor();
  assert.equal(await q(".labSettings input[type=range]").inputValue(), "110");
  await btn("تصدير النظام");
  await shot("result");
  const download = async (name) => {
    const pending = p.waitForEvent("download");
    await q(".systemResult").getByRole("button", { name, exact: true }).click();
    return readFileSync(await (await pending).path(), "utf8");
  };
  const json = await download("JSON");
  const css = await download("CSS");
  assert.equal(JSON.parse(json).recipe.parts[0].id, "aref-ruqaa");
  assert.equal(css.match(/clamp\(/g).length, 4);
  await btn("نسخ CSS");
  // The copy opens with a note about the font files, then the exact CSS.
  const [note, ...copied] = (
    await p.evaluate(() => navigator.clipboard.readText())
  )
    .replaceAll("\r", "")
    .split("\n");
  assert.match(note, /^\/\* .*\/fonts.* \*\/$/);
  assert.equal(copied.join("\n"), css);
  await btn("مجلّة");
  const upload = (buffer) =>
    q(".labSettings input[type=file]").setInputFiles({
      name: "system.json",
      mimeType: "application/json",
      buffer: Buffer.from(buffer),
    });
  await upload("{}");
  await q(".labSettings [role=status]")
    .filter({ hasText: "غير صالح" })
    .waitFor();
  assert.ok(await q(".template0").isVisible());
  await upload(json);
  await q(".template2").waitFor();
  await p.waitForTimeout(2600);
  await view(768);
  const sizes = await p.evaluate((css) => {
    const sheet = document.createElement("style");
    sheet.textContent = css;
    document.head.append(sheet);
    const out = ["headline", "subheading", "body", "caption"].map((role, i) => {
      const el = document.createElement("div");
      el.className = "khatt-" + role;
      document.body.append(el);
      const result = [
        parseFloat(getComputedStyle(el).fontSize),
        parseFloat(
          getComputedStyle(document.querySelector('[data-level="' + i + '"]'))
            .fontSize,
        ),
      ];
      el.remove();
      return result;
    });
    sheet.remove();
    return out;
  }, css);
  for (const [cssPx, viewPx] of sizes)
    assert.ok(Math.abs(cssPx - viewPx) < 0.01);
  await view(1440);
  await btn("مجلّة");
  await shot("arabic");
  await q(".systemPart select").first().selectOption("9");

  await q(".labWidth input").fill("320");
  await q(".labSettings input[type=range]").fill("150");
  await shot("extremes");
  const wide = JSON.parse(json);
  wide.width = 320;
  wide.scale = 150;
  wide.recipe.parts[1].size = 96;
  await upload(JSON.stringify(wide));
  await q(".labFoot .problem").filter({ hasText: "قصّ" }).waitFor();
  await shot("overflow");
  assert.ok(
    (await q(".labFoot").boundingBox()).y <
      (await q(".labDesk").boundingBox()).y,
  );
  await btn("تراجع");
  await q(".labWidth input").fill("768");
  await view(390);
  await shot("restored-mobile");
  console.log("Round 3 CSS pixel pairs", sizes);
}
