import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
export async function round9plus(browser, root) {
  const p = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  p.setDefaultTimeout(12000);
  const q = (s) => p.locator(s),
    folder = resolve("qa/regression-output/round9-plus"),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const file = (n) =>
    JSON.parse(readFileSync(resolve("qa/round9/" + n + ".json"), "utf8"));
  const sample = file("poster"),
    incoming = structuredClone(sample);
  incoming.project.design = 2;
  incoming.project.format = 0;
  incoming.project.typography.parts[0] = {
    id: "noto-kufi-arabic",
    size: 42,
    line: 1.6,
    w: 650,
  };
  incoming.project.title = "حُرُوف";
  incoming.project.body = "مِنَ الحِبْرِ إِلَى الوَرَق";
  const store = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const ready = () => q(".getPoster:enabled").waitFor();
  const compare = q(".launchCompare"),
    review = q(".projectReview"),
    tabs = q(".pcTabs button"),
    drag = q(".pcDrag");
  async function load(value) {
    await q(".transferFile").setInputFiles({
      name: "copy.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(value)),
    });
    await review.waitFor();
    await q(".acceptTransfer:enabled").waitFor();
  }
  async function start() {
    await compare.press("Enter");
    await drag.waitFor();
    await q(".pcChecks")
      .filter({
        hasText: /المحارف متاحة|Glyphs covered|محارف ناقصة|Missing glyphs/,
      })
      .waitFor();
  }
  async function shot(name) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      document.querySelector(".projectReview").scrollTop = 0;
      document.querySelector(".pcInfo")?.scrollTo(0, 0);
    });
    await p.waitForTimeout(160);
    await p.screenshot({ path: resolve(folder, name + ".png") });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("dialog[open],.pcInfo")].every(
            (el) => el.scrollWidth <= el.clientWidth + 1,
          ),
      ),
      name + " overflow",
    );
  }
  const original = "حُرُوف";
  for (const en of [true, false])
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      await p.goto(root + "posters");
      if (en) await q(".lang").tap();
      await q(".posterEdit textarea").first().fill(original);
      await ready();
      const before = await store();
      await q(".projectTrigger").tap();
      await load(incoming);
      await q(".transferFooter input").fill("حُرُوف · ٢");
      await start();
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
      await tabs.first().press(en ? "ArrowRight" : "ArrowLeft");
      await drag.waitFor();
      assert.equal(await tabs.nth(1).getAttribute("aria-pressed"), "true");
      await q(".pcFrame canvas")
        .first()
        .evaluate((c) => {
          if (c.height !== 1920) throw Error("story");
        });
      await tabs.nth(1).press("End");
      await drag.waitFor();
      assert.equal(await tabs.last().getAttribute("aria-pressed"), "true");
      assert.equal(
        await q(".pcFrame canvas")
          .first()
          .evaluate((c) => c.width),
        1920,
      );
      await tabs.last().press("Home");
      await drag.waitFor();
      assert.ok(
        await q(".pcViewport").evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.scrollHeight <= el.clientHeight + 1,
        ),
      );
      await drag.press("ArrowRight");
      assert.equal(await drag.inputValue(), "51");
      const box = await drag.boundingBox();
      await p.mouse.move(box.x + box.width * 0.51, box.y + box.height * 0.5);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * 0.73, box.y + box.height * 0.5, {
        steps: 8,
      });
      await p.mouse.up();
      assert.ok(+(await drag.inputValue()) > 65);
      await q(".pcSwitch button").first().tap();
      assert.equal(await drag.inputValue(), en ? "100" : "0");
      await q(".pcSwitch button").last().tap();
      assert.equal(await drag.inputValue(), en ? "0" : "100");
      await q(".pcSwitch button").nth(1).tap();
      await q(".pcZoom").tap();
      await q(".pcRange").press("ArrowLeft");
      assert.equal(await q(".pcRange").inputValue(), "49");
      assert.ok(
        await q(".pcViewport").evaluate(
          (el) =>
            el.scrollWidth > el.clientWidth ||
            el.scrollHeight > el.clientHeight,
        ),
      );
      if (en && [1440, 390].includes(width))
        await shot(width === 1440 ? "feature" : "feature-mobile");
      await q(".pcViewport").evaluate((el) => {
        el.scrollTo(0, 0);
      });
      assert.ok(
        await q(".pcFrame canvas").evaluateAll(
          (cs) =>
            cs[0].getBoundingClientRect().left ===
              cs[1].getBoundingClientRect().left &&
            cs[0].getBoundingClientRect().top ===
              cs[1].getBoundingClientRect().top,
        ),
      );
      await q(".pcZoom").tap();
      if (en) await p.keyboard.press("Escape");
      else await q(".pcBack").tap();
      await compare.waitFor();
      assert.equal(await q(".transferFooter input").inputValue(), "حُرُوف · ٢");
      await q(".cancelTransfer").tap();
      await p.keyboard.press("Escape");
      assert.equal(
        await q(".posterEdit textarea").first().inputValue(),
        original,
      );
      assert.equal(await store(), before);
    }
  await p.setViewportSize({ width: 1440, height: 960 });
  await q(".projectTrigger").tap();
  await load(file("session"));
  assert.ok(await compare.isDisabled());
  assert.equal(await q(".pcFrame canvas").count(), 0);
  await shot("missing");
  await q(".cancelTransfer").tap();
  const bad = structuredClone(incoming);
  bad.project.title = "ABCDEFGHIJKLMN";
  bad.project.scales = [150, 88, 92];
  bad.project.signature = "🪐🪐";
  await load(bad);
  await start();
  await q(".pcChecks small").filter({ hasText: "U+1FA90 × 2" }).waitFor();
  assert.equal(await q(".pcChecks [data-warning=true]").count(), 2);
  await shot("arabic");
  await q(".pcBack").tap();
  await q(".cancelTransfer").tap();
  await load(incoming);
  const prior = await store();
  await p.evaluate(() => {
    window.setter = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await q(".keepDraft").tap();
  await q(".transferFooter [role=alert]").waitFor();
  assert.equal(await store(), prior);
  assert.equal(await q(".posterEdit textarea").first().inputValue(), original);
  await p.evaluate(() => {
    Storage.prototype.setItem = window.setter;
  });
  await q(".keepDraft").tap();
  await review.waitFor({ state: "hidden" });
  assert.equal(await q(".posterEdit textarea").first().inputValue(), original);
  assert.equal(await q(".openProject").count(), 1);
  await p.screenshot({ path: resolve(folder, "result.png") });
  p.once("dialog", (d) => d.accept());
  await q(".openProject").first().click();
  await ready();
  const frozen = await store();
  await q(".projectTrigger").tap();
  await load(incoming);
  await start();
  await q(".pcSame").waitFor();
  for (let i = 0; i < 3; i++) {
    await tabs.nth(i).tap();
    await drag.waitFor();
    assert.ok(
      await q(".pcFrame canvas").evaluateAll(
        (cs, i) =>
          cs.length === 2 &&
          cs[0].toDataURL() === cs[1].toDataURL() &&
          cs[0].toDataURL() ===
            document.querySelectorAll(".previewSizes canvas")[i].toDataURL(),
        i,
      ),
    );
  }
  await shot("identical");
  await q(".pcBack").tap();
  await q(".cancelTransfer").tap();
  assert.equal(await store(), frozen);
  await load(file("session"));
  await q(".acceptTransfer").click();
  await q(".recoverPoster").waitFor();
  await q(".projectTrigger").tap();
  await load(incoming);
  assert.ok(await compare.isDisabled());
  assert.deepEqual(errors, []);
  await p.close();
  console.log(
    "PASS curtain, zoom, arrow keys, keep draft, identical canvases, clipping, glyphs, missing on either side",
  );
}
