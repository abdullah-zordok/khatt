import assert from "node:assert/strict";
import { resolve } from "node:path";
export async function round14(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(12000);
  const q = (s) => p.locator(s),
    errors = [],
    box = q(".textBox textarea"),
    mode = q(".wrapToggle"),
    width = q(".wrapSettings input[type=number]"),
    limit = q(".wrapSettings select"),
    live = q(".wrapProof .wrapText"),
    find = q(".findSize"),
    cards = q(".fitCard"),
    apply = q(".fitApply"),
    undo = q(".fitUndo"),
    sync = q(".compareTools button").nth(1),
    cancel = q(".fitCancel");
  p.on("pageerror", (e) => errors.push(e.message));
  const sample = "مَدِينَةُ الحُرُوفِ";
  const sizes = () =>
    live.evaluateAll((nodes) =>
      nodes.map((n) => parseFloat(getComputedStyle(n).fontSize)),
    );
  async function shot(n, top = false) {
    await p.evaluate(async (top) => {
      await document.fonts.ready;
      document.activeElement.blur();
      if (top) scrollTo(0, 0);
      else
        document.querySelector(".titleFit").scrollIntoView({ block: "start" });
    }, top);
    await p.waitForTimeout(150);
    await p.screenshot({
      path: resolve("qa/regression-output/round14", n + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      n,
    );
  }
  async function start() {
    await box.fill(sample);
    await mode.tap();
    await width.fill("320");
    await limit.selectOption("1");
    await q(".columns input[type=range]")
      .first()
      .evaluate((x) => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set.call(x, 56);
        x.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await q(".wrapLines").nth(1).waitFor();
  }
  async function measure() {
    await find.tap();
    await cards.first().waitFor();
  }
  async function reference(shared = true, check = false) {
    const accepted = [];
    for (let i = 0; i < (await live.count()); i++) {
      await q(".columns section")
        .nth(i)
        .locator("button")
        .filter({ hasText: "CSS" })
        .click();
      const css = await p.evaluate(() => navigator.clipboard.readText());
      const data = await live.nth(i).evaluate(
        async (el, { css, max }) => {
          const frame = document.createElement("iframe");
          frame.style.cssText =
            "position:fixed;left:0;top:0;visibility:hidden;width:1px;height:1px;border:none";
          document.body.append(frame);
          try {
            const doc = frame.contentDocument,
              style = doc.createElement("style");
            style.textContent = css;
            doc.head.append(style);
            const x = doc.createElement("div");
            x.className = "sample";
            x.textContent = el.textContent;
            x.style.width = el.style.width;
            doc.body.append(x);
            x.getBoundingClientRect();
            await doc.fonts.ready;
            const read = (n) => {
              const c = n.ownerDocument.defaultView.getComputedStyle(n);
              return [
                c.fontFamily,
                c.fontWeight,
                c.fontSize,
                c.direction,
                n.offsetWidth,
                n.getBoundingClientRect().height,
                Math.round(
                  n.getBoundingClientRect().height / parseFloat(c.lineHeight),
                ),
                n.scrollWidth - n.clientWidth,
              ];
            };
            const base = read(x),
              actual = read(el),
              fits = [];
            for (let n = 16; n <= 320; n++) {
              x.style.fontSize = n + "px";
              const c = doc.defaultView.getComputedStyle(x);
              if (
                x.scrollWidth === x.clientWidth &&
                Math.round(
                  x.getBoundingClientRect().height / parseFloat(c.lineHeight),
                ) <= max
              )
                fits.push(n);
            }
            return { actual, base, fits };
          } finally {
            frame.remove();
          }
        },
        { css, max: +(await limit.inputValue()) },
      );
      assert.deepEqual(data.base, data.actual);
      if (check) {
        assert.equal(data.base[7], 0);
        assert.ok(data.base[6] <= +(await limit.inputValue()));
      }
      accepted.push(data.fits);
    }
    const best = accepted[0]
      .filter((n) => accepted.every((a) => a.includes(n)))
      .at(-1);
    return accepted.map((a) => (shared ? best : a.at(-1)) ?? null);
  }
  async function verify(shared = true) {
    const expected = await reference(shared);
    const actual = await cards.evaluateAll((c) =>
      c.map((e) => Number(e.dataset.size) || null),
    );
    assert.deepEqual(actual, expected);
    console.log("independent", await box.inputValue(), actual);
  }
  await p.goto(root);
  await p.getByRole("button", { name: "قارن الخطوط" }).tap();
  await start();
  await measure();
  console.log(await cards.allInnerTexts());
  await shot(phase === "edge" ? "edge-fixed" : "edge-retest");
  assert.deepEqual(await sizes(), [56, 56]);
  await verify();
  assert.deepEqual(
    await cards.evaluateAll((c) => c.map((x) => x.dataset.limit)),
    ["false", "true"],
  );
  await q(".fitExtra").tap();
  assert.ok(await apply.isDisabled());
  await q(".fitExtra").tap();
  await q(".lang").tap();
  await cards.first().waitFor();
  assert.equal(
    await q(".fitText")
      .first()
      .evaluate((x) => getComputedStyle(x).direction),
    "rtl",
  );
  await apply.tap();
  await undo.waitFor();
  console.log("applied", await sizes());
  assert.deepEqual(await sizes(), await reference(true, true));
  await q(".toast").waitFor({ state: "hidden" });
  await shot("after");
  await undo.tap();
  assert.deepEqual(await sizes(), [56, 56]);
  await measure();
  await width.fill("321");
  assert.equal(await apply.count(), 0);
  await width.fill("320");
  await measure();
  await box.fill(" \n ");
  assert.ok(await find.isDisabled());
  await box.fill("أ\nب");
  await find.tap();
  await q(".fitImpossible").waitFor();
  await cancel.tap();
  await box.fill(sample);
  await sync.tap();
  await measure();
  await verify(false);
  await q(".fitName input").first().tap();
  await apply.tap();
  await undo.waitFor();
  assert.equal((await sizes())[0], 56);
  await undo.tap();
  await p.goBack();
  await p.goForward();
  await p.reload();
  await mode.waitFor();
  assert.equal(await apply.count(), 0);
  await start();
  await box.fill("مَدًى ".repeat(48));
  await find.press("Enter");
  await box.fill(sample);
  await find.waitFor();
  await p.waitForTimeout(300);
  assert.equal(await cards.count(), 0);
  assert.equal(await apply.count(), 0);
  await measure();
  await q(".columns .controls .slider").nth(1).locator("input").press("End");
  assert.equal(await apply.count(), 0);
  await measure();
  await limit.selectOption("2");
  assert.equal(await apply.count(), 0);
  await measure();
  await q(".columns section .spread select").nth(1).selectOption({ index: 2 });
  assert.equal(await apply.count(), 0);
  await q(".columns section .spread select").nth(1).selectOption({ index: 1 });
  for (const [title, w, l] of [
    ["مَدًى 2026 / Font", 375, 2],
    ["https://khatt.test/" + "a".repeat(65), 380, 3],
    ["عَيْن\nمَدًى", 310, 2],
    ["م", 1920, 1],
  ]) {
    await width.fill(String(w));
    await limit.selectOption(String(l));
    await box.fill(title);
    await measure();
    await verify();
    await cancel.tap();
  }
  await box.fill("WWWWWWWW");
  await limit.selectOption("1");
  const narrow = await live.evaluateAll((nodes) =>
    Math.max(
      ...nodes.map((n) => {
        const t = n.cloneNode(true);
        t.style.fontSize = "16px";
        t.style.width = "max-content";
        t.style.position = "fixed";
        document.body.append(t);
        const w = t.offsetWidth;
        t.remove();
        return w;
      }),
    ),
  );
  await width.fill(String(narrow + 1));
  await measure();
  await verify();
  assert.equal(await cards.first().getAttribute("data-size"), "16");
  await cancel.tap();
  await width.fill("320");
  await box.fill(sample);
  await q(".compareTools button").last().tap();
  await q(".compareTools button").last().tap();
  await find.press("Enter");
  await cards.nth(3).waitFor();
  await verify();
  await p.setViewportSize({ width: 1440, height: 960 });
  await q(".toast").waitFor({ state: "hidden" });
  await shot("four");
  await cancel.click();
  await q(".columns section:last-child .spread .icon").click();
  await q(".columns section:last-child .spread .icon").click();
  await p.reload();
  await start();
  await measure();
  for (const en of [false, true]) {
    if (en) await q(".lang").click();
    for (const w of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width: w,
        height: w === 1440 ? 960 : w === 768 ? 1024 : 844,
      });
      await shot(
        (en ? "" : "ar-") + (w === 1440 ? "desktop" : w === 390 ? "mobile" : w),
        w >= 768,
      );
    }
  }
  assert.deepEqual(errors, []);
  await p.close();
  const f = await browser.newPage();
  try {
    f.setDefaultTimeout(10000);
    await f.route("**/noto-naskh-arabic-arabic-*.woff2*", (r) => r.abort());
    await f.goto(root + "compare");
    await f.locator(".wrapToggle").click();
    await f.locator(".wrapRetry").waitFor();
    await f.locator(".findSize").click();
    await f.locator(".titleFit [role=alert]").waitFor();
    assert.equal(await f.locator(".fitCard").count(), 0);
  } finally {
    await f.close();
  }
  console.log(
    "PASS independent size sweep + applied CSS, limits, stale, missing, bilingual",
  );
}
