import assert from "node:assert/strict";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
export async function round12(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [],
    downloads = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.on("download", (d) => downloads.push(d));
  p.setDefaultTimeout(9000);
  const q = (s) => p.locator(s),
    path = (n) => resolve("qa/regression-output/round12", n),
    input = q(".seriesEntry textarea"),
    next = q(".seriesNext"),
    send = q(".seriesDownload"),
    titles = q(".seriesTitle>input"),
    checks = q(".seriesTitle input[type=checkbox]"),
    pics = q(".seriesGrid img"),
    formats = q(".seriesSizes input"),
    status = q(".series [role=status]");
  const open = () => q(".seriesTrigger").tap(),
    esc = () => p.keyboard.press("Escape"),
    ready = () => q(".seriesDownload:enabled").waitFor();
  const stored = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const hashes = () =>
    q(".previewSizes canvas").evaluateAll((cs) => cs.map((c) => c.toDataURL()));
  async function shot(n) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      document.querySelector(".seriesList")?.scrollTo(0, 0);
    });
    await p.waitForTimeout(180);
    await p.screenshot({ path: path(n + ".png") });
    assert.ok(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll("dialog[open],.seriesList,.seriesRow"),
        ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      n,
    );
  }
  await p.addInitScript(() => {
    window.proofs = new Map();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      const result = draw.call(this, source, ...args);
      if (
        source instanceof HTMLCanvasElement &&
        Math.max(this.canvas.width, this.canvas.height) === 480 &&
        source.width >= 1080
      ) {
        window.proofs.set(this.canvas.toDataURL(), source.toDataURL());
      }
      return result;
    };
  });
  await p.goto(root);
  await q(".textBox textarea").fill("نُور");
  await q(".quickOut button").first().tap();
  await q(".posterEdit textarea").nth(1).fill("حُرُوفٌ 2026 / Font");
  await q(".getPoster:enabled").waitFor();
  await q(".projectTrigger").tap();
  await q(".projectsDialog input").fill("دَفْتَر");
  await q(".projectsDialog input").press("Enter");
  await q(".openProject").first().waitFor();
  await esc();
  const initial = await stored(),
    original = await hashes();
  await open();
  await input.fill(" \n  ");
  assert.ok(await next.isDisabled());
  await input.fill("س\n".repeat(9));
  assert.ok(await next.isDisabled());
  await input.fill("نُور\n \nنُور\n" + "A".repeat(30) + "\nABCDEFG 🪐");
  await next.tap();
  await pics.nth(11).waitFor();
  assert.equal(await titles.count(), 4);
  await q(".seriesLang").tap();
  await q(".series[dir=ltr]").waitFor();
  console.log(
    await q(".seriesLocate").innerText(),
    await q(".seriesRow").nth(2).innerText(),
  );
  assert.ok(await send.isDisabled());
  assert.match(await q(".seriesList").innerText(), /1FA90/);
  await q(".seriesRow").nth(2).scrollIntoViewIfNeeded();
  await p.screenshot({
    path: path(phase === "edge" ? "edge-return.png" : "edge-retest.png"),
  });
  await q(".seriesLocate").tap();
  await q("#series-2-0:focus").waitFor();
  await checks.nth(2).tap();
  assert.ok(await q(".seriesRow").nth(2).locator(".seriesFit").isDisabled());
  await titles.nth(3).fill("ABCDEFG");
  await q(".seriesFit").first().waitFor();
  await q(".seriesRow").last().locator(".seriesFit").first().tap();
  await ready();
  assert.ok((await status.innerText()).includes("9"));
  await formats.last().tap();
  await ready();
  assert.equal(await pics.count(), 8);
  await esc();
  await input.waitFor();
  await next.tap();
  await pics.nth(7).waitFor();
  await ready();
  assert.ok(!(await checks.nth(2).isChecked()));
  assert.match(await q(".seriesRow").last().innerText(), /83%/);
  await formats.last().tap();
  await ready();
  await p.evaluate(() => {
    const orig = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb, ...args) {
      HTMLCanvasElement.prototype.toBlob = orig;
      cb(null);
    };
  });
  await send.tap();
  await send.getByText("Retry").waitFor();
  assert.equal(downloads.length, 0);
  await p.evaluate(() => {
    const orig = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb, ...args) {
      HTMLCanvasElement.prototype.toBlob = orig;
      orig.call(this, (b) => setTimeout(() => cb(b), 450), ...args);
    };
  });
  await send.tap();
  await q(".series progress").waitFor();
  await q(".seriesBack").tap();
  await p.waitForTimeout(560);
  assert.equal(downloads.length, 0);
  await ready();
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    send.press("Enter"),
  ]);
  await dl.saveAs(path("series.zip"));
  const files = JSON.parse(
    execFileSync(
      "python",
      [
        "-B",
        resolve("qa/check_series.py"),
        path("series.zip"),
        JSON.stringify(
          [1, 2, 4].flatMap((row) => [0, 1, 2].map((i) => [row, i])),
        ),
      ],
      { encoding: "utf8", maxBuffer: 15e6 },
    ),
  );
  assert.deepEqual(files.slice(0, 3), files.slice(3, 6));
  const same = await q(".seriesRow[data-included=true] img").evaluateAll(
    async (nodes, files) => {
      for (const [i, node] of nodes.entries()) {
        if (window.proofs.get(node.src) !== "data:image/png;base64," + files[i])
          return false;
      }
      return true;
    },
    files,
  );
  assert.ok(same);
  await shot("after");
  console.log("PASS nine extracted images match corresponding previews");
  await q(".seriesClose").tap();
  assert.equal(await stored(), initial);
  assert.deepEqual(await hashes(), original);
  await p.goBack();
  await p.goForward();
  await p.reload();
  await q(".projectTrigger").tap();
  await q(".openProject").first().tap();
  await q(".getPoster:enabled").waitFor();
  assert.deepEqual(await hashes(), original);
  assert.equal(await stored(), initial);
  await open();
  assert.equal(await input.inputValue(), "");
  await input.fill("مَدَى\nإِيقَاع\nنُور / 26");
  await next.tap();
  await pics.nth(8).waitFor();
  for (const en of [false, true]) {
    if (en) await q(".seriesLang").tap();
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      if (width === 768)
        assert.equal(
          await q(".seriesRow")
            .first()
            .locator("section")
            .evaluateAll((ns) => new Set(ns.map((n) => n.offsetTop)).size),
          1,
        );
      await shot(
        (en ? "" : "ar-") +
          (width === 1440 ? "desktop" : width === 390 ? "mobile" : width),
      );
    }
  }
  await q(".seriesBack").tap();
  await input.fill("A\n".repeat(8));
  await next.tap();
  await pics.nth(23).waitFor();
  await ready();
  await q(".seriesClose").tap();
  assert.equal(await stored(), initial);
  assert.deepEqual(errors, []);
  console.log(
    "PASS series, limits, clipping, preserved draft, languages, export cancellation, retry",
  );
  await p.close();
}
