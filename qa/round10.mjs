import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
export async function round10(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(10000);
  const q = (s) => p.locator(s),
    errors = [],
    folder = resolve("qa/regression-output/round10");
  p.on("pageerror", (e) => errors.push(e.message));
  const store = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const data = () =>
    p.evaluate(
      () => JSON.parse(localStorage.getItem("khatt-posters-v1")).items,
    );
  const originalFile = resolve("qa/round9/poster.json"),
    source = readFileSync(originalFile, "utf8");
  const candidate = JSON.parse(source),
    c = candidate.project;
  c.title = "مَدَى";
  c.body = "حُرُوفٌ 2026 / Font";
  c.signature = "07 / 2026";
  c.design = 2;
  c.format = 1;
  c.typography.parts[0] = {
    id: "noto-kufi-arabic",
    w: 650,
    line: 1.6,
    size: 42,
  };
  c.scales = [112, 88, 100];
  const ready = () => q(".getPoster:enabled").waitFor(),
    fields = q(".posterEdit textarea"),
    projects = q(".projectTrigger"),
    go = q(".selectTransfer"),
    file = q(".transferFile"),
    save = q(".saveSelected"),
    newName = q(".selectFoot input"),
    after = q(".editSide").last().locator("canvas");
  const box = (k) => q('.pickRow input[value="' + k + '"]');
  async function shot(name, top = true) {
    await p.evaluate(async (top) => {
      await document.fonts.ready;
      if (top) document.querySelector(".selectBody")?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    }, top);
    await p.waitForTimeout(170);
    await p.screenshot({ path: resolve(folder, name + ".png") });
  }
  async function setup(en) {
    await p.goto(root);
    if (en) await q(".lang").tap();
    await q(".textBox textarea").fill("سَطْر");
    await q(".quickOut button").first().tap();
    await fields.nth(1).fill("وَرَقٌ وَحِبْر");
    await fields.last().fill("2026 / 05");
    for (const [i, key] of ["PageDown", "PageUp", "PageDown"].entries()) {
      await q(".previewSizes button").nth(i).tap();
      await q(".postScale input").press(key);
    }
    await q(".previewSizes button").first().tap();
    await ready();
    await projects.tap();
    await q(".projectsDialog input").fill("مجلّة");
    await q(".projectsDialog input").press("Enter");
    await q(".openProject").first().waitFor();
  }
  async function put(value) {
    await file.setInputFiles({
      name: "incoming.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(value)),
    });
  }
  async function open(value) {
    await put(value);
    await go.press("Enter");
    await q(".selectSheet").waitFor();
  }
  const edge = structuredClone(candidate);
  edge.project.name = "م".repeat(64);
  edge.project.title = "A".repeat(300);
  edge.project.body = "مُشَكَّل 2026 / Font 🪐🪐";
  edge.project.scales = [150, 30, 150];
  await setup(false);
  const initial = await store();
  const broken = structuredClone(candidate);
  delete broken.project.scales;
  await put(broken);
  await q(".projectsDialog [role=alert]").waitFor();
  assert.equal(await q(".projectReview").count(), 0);
  await open(edge);
  await box("title").tap();
  await box("body").tap();
  await box("square").tap();
  await q(".editHealth").filter({ hasText: "U+1FA90" }).waitFor();
  await q(".selectLang").tap();
  await save.filter({ hasText: "Save copy" }).waitFor();
  assert.ok(await box("title").isChecked());
  await newName.fill("...");
  assert.ok(await save.isDisabled());
  await newName.fill("مجلّة");
  await q(".selectFoot small").waitFor();
  await shot(phase === "edge" ? "edge" : "edge-retest");
  if (phase !== "edge") {
    assert.match(await q(".selectFoot small").innerText(), /Will be saved as/);
    assert.match(await q(".editSummary").innerText(), /Square, Story, Wide/);
    assert.ok(
      await q(".pickSource").evaluate(
        (el) => el.scrollWidth > el.clientWidth && el.clientHeight < 30,
      ),
    );
    await q(".pickExpand").tap();
    const long = q(".pickRow").first().locator("bdi");
    assert.equal((await long.textContent()).length, 300);
    assert.ok(
      await long.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight > 100,
      ),
    );
    await shot("edge-controls-retest", false);
    await q(".pickExpand").tap();
  }
  console.log(
    "edge",
    await q(".selectSheet").evaluate((el) => ({
      width: el.clientWidth,
      scroll: el.scrollWidth,
      text: el.innerText.slice(0, 700),
    })),
  );
  await q(".selectBack").tap();
  await go.waitFor();
  await q(".cancelTransfer").tap();
  assert.equal(await store(), initial);
  const local = JSON.parse(
    readFileSync(resolve("qa/round9/session.json"), "utf8"),
  );
  await open(local);
  await box("type").tap();
  await q(".editCanvas span").filter({ hasText: /مفقود/ }).waitFor();
  assert.ok(await save.isDisabled());
  await box("type").tap();
  await box("title").tap();
  await q(".saveSelected:enabled").waitFor();
  await q(".dropSelected").tap();
  await p.keyboard.press("Escape");
  assert.equal(await store(), initial);
  await p.goBack();
  await q(".editor").waitFor();
  await p.goForward();
  await ready();
  assert.equal(await fields.first().inputValue(), "سَطْر");
  await p.reload();
  await projects.tap();
  await q(".openProject").first().tap();
  await ready();
  assert.deepEqual((await data())[0].scales, [88, 112, 88]);
  assert.equal(await store(), initial);
  if (phase === "edge") {
    assert.deepEqual(errors, []);
    await p.close();
    console.log("PASS edge flow");
    return;
  }
  await finalRun();
  async function finalRun() {
    const report = async () =>
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [
              ...document.querySelectorAll(
                "dialog[open],.selectBody,.selectFoot",
              ),
            ].every((d) => d.scrollWidth <= d.clientWidth + 1),
        ),
      );
    const png = async (locator) =>
      locator.evaluate((canvas) => canvas.toDataURL().split(",")[1]);
    const hash = (b) => createHash("sha256").update(b).digest("hex");
    for (const en of [true, false])
      for (const width of [1440, 768, 390, 360]) {
        await p.setViewportSize({
          width,
          height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
        });
        await p.goto(root + "posters");
        if (en) await q(".lang").tap();
        await projects.tap();
        await q(".openProject").last().tap();
        await ready();
        await projects.tap();
        const kept = await store();
        await open(candidate);
        await box("title").press("Space");
        await box("body").tap();
        assert.ok(
          (await q(".pickRow:has(input[value=body]) bdi").innerText()).includes(
            "\u20662026 / Font\u2069",
          ),
        );
        await box("type").tap();
        await box("story").tap();
        await q(".selectTabs button").first().tap();
        await q(".saveSelected:enabled").waitFor();
        await report();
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
        if (width === 390) {
          await q(".selectBody").evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
          await shot(en ? "choices-en" : "choices-ar", false);
        }
        assert.equal(await store(), kept);
        if (!en && width === 360) {
          await newName.fill("مجلّة");
          const expected = [];
          for (let i = 0; i < 3; i++) {
            await q(".selectTabs button").nth(i).tap();
            await q(".saveSelected:enabled").waitFor();
            expected.push(hash(Buffer.from(await png(after), "base64")));
          }
          await p.evaluate(() => {
            window.setter = Storage.prototype.setItem;
            Storage.prototype.setItem = () => {
              throw new DOMException("full", "QuotaExceededError");
            };
          });
          await save.tap();
          await q(".selectFoot [role=alert]").waitFor();
          assert.equal(await store(), kept);
          await p.evaluate(() => {
            Storage.prototype.setItem = window.setter;
          });
          await save.tap();
          await q(".selectSheet").waitFor({ state: "hidden" });
          const [result, old] = await data();
          assert.equal(result.name, "مجلّة (2)");
          assert.notEqual(result.id, old.id);
          assert.equal(result.title, c.title);
          assert.equal(result.body, c.body);
          assert.equal(result.signature, "2026 / 05");
          assert.deepEqual(result.scales, [88, 88, 88]);
          assert.equal(result.system.recipe.parts[0].id, "noto-kufi-arabic");
          assert.equal(result.design, old.design);
          assert.deepEqual(
            old,
            JSON.parse(JSON.parse(kept)["khatt-posters-v1"]).items[0],
          );
          assert.equal(await fields.first().inputValue(), "سَطْر");
          await q(".openProject").first().tap();
          await ready();
          await shot("after");
          await p.reload();
          await projects.tap();
          await q(".openProject").first().tap();
          await ready();
          for (let i = 0; i < 3; i++) {
            await q(".previewSizes button").nth(i).tap();
            await ready();
            const [dl] = await Promise.all([
              p.waitForEvent("download"),
              q(".getPoster").tap(),
            ]);
            await dl.saveAs(resolve(folder, "output-" + i + ".png"));
            assert.equal(hash(readFileSync(await dl.path())), expected[i]);
          }
        } else {
          await p.keyboard.press("Escape");
          await go.waitFor();
          await q(".cancelTransfer").tap();
          assert.equal(await store(), kept);
        }
      }
    assert.equal(readFileSync(originalFile, "utf8"), source);
    assert.deepEqual(errors, []);
    await p.close();
    console.log(
      "PASS selective transfer, all viewports, localization, independent sources, rollback, persistence, PNG x3",
    );
  }
}
