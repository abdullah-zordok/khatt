import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
export async function round11(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(8000);
  const q = (s) => p.locator(s),
    fields = q(".posterEdit textarea"),
    start = q(".repairStart"),
    apply = q(".repairApply"),
    send = q(".packDownload"),
    items = q(".packCards input"),
    rows = q(".repairGrid article"),
    path = (n) => resolve("qa/regression-output/round11", n);
  const esc = () => p.keyboard.press("Escape"),
    open = () => q(".packTrigger").tap(),
    review = async () => {
      await start.press("Enter");
      await rows.first().waitFor();
    },
    stored = () => p.evaluate(() => localStorage.getItem("khatt-posters-v1"));
  async function shot(name) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      document.querySelector(".packBody")?.scrollTo(0, 0);
    });
    await p.waitForTimeout(135);
    await p.screenshot({ path: path(name + ".png") });
    assert.ok(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "dialog[open],.packBody,.repairGrid article",
          ),
        ].every((x) => x.scrollWidth <= x.clientWidth + 1),
      ),
      name,
    );
  }
  const digest = (b) => createHash("sha256").update(b).digest("hex");
  async function hashes(locator) {
    return (
      await locator.evaluateAll((cs) =>
        cs.map((c) => c.toDataURL().split(",")[1]),
      )
    ).map((s) => digest(Buffer.from(s, "base64")));
  }
  const thumbs = q(".previewSizes canvas");
  await p.goto(root);
  await q(".textBox textarea").fill("ABCDEFG");
  await q(".quickOut button").first().tap();
  await fields.nth(1).fill("حُرُوفٌ 2026 / Font 🪐");
  for (const i of [0, 1]) {
    await q(".previewSizes button").nth(i).tap();
    await q(".postScale input").press("End");
  }
  await q(".projectTrigger").tap();
  await q(".projectsDialog input").fill("حُرُوفٌ");
  await q(".projectsDialog input").press("Enter");
  await q(".openProject").first().waitFor();
  await esc();
  const initial = await stored();
  await open();
  await review();
  assert.equal(await rows.count(), 2);
  const first = await hashes(thumbs);
  console.log(await q(".packDialog").innerText());
  assert.match(await q(".repairBody").innerText(), /1FA90/);
  await q(".repairLang").tap();
  await q(".repairBody[dir=ltr]").waitFor();
  await esc();
  await items.nth(1).tap();
  await review();
  assert.equal(await rows.count(), 1);
  await shot("cancel-retest");
  assert.ok(
    await q(".repairCancel,.repairApply").evaluateAll((nodes) =>
      nodes.every((x) => {
        const b = x.getBoundingClientRect();
        return x.contains(
          document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
        );
      }),
    ),
  );
  await q(".repairCancel").tap();
  assert.deepEqual(await hashes(thumbs), first);
  await review();
  await apply.tap();
  await q(".packDownload:enabled").waitFor();
  const subset = await hashes(thumbs);
  assert.deepEqual(subset.slice(1), first.slice(1));
  assert.notEqual(subset[0], first[0]);
  await q(".repairUndo").tap();
  await start.waitFor();
  assert.deepEqual(await hashes(thumbs), first);
  await items.nth(1).tap();
  await esc();
  await fields.first().fill("A".repeat(24));
  await open();
  await review();
  console.log(await q(".packDialog").innerText());
  await shot(phase === "edge" ? "limit" : "edge-retest");
  assert.ok(await q(".repairExclude input").count());
  await q(".repairCancel").tap();
  assert.ok(await send.isDisabled());
  await review();
  const longBefore = await hashes(thumbs);
  await apply.tap();
  await start.waitFor();
  assert.ok(await send.isDisabled());
  assert.deepEqual((await hashes(thumbs)).slice(0, 2), longBefore.slice(0, 2));
  await review();
  assert.ok(await apply.isDisabled());
  await q(".repairExclude input").tap();
  await apply.tap();
  await q(".packDownload:enabled").waitFor();
  await q(".repairUndo").tap();
  await start.waitFor();
  assert.ok(await items.nth(1).isChecked());
  await review();
  await q(".repairExclude input").tap();
  await apply.tap();
  await q(".packDownload:enabled").waitFor();
  await q(".packCards").waitFor();
  assert.ok(!(await items.nth(1).isChecked()));
  console.log(await q(".packDialog").innerText());
  assert.equal(await stored(), initial);
  await esc();
  await p.goBack();
  await p.goForward();
  await p.reload();
  await q(".projectTrigger").tap();
  await q(".openProject").first().tap();
  await open();
  await review();
  assert.deepEqual(await hashes(thumbs), first);
  assert.equal(await stored(), initial);
  assert.deepEqual(errors, []);
  if (phase !== "final") {
    await p.close();
    return;
  }
  const expected = await hashes(q(".repairGrid figure:nth-child(2) canvas"));
  assert.match(await rows.nth(1).innerText(), /83%/);
  await apply.press("Enter");
  await q(".packDownload:enabled").waitFor();
  const actual = await hashes(thumbs);
  assert.deepEqual(actual, [...expected, first[2]]);
  await shot("after");
  await esc();
  await open();
  await q(".packDownload:enabled").waitFor();
  const [file] = await Promise.all([p.waitForEvent("download"), send.tap()]);
  await file.saveAs(path("proof.zip"));
  execFileSync("python", [
    "-B",
    resolve("qa/check_pack.py"),
    path("proof.zip"),
    JSON.stringify(actual.map((h, i) => [i, h])),
  ]);
  await esc();
  for (const i of [0, 1, 2]) {
    await q(".previewSizes button").nth(i).tap();
    await q(".getPoster:enabled").waitFor();
    const [png] = await Promise.all([
      p.waitForEvent("download"),
      q(".getPoster").tap(),
    ]);
    assert.equal(digest(readFileSync(await png.path())), actual[i]);
  }
  assert.equal(await stored(), initial);
  await p.reload();
  await q(".projectTrigger").tap();
  await q(".openProject").first().tap();
  await open();
  await review();
  assert.deepEqual(await hashes(thumbs), first);
  await esc();
  await esc();
  await fields.first().fill("مَدِينَةُ الحُرُوفِ");
  await fields.nth(1).fill("مُلْتَقَى الخَطِّ 2026 / Type");
  await fields.last().fill("KHATT / 11");
  for (const en of [false, true]) {
    if (en) await q(".lang").tap();
    await open();
    await review();
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 960 : width === 768 ? 1024 : 844,
      });
      await shot(
        (en ? "" : "ar-") +
          (width === 1440 ? "desktop" : width === 390 ? "mobile" : width),
      );
    }
    await q(".repairCancel").tap();
    await esc();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS batch repair, undo, exclusion, edge, stored, ZIP & PNG bytes, bilingual review",
  );
  await p.close();
}
