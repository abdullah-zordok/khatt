import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const route = "/proofs/batch";
const sample =
  "تأكيد\nاستعراض المستندات والملفّات المرفقة\nحَمِّل 24h / ١٢٣\n🪐\nتأكيد";
const result = '[data-testid="batch-results"]';
const ready = result + "[data-state=ready]";
export async function checkBatch(open, settled, out) {
  await more(open, out);
  for (const width of [1440, 360, 390, 768]) {
    const { p, context, requests } = await open(width, route);
    const q = (s) => p.locator(s);
    const text = q("#batchText");
    await q(ready).waitFor();
    await settled(p);
    assert.equal(await q(".logo img:visible").count(), 1);
    assert.ok(!requests.some((f) => /PosterStudio|TypeLab/.test(f.name)));
    const fonts = new Set(
      requests.filter((f) => f.name.endsWith("woff2")).map((f) => f.name),
    );
    assert.equal(fonts.size, 6);
    for (const lang of ["ar", "en"]) {
      if (lang === "en") await q(".lang").press("Enter");
      await settled(p);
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
      assert.equal(await q("html").getAttribute("lang"), lang);
      assert.equal(await q("tbody tr").count(), 5);
    }
    await text.fill(sample);
    await q(ready).waitFor();
    const row = q('[data-line="2"]');
    assert.equal(await q(".batchRuler span").count(), 4);
    assert.equal(await row.locator("td.over").count(), 3);
    assert.equal(await q("td.batchMissing").count(), 1);
    assert.match(await q(".batchMissing").innerText(), /U\+1FA90/);
    const compare = await p.evaluate(() => {
      const el = document.createElement("span");
      el.dir = "rtl";
      el.style.cssText =
        'position:fixed;white-space:pre;font:400 16px/1.9 "Noto Naskh Arabic","Noto Naskh Arabic Latin",sans-serif; padding-inline:16px;width:max-content';
      document.body.append(el);
      const rows = [
        ...document.querySelectorAll("tbody tr:not(:has(.batchMissing))"),
      ].map((r) => {
        el.textContent = r.querySelector(".batchEdit bdi").textContent;
        const w = el.getBoundingClientRect().width;
        return {
          expected: [112, 160, 216].map((n) => Math.max(0, Math.ceil(w - n))),
          actual: [...r.querySelectorAll("td")].map((c) => +c.dataset.excess),
        };
      });
      el.remove();
      return rows;
    });
    for (const r of compare) assert.deepEqual(r.expected, r.actual);
    await q(".batchProblems").click();
    assert.equal(await q('[data-line="1"]').count(), 0);
    if (width < 768) await row.locator("button").tap();
    else await row.locator("button").press("Enter");
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      "batchText",
    );
    assert.equal(
      await text.evaluate((el) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
      sample.split("\n")[1],
    );
    await p.evaluate(() => {
      const original = Element.prototype.getBoundingClientRect;
      window.rulerReads = [];
      Element.prototype.getBoundingClientRect = function () {
        if (this.parentElement?.classList.contains("batchRuler"))
          window.rulerReads.push(this.textContent);
        return original.call(this);
      };
    });
    await p.keyboard.insertText("نعم");
    await row.waitFor({ state: "detached" });
    assert.deepEqual(await p.evaluate(() => window.rulerReads), ["نعم"]);
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      q(".batchExport").click(),
    ]);
    const path = resolve(out, "report" + width + ".json");
    await download.saveAs(path);
    const data = JSON.parse(readFileSync(path, "utf8"));
    assert.equal(data.rows.length, 5);
    assert.equal(data.rows[1].text, "نعم");
    assert.equal(data.rows[1].status, "fits");
    assert.equal(data.rows[2].text, sample.split("\n")[2]);
    assert.equal(data.rows[3].status, "unmeasurable");
    assert.equal(data.rows[3].overflow, null);
    assert.ok(!JSON.stringify(data).includes("woff2"));
    await q(".batchProblems").click();
    const edited = await text.inputValue();
    await q('.proofModes a[href="/proofs"]').click();
    await q(".proofText").first().waitFor();
    await p.goBack();
    await q(ready).waitFor();
    assert.equal(await text.inputValue(), edited);
    await p.reload();
    await q(ready).waitFor();
    assert.equal(await text.inputValue(), edited);
    await text.fill(" \n ");
    await q(result + '[data-state="empty"]').waitFor();
    assert.ok(await q(".batchExport").isDisabled());
    await text.fill("زر\n".repeat(41));
    await q(result + '[data-state="error"]').waitFor();
    assert.ok(await q(".batchExport").isDisabled());
    await text.fill("زر");
    await q(ready).waitFor();
    await q(".batchProblems").click();
    await q(".batchNotice").waitFor();
    await context.close();
    console.log(
      "PASS",
      width,
      "language, layout, exact widths, missing, edit, filter, export, history, refresh, limits",
    );
  }
}

