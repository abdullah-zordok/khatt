import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
export async function round8(browser, root) {
  const p = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const q = (s) => p.locator(s),
    dir = resolve("qa/regression-output/round8"),
    items = q(".packCards input"),
    dlg = q(".packDialog"),
    fields = q(".posterEdit textarea"),
    send = q(".packDownload");
  const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const ready = () => q(".getPoster:enabled").waitFor();
  const open = async () => {
    await q(".packTrigger").press("Enter");
    await dlg.waitFor();
  };
  const close = async () => {
    await p.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden" });
  };
  async function shot(name) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      document.querySelector(".packBody")?.scrollTo(0, 0);
    });
    await p.waitForTimeout(145);
    await p.screenshot({ path: resolve(dir, name + ".png") });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll(
              "dialog[open],.packBody,.packCards article",
            ),
          ].every((d) => d.scrollWidth <= d.clientWidth + 1),
      ),
      name + " overflow",
    );
  }
  async function verify(indices, name) {
    const expected = [];
    for (const i of indices) {
      const png = await q(".previewSizes canvas")
        .nth(i)
        .evaluate((c) => c.toDataURL().split(",")[1]);
      expected.push([
        i,
        createHash("sha256").update(Buffer.from(png, "base64")).digest("hex"),
      ]);
    }
    const [item] = await Promise.all([p.waitForEvent("download"), send.tap()]);
    assert.ok(!/[<>:"/\\|?*\u202e]/.test(item.suggestedFilename()));
    const path = resolve(dir, name + ".zip");
    await item.saveAs(path);
    execFileSync("python", [
      "-B",
      resolve("qa/check_pack.py"),
      path,
      JSON.stringify(expected),
    ]);
    return item.suggestedFilename();
  }
  await p.goto(root + "posters");
  const start = await storage();
  for (const en of [false, true])
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      await p.goto(root + "posters");
      if (en) await q(".lang").tap();
      await fields.first().fill(en ? "FORM" : "مِدَاد");
      await fields.nth(1).fill(en ? "Letterforms in motion" : "بَيْنَ السُّطُورِ");
      await fields.last().fill("01 / 2026");
      await ready();
      await open();
      assert.equal(await items.count(), 3);
      await shot(
        en
          ? "en" + width
          : width === 1440
            ? "desktop"
            : width === 390
              ? "mobile"
              : "ar" + width,
      );
      await items.nth(1).tap();
      assert.ok(!(await items.nth(1).isChecked()));
      await q(".packAdjust").first().press("Enter");
      await q(".postScale input:focus").waitFor();
      await p.keyboard.press("PageUp");
      await ready();
      await q(".returnPack").tap();
      await dlg.waitFor();
      assert.ok(!(await items.nth(1).isChecked()));
      await q(".packCount button").tap();
      await q(".packCount button").tap();
      assert.ok(await send.isDisabled());
      await q(".packCount button").tap();
      if (!en && [1440, 390].includes(width)) {
        await close();
        await q(".previewSizes button").nth(1).tap();
        await q(".postScale input").press("PageDown");
        await q(".postScale input").press("PageDown");
        await q(".previewSizes button").first().tap();
        await fields.first().fill("ABCDEFG");
        await q(".postScale input").press("End");
        await q(".previewSizes .attention").first().waitFor();
        await open();
        await q(".packCards article[data-blocked=true]").first().waitFor();
        assert.ok(await send.isDisabled());
        await shot(width === 1440 ? "feature" : "feature-mobile");
        const blocked = await q(".packCards article").evaluateAll((nodes) =>
          nodes.map((n) => n.dataset.blocked === "true"),
        );
        assert.deepEqual(blocked, [true, false, false]);
        for (const [i, b] of blocked.entries()) if (b) await items.nth(i).tap();
        assert.ok(await send.isEnabled());
        if (width === 1440) await shot("excluded");
        if (width === 1440)
          await verify(
            [0, 1, 2].filter((i) => !blocked[i]),
            "excluded",
          );
        await close();
        await fields.first().fill("مِدَاد");
        await q(".postScale input").press("Home");
        await ready();
        await open();
        await q(".packCount button").tap();
      }
      if (en && width === 360) {
        await items.first().tap();
        await items.last().tap();
        await verify([1], "one");
      }
      if (!en && width === 768) {
        await verify([0, 1, 2], "three");
        await shot("arabic");
      }
      await close();
      assert.equal(await storage(), start);
    }
  await p.goto(root + "posters");
  await p.setViewportSize({ width: 1440, height: 960 });
  await fields.first().fill("مِدَاد");
  await fields.nth(1).fill("جَمَالُ الحَرْفِ");
  await q(".projectTrigger").click();
  await q(".projectsDialog input").fill("../ مِدَاد : ١");
  await q(".projectsDialog input").press("Enter");
  await q(".projectsDialog [role=status]").filter({ hasText: "حُفظ" }).waitFor();
  await p.keyboard.press("Escape");
  const saved = await storage();
  await fields.last().fill("02 / 2026");
  await ready();
  await open();
  await p.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let calls = 0;
    HTMLCanvasElement.prototype.toBlob = function (cb, type) {
      if (++calls === 2) {
        setTimeout(() => cb(null), 100);
        return;
      }
      return original.call(this, cb, type);
    };
  });
  let downloads = 0;
  p.on("download", () => downloads++);
  await send.click();
  await q(".packDialog progress").waitFor();
  await send.filter({ hasText: "إعادة المحاولة" }).waitFor();
  assert.equal(downloads, 0);
  await shot("failure");
  assert.equal(await verify([0, 1, 2], "khatt"), "khatt-مِدَاد-١-posters.zip");
  await shot("result");
  await close();
  assert.equal(await storage(), saved);
  assert.equal(await fields.last().inputValue(), "02 / 2026");
  await fields.first().fill("🪐");
  await ready();
  await open();
  await q(".packCodes").waitFor();
  assert.ok(await send.isEnabled());
  await shot("glyphs");
  await close();
  await fields.first().fill("");
  await open();
  assert.ok(await send.isDisabled());
  await close();
  await p.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("khatt-posters-v1"));
    data.items[0].system.recipe.parts[0].id =
      "khatt-0123456789abcdef01234567.woff2";
    localStorage.setItem("khatt-posters-v1", JSON.stringify(data));
  });
  await p.reload();
  await q(".projectTrigger").click();
  await q(".openProject").first().click();
  await q(".recoverPoster").waitFor();
  await open();
  assert.ok(await send.isDisabled());
  await shot("missing");
  await q(".packAdjust").first().click();
  await q(".recoverPoster:focus").waitFor();
  assert.deepEqual(errors, []);
  await p.close();
  console.log(
    "PASS ZIP selection, independent Python checks, failure, retry, draft safety, both locales",
  );
}
