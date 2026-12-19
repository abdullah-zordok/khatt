import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const route = "/proofs/numbers";
const root = '[data-testid="number-proof"]';
const ready = root + "[data-state=ready]";
const key = "khatt-number-proof-v1";
export async function checkNumbers(open, settled, out) {
  for (const width of [390, 360, 768, 1440]) {
    const { context, p, requests } = await open(width, route);
    const q = (s) => p.locator(s);
    await q(ready).waitFor();
    assert.ok(
      !requests.some((r) =>
        /BatchProof|TitleFit|RecipePanel|PosterStudio/.test(r.name),
      ),
    );
    for (const lang of ["ar", "en"]) {
      if (lang === "en") await q(".lang").press("Enter");
      await settled(p);
      assert.equal(await q("html").getAttribute("lang"), lang);
      await p.screenshot({
        path: resolve(out, lang + width + ".png"),
        fullPage: true,
      });
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
      );
      assert.equal(await q(".numLine").count(), 10);
      assert.equal(await q(".numTest").count(), 2);
      assert.ok(await q(".numExport").isEnabled());
    }
    const input = q("#numberValues");
    await input.fill("٨٫٠٠\n001,000.30\n−12.56\n999999999.99");
    await q("#numberWidth").press("Home");
    await q(ready).waitFor();
    assert.equal(await q("#numberWidth").inputValue(), "80");
    const rows = q("[data-digits=latin] .numLine");
    assert.ok(+(await rows.last().getAttribute("data-excess")) > 0);
    if (width === 390)
      await p.screenshot({
        path: resolve(out, "overflow.png"),
        fullPage: true,
      });
    if (width < 768) await rows.nth(1).tap();
    else await rows.nth(1).press("Enter");
    assert.equal(
      await p.evaluate(() => {
        const i = document.activeElement;
        return i.value.slice(i.selectionStart, i.selectionEnd);
      }),
      "001,000.30",
    );
    const toggle = q(".numToggle input");
    await toggle.press("Space");
    assert.equal(await toggle.isChecked(), false);
    await q(".numSave").click();
    await q(".numSave:disabled").waitFor();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      q(".numExport").click(),
    ]);
    const file = resolve(out, "report" + width + ".json");
    await download.saveAs(file);
    const data = JSON.parse(readFileSync(file));
    assert.equal(data.tabular, false);
    assert.equal(data.width, 80);
    assert.deepEqual(data.arabic.rows[1].text, ["٠٠١٬٠٠٠", "٫٣٠"]);
    assert.equal(data.latin.rows[3].text.join(""), "999999999.99");
    // Independent widths read from the actual two spans, including clipped text.
    for (const script of ["arabic", "latin"]) {
      const check = await q(
        "[data-digits=" + script + "] .numFrame",
      ).evaluateAll((frames) =>
        frames.map((f) => {
          const [a, b] = f.children;
          const end = b.getBoundingClientRect().left;
          const frame = f.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(b);
          const total =
            Math.max(0, frame.left - a.getBoundingClientRect().left) +
            Math.max(
              0,
              end + range.getBoundingClientRect().width - frame.right,
            );
          return { anchor: end - frame.left, total: Math.ceil(total) };
        }),
      );
      assert.equal(check.length, 4);
      for (const [i, r] of check.entries()) {
        assert.equal(r.anchor, data[script].anchor);
        assert.equal(r.total, data[script].excess[i]);
      }
    }
    await q("#numberWidth").press("End");
    assert.equal(await rows.last().getAttribute("data-excess"), "0");
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
    );
    await p.reload();
    await q(ready).waitFor();
    assert.equal(await q("#numberWidth").inputValue(), "80");
    assert.equal(await toggle.isChecked(), false);
    assert.match(await input.inputValue(), /001,000.30/);
    await input.fill("1,2");
    await q(root + "[data-state=error]").waitFor();
    assert.ok(await q(".numExport").isDisabled());
    await input.fill(" ");
    await q(root + "[data-state=empty]").waitFor();
    await input.fill("٩٩");
    await q(ready).waitFor();
    await q('.proofModes a[href="/proofs/batch"]').click();
    await q("[data-testid=batch-results][data-state=ready]").waitFor();
    await p.goBack();
    await q(ready).waitFor();
    assert.equal(await input.inputValue(), "٩٩");
    await q('.proofModes a[href="/proofs"]').click();
    await q(".proofText").first().waitFor();
    await q('.guideMenu a[href="/guide"]').click();
    await q(".guidePreview").waitFor();
    await q('.proofModes a[href="/proofs/numbers"]').click();
    await q(ready).waitFor();
    await context.close();
    console.log(
      "PASS",
      width,
      "Arabic + English, overflow, export, selection, save, reload, history, batch, proofs, guide",
    );
  }
  const { p, context } = await open(390, route);
  await p.locator(ready).waitFor();
  const b = await context.newPage();
  await b.goto(p.url());
  await b.locator(ready).waitFor();
  await b.fill("#numberValues", "123");
  await p.fill("#numberValues", "٤٥");
  await p.click(".numSave");
  await b.locator(".numLatest").waitFor();
  assert.ok(await b.locator(".numSave").isDisabled());
  assert.equal(await b.inputValue("#numberValues"), "123");
  await b.click(".numLatest");
  assert.equal(await b.inputValue("#numberValues"), "٤٥");
  await b.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error("quota");
    };
  });
  await b.fill("#numberValues", "٧");
  await b.click(".numSave");
  await b.locator(".numTools [role=alert]").waitFor();
  assert.equal(await b.inputValue("#numberValues"), "٧");
  assert.equal(
    await b.evaluate((k) => JSON.parse(localStorage.getItem(k)).raw, key),
    "٤٥",
  );
  await b.close();
  await p.evaluate((k) => localStorage.setItem(k, "broken"), key);
  await p.reload();
  await p.locator(".numTools [role=alert]").waitFor();
  await p.fill("#numberValues", "22");
  assert.ok(await p.locator(".numSave").isDisabled());
  assert.equal(await p.evaluate((k) => localStorage.getItem(k), key), "broken");
  await context.close();
  console.log("PASS cross-tab conflict, quota, corrupt draft preserved");
  let block = true;
  const fail = await open(
    360,
    route,
    (u) => block && u.pathname.includes("noto-naskh-arabic-arabic"),
  );
  await fail.p.locator(".guideLab [role=alert] button").waitFor();
  await fail.p.locator(".numExport:disabled").waitFor();
  block = false;
  await fail.p.locator(".guideLab [role=alert] button").tap();
  await fail.p.locator(ready).waitFor();
  await fail.context.close();
  console.log("PASS no false positive after font failure, retry");
  const old = await open(390, "/");
  await old.p.locator('.board canvas[style*="visible"]').waitFor();
  assert.ok(
    !old.requests.some((r) =>
      /NumberProof|TitleFit|BalanceLab|RecipePanel|font.worker/.test(r.name),
    ),
  );
  await old.p.locator('header a[href="/pairing"]').tap();
  await old.p.locator(".recipes").waitFor();
  await old.p.locator('header a[href="/compare"]').tap();
  await old.p.locator(".wrapToggle").tap();
  await old.p.locator(".findSize").waitFor();
  await old.p.locator(".balanceToggle").tap();
  await old.p.locator(".balanceText").first().waitFor();
  await old.context.close();
  console.log("PASS home deferred chunks, pairing, wrapping and balance");
  const local = await open(390, "/guide");
  const arabic = "public/fonts/cairo-arabic-wght-normal.woff2";
  const id =
    "khatt-" +
    createHash("sha256")
      .update(readFileSync(arabic))
      .digest("hex")
      .slice(0, 24) +
    ".woff2";
  await local.p.locator(".guideControls .dark:enabled").tap();
  await local.p.evaluate((id) => {
    const k = "khatt-project-guide-v1",
      rec = JSON.parse(localStorage.getItem(k));
    rec.parts[1] = { ...rec.parts[1], id, w: 643 };
    localStorage.setItem(k, JSON.stringify(rec));
  }, id);
  await local.p.goto(new URL(route, local.p.url()).href);
  await local.p.locator(".relinkGuide input").waitFor();
  assert.equal(await local.p.locator(ready).count(), 0);
  await local.p.locator(".relinkGuide input").setInputFiles(arabic);
  await local.p.locator(ready).waitFor();
  await local.p.fill("#numberValues", "١٢٣٫٤٥");
  assert.ok(await local.p.locator("[data-digits=arabic] .numFrame").count());
  assert.equal(
    await local.p
      .locator("[data-digits=latin] .numTest")
      .getAttribute("data-test"),
    "unavailable",
  );
  await local.context.close();
  console.log("PASS local font absent, reconnected, incomplete digit set");
}