async function more(open, out) {
  const text = "مُرَاجَعَةُ الطَّلَبِ";
  const key = "khatt-project-guide-v1";
  const file = "public/fonts/cairo-arabic-wght-normal.woff2";
  const id =
    "khatt-" +
    createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 24) +
    ".woff2";
  const { p, context, requests } = await open(390, "/proofs");
  const q = (s) => p.locator(s);
  await q(".proofText").first().waitFor();
  assert.ok(!requests.some((r) => r.name.includes("BatchProof")));
  await q('.proofModes a[href="/proofs/batch"]').tap();
  await q(ready).waitFor();
  await q("#batchText").fill(text);
  await q(".batchInputs button").tap();
  assert.notEqual(await q("#batchText").inputValue(), text);
  await q("#batchText").fill(text);
  await q('.guideMenu a[href="/guide"]').tap();
  await q(".guideControls .dark:enabled").tap();
  const rec = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  rec.parts[1] = { ...rec.parts[1], id, w: 643 };
  await p.evaluate(
    ([k, r]) => localStorage.setItem(k, JSON.stringify(r)),
    [key, rec],
  );
  await q('.guideMenu a[href="/proofs"]').tap();
  await q('.proofModes a[href="/proofs/batch"]').tap();
  await p.reload();
  await q(".relinkGuide input").waitFor();
  assert.equal(await q(ready).count(), 0);
  await q(".relinkGuide input").setInputFiles(
    "public/fonts/amiri-arabic-400-normal.woff2",
  );
  await q(".relinkGuide [role=alert]").waitFor();
  await q(".relinkGuide input").setInputFiles(file);
  await q(ready).waitFor();
  assert.equal(await q("#batchText").inputValue(), text);
  assert.match(await q(".batchSpec").innerText(), /643/);
  assert.equal(await q("td.batchMissing").count(), 0);
  await q("#batchText").fill("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  assert.equal(await q("td.batchMissing").count(), 1);
  assert.equal(await q("td.fit").count(), 0);
  await p.reload();
  await q(".relinkGuide input").waitFor();
  assert.deepEqual(
    await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key),
    rec,
  );
  await context.close();
  console.log(
    "PASS single proof entry, undo, local font unavailable, mismatch, reconnect 643, no fallback",
  );
  let deny = true;
  const failed = await open(
    360,
    route,
    (u) => deny && u.pathname.includes("noto-naskh-arabic-arabic"),
  );
  const a = failed.p;
  await a.locator(".guideLab [role=alert] button").waitFor();
  assert.equal(await a.locator(ready).count(), 0);
  assert.ok(await a.locator(".batchExport").isDisabled());
  deny = false;
  await a.locator(".guideLab [role=alert] button").tap();
  await a.locator(ready).waitFor();
  await a.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error("quota");
    };
  });
  await a.locator("#batchText").fill(text);
  await a.locator('.proofModes a[href="/proofs"]').tap();
  await a.goBack();
  await a.locator(ready).waitFor();
  assert.equal(await a.locator("#batchText").inputValue(), text);
  await failed.context.close();
  console.log("PASS failed font, retry, quota fallback in memory");
  const old = await open(1440, "/");
  const b = old.p;
  await b.locator('.board canvas[style*="visible"]').waitFor();
  assert.equal(await b.locator(".logo img:visible").count(), 1);
  assert.ok(
    !old.requests.some((r) =>
      /BatchProof|PosterStudio|TypeLab|ProjectGuide|font.worker/.test(r.name),
    ),
  );
  await b.locator("#sampleInput").fill("خَطّ");
  await b.locator(".quickOut button").first().click();
  await b.locator(".getPoster:enabled").waitFor();
  assert.equal(
    await b.locator(".posterEdit textarea").first().inputValue(),
    "خَطّ",
  );
  await b.locator('header a[href="/system"]').click();
  await b.locator(".proofPaper").waitFor();
  await b.goBack();
  await b.locator(".getPoster:enabled").waitFor();
  await old.context.close();
  for (const [path, selector] of [
    ["/posters", ".getPoster:enabled"],
    ["/system", ".proofPaper"],
    ["/subtitles", ".cueText"],
    ["/handoff", ".vttFile:enabled"],
  ]) {
    const direct = await open(390, path);
    await direct.p.locator(selector).waitFor();
    assert.equal(await direct.p.locator(".logo img:visible").count(), 1);
    await direct.context.close();
  }
  console.log("PASS old lazy routes and direct guide tools");
}
