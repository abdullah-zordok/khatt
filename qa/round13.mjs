import assert from "node:assert/strict";
import { resolve } from "node:path";
export async function round13(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(7500);
  const q = (s) => p.locator(s),
    errors = [],
    box = q(".textBox textarea"),
    mode = q(".wrapToggle"),
    width = q(".wrapSettings input[type=number]"),
    lines = q(".wrapLines"),
    pan = q(".wrapPan"),
    live = q(".wrapText"),
    summary = q(".wrapSummary");
  p.on("pageerror", (e) => errors.push(e.message));
  const sample = "مَدِينَةُ الحُرُوفِ 2026 / Font";
  async function shot(n) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      scrollTo(0, 0);
    });
    await q(".toast").waitFor({ state: "hidden" });
    await p.waitForTimeout(180);
    await p.screenshot({
      path: resolve("qa/regression-output/round13", n + ".png"),
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      n,
    );
  }
  const ready = async () => {
    await lines.last().waitFor();
    await p.waitForFunction(
      () =>
        document.querySelectorAll(".wrapLines").length ===
        document.querySelectorAll(".columns section").length,
    );
  };
  await p.goto(root);
  await box.fill(sample);
  await p.getByRole("button", { name: "قارن الخطوط" }).tap();
  await mode.tap();
  await ready();
  await width.fill("1200");
  await ready();
  await shot(phase === "edge" ? "probe" : "edge-retest");
  console.log(
    await summary.allInnerTexts(),
    await live.first().evaluate((x) => {
      const range = new Range();
      range.selectNodeContents(x);
      return [
        x.scrollWidth,
        x.offsetWidth,
        Array.from(range.getClientRects(), (r) => [
          r.x - x.getBoundingClientRect().x,
          r.width,
        ]),
      ];
    }),
  );
  assert.equal(await summary.first().getAttribute("data-state"), "fit");
  await q(".wrapIndex button").nth(1).tap();
  assert.ok(await pan.nth(1).evaluate((el) => el === document.activeElement));
  await q(".wrapCaption button").first().tap();
  assert.ok(await pan.first().evaluate((x) => Math.abs(x.scrollLeft) > 0));
  await q(".lang").tap();
  await ready();
  assert.equal(
    await live.first().evaluate((x) => getComputedStyle(x).direction),
    "rtl",
  );
  await width.fill("63");
  assert.equal(await live.count(), 0);
  await width.fill("64");
  await box.fill("W");
  await ready();
  console.log(
    "wide glyph",
    await summary.allInnerTexts(),
    await live.first().evaluate((x) => [x.clientWidth, x.scrollWidth]),
  );
  assert.equal(await summary.first().getAttribute("data-state"), "over");
  await box.fill("   ");
  await q(".wrapSummary[data-state=empty]").first().waitFor();
  await width.fill("340");
  await box.fill("فَنّ\n\n2026 / Type");
  await ready();
  await p.goBack();
  await p.goForward();
  await ready();
  assert.equal(await box.inputValue(), "فَنّ\n\n2026 / Type");
  await p.reload();
  await q(".columns .actual").first().waitFor();
  assert.equal(await live.count(), 0);
  await mode.press("Enter");
  await ready();
  async function reference(i) {
    const column = q(".columns section").nth(i);
    await column.locator("button").filter({ hasText: "CSS" }).click();
    const css = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(css, /\.sample/);
    const match = await live.nth(i).evaluate(async (el, css) => {
      const frame = document.createElement("iframe");
      frame.style.cssText =
        "position:fixed;left:0;top:0;visibility:hidden;width:1px;height:1px;border:none";
      document.body.append(frame);
      try {
        const doc = frame.contentDocument;
        const style = doc.createElement("style");
        style.textContent = css;
        doc.head.append(style);
        const test = doc.createElement("div");
        test.className = "sample";
        test.textContent = el.textContent;
        test.style.width = el.style.width;
        doc.body.append(test);
        test.getBoundingClientRect();
        await doc.fonts.ready;
        const read = (node) => {
          const c = node.ownerDocument.defaultView.getComputedStyle(node);
          return [
            c.fontFamily,
            c.fontSize,
            c.fontWeight,
            c.lineHeight,
            c.direction,
            c.textAlign,
            c.whiteSpace,
            c.overflowWrap,
            node.getBoundingClientRect().height,
            node.scrollWidth - node.clientWidth,
          ];
        };
        const a = read(el),
          b = read(test);
        const region = el.closest(".wrapProof");
        return [
          a,
          b,
          parseInt(region.querySelector(".wrapLines").textContent),
          +region.querySelector(".wrapOverflow").dataset.px,
        ];
      } finally {
        frame.remove();
      }
    }, css);
    assert.deepEqual(match[0], match[1]);
    assert.equal(match[2], Math.round(match[1][8] / parseFloat(match[1][3])));
    assert.equal(match[3], match[1][9]);
  }
  const size = q(".columns .controls input[type=range]").first();
  await q(".columns .mobile button").first().tap();
  async function value(el, n) {
    await el.evaluate((x, n) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(x, n);
      x.dispatchEvent(new Event("input", { bubbles: true }));
    }, String(n));
    await ready();
  }
  await value(size, 56);
  await width.fill("400");
  await ready();
  for (const title of [
    sample,
    "فَنّ\n\n2026 / Type",
    "١٢٣ / 456",
    "https://khatt.test/" + "a".repeat(95),
    "مَدَى",
  ]) {
    await box.fill(title);
    await ready();
    for (const i of [0, 1]) await reference(i);
  }
  await q(".wrapSettings select").selectOption("1");
  assert.match(await lines.first().innerText(), /1 \/ 1/);
  await q(".compareTools button").nth(1).tap();
  await value(size, 64);
  assert.deepEqual(
    await live.evaluateAll((nodes) =>
      nodes.map((x) => getComputedStyle(x).fontSize),
    ),
    ["64px", "56px"],
  );
  await q(".compareTools button").nth(1).tap();
  await ready();
  assert.deepEqual(
    await live.evaluateAll((nodes) =>
      nodes.map((x) => getComputedStyle(x).fontSize),
    ),
    ["64px", "64px"],
  );
  await q(".columns .controls .slider").nth(1).locator("input").press("End");
  await ready();
  await reference(0);
  await q(".compareTools button").last().tap();
  await ready();
  await q(".compareTools button").last().tap();
  await ready();
  assert.equal(await lines.count(), 4);
  await reference(2);
  await reference(3);
  await p.setViewportSize({ width: 1440, height: 960 });
  await shot("four");
  await q(".columns section:last-child .spread .icon").click();
  await q(".columns section:last-child .spread .icon").click();
  await q(".wrapSettings select").selectOption("2");
  await value(size, 56);
  await width.fill("320");
  await box.fill("مَدِينَةُ الحُرُوفِ");
  await ready();
  await q(".wrapSettings select").selectOption("1");
  await q(".wrapSettings select").blur();
  assert.deepEqual(
    await summary.evaluateAll((nodes) => nodes.map((n) => n.dataset.state)),
    ["fit", "over"],
  );
  assert.equal(
    await q(".columns .controls").evaluateAll(
      (nodes) => new Set(nodes.map((n) => n.offsetTop)).size,
    ),
    1,
  );
  console.log("final cases", await summary.allInnerTexts());
  for (const en of [false, true]) {
    if (en) await q(".lang").tap();
    for (const w of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width: w,
        height: w === 1440 ? 960 : w === 768 ? 1024 : 844,
      });
      if (w === 768)
        assert.equal(
          await q(".compareTools button").evaluateAll(
            (nodes) => new Set(nodes.map((n) => n.offsetTop)).size,
          ),
          1,
        );
      await p.evaluate(() => document.activeElement?.blur());
      await shot(
        (en ? "" : "ar-") + (w === 1440 ? "desktop" : w === 390 ? "mobile" : w),
      );
    }
    await reference(0);
  }
  await mode.tap();
  await q(".columns .actual").first().waitFor();
  await p.close();
  const failed = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  failed.setDefaultTimeout(8000);
  try {
    await failed.route("**/noto-naskh-arabic-arabic-*.woff2*", (r) =>
      r.abort(),
    );
    await failed.goto(root + "compare");
    await failed.locator(".wrapToggle").click();
    await failed.locator(".wrapRetry").waitFor();
    await failed.locator(".wrapLines").first().waitFor();
    assert.equal(await failed.locator(".wrapLines").count(), 1);
    await failed.unrouteAll();
    await failed.locator(".wrapRetry").click();
    await failed.locator(".wrapLines").nth(1).waitFor();
    await failed.screenshot({
      path: resolve("qa/regression-output/round13/after.png"),
    });
  } finally {
    await failed.close();
  }
  console.log(
    "PASS proof actual CSS, overflow, whitespace, navigation, sync, font retry",
  );
  assert.deepEqual(errors, []);
}
