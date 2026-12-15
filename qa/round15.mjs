import assert from "node:assert/strict";
import { resolve } from "node:path";
export async function round15(browser, root, phase = "final") {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(9000);
  const q = (s) => p.locator(s),
    errors = [],
    box = q(".textBox textarea"),
    mode = q(".wrapToggle"),
    width = q(".wrapSettings input[type=number]"),
    toggle = q(".balanceToggle"),
    labels = q(".balanceOptions button"),
    sample = q(".balanceText"),
    metrics = q(".balanceMetrics"),
    copy = q(".balanceCopy"),
    font = q(".balanceTools select");
  p.on("pageerror", (e) => errors.push(e.message));
  const title = "فِي مَدِينَةِ الحُرُوفِ نَكْتُبُ غَدًا";
  async function shot(n, top = false) {
    await q(".toast").waitFor({ state: "hidden" });
    await p.evaluate(async (top) => {
      await document.fonts.ready;
      document.activeElement.blur();
      if (top) scrollTo(0, 0);
      else
        document
          .querySelector(".balanceLab")
          .scrollIntoView({ block: "start" });
    }, top);
    await p.waitForTimeout(150);
    await p.screenshot({ path: resolve("qa/round15", n + ".png") });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      n,
    );
  }
  const ready = () => q(".balanceCopy:enabled").waitFor();
  async function setup() {
    await box.fill(title);
    await mode.tap();
    await width.fill("460");
    await q(".columns input[type=range]")
      .first()
      .evaluate((x) => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set.call(x, 48);
        x.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await toggle.tap();
    await ready();
  }
  await p.goto(root);
  await p.getByRole("button", { name: "قارن الخطوط" }).tap();
  await setup();
  console.log(
    await metrics.allTextContents(),
    await q(".balanceFoot").innerText(),
  );
  await shot(phase === "edge" ? "edge-fixed" : "edge-retest");
  assert.equal(await q(".balanceText:visible").count(), 1);
  assert.equal(
    await q(".balanceCard[data-active=false] .balancePan").isVisible(),
    false,
  );
  assert.match(await metrics.first().innerText(), /61 px/);
  await q(".balanceNav button").first().tap();
  await p.waitForFunction(() => {
    const [a, b] = document.querySelectorAll(".balancePan");
    return a.scrollLeft < 0 && a.scrollLeft === b.scrollLeft;
  });
  await labels.last().tap();
  assert.equal(await sample.first().isVisible(), false);
  assert.ok(await sample.last().isVisible());
  assert.ok(
    await q(".balancePan")
      .last()
      .evaluate((el) => el.scrollLeft < 0),
  );
  await q(".lang").tap();
  assert.equal(
    await sample.last().evaluate((el) => getComputedStyle(el).direction),
    "rtl",
  );
  await box.fill("مَدَى");
  await ready();
  assert.match(await q(".balanceFoot").innerText(), /No difference/);
  await box.fill(" ");
  assert.ok(await copy.isDisabled());
  await box.fill("حُرُوفٌ 2026 / Font\n\nمَدَى");
  await ready();
  await font.selectOption("1");
  await width.fill("280");
  await ready();
  console.log(await metrics.allTextContents());
  await p.goBack();
  await p.goForward();
  await toggle.waitFor();
  await p.reload();
  await mode.waitFor();
  await setup();
  async function checkCSS(j) {
    await labels.nth(j).press("Enter");
    await copy.click();
    const css = await p.evaluate(() => navigator.clipboard.readText());
    assert.ok(css.includes("text-wrap: " + (j ? "balance" : "wrap") + ";"));
    const data = await sample.nth(j).evaluate(async (el, css) => {
      const f = document.createElement("iframe");
      f.style.cssText =
        "visibility:hidden;position:fixed;left:0;top:0;width:1px;height:1px";
      document.body.append(f);
      try {
        const doc = f.contentDocument,
          style = doc.createElement("style");
        style.textContent = css;
        doc.head.append(style);
        const node = doc.createElement("div");
        node.className = "sample";
        node.style.width = el.style.width;
        node.textContent = el.textContent;
        doc.body.append(node);
        node.getBoundingClientRect();
        await doc.fonts.ready;
        const read = (x) => {
          const cs = x.ownerDocument.defaultView.getComputedStyle(x);
          const r = x.ownerDocument.createRange();
          r.selectNodeContents(x);
          const bounds = x.getBoundingClientRect();
          return [
            cs.fontFamily,
            cs.fontSize,
            cs.fontWeight,
            cs.direction,
            cs.whiteSpaceCollapse,
            cs.textWrapStyle,
            x.scrollWidth,
            bounds.height,
            Array.from(r.getClientRects(), (rect) => [
              rect.left - bounds.left,
              rect.top - bounds.top,
              rect.width,
              rect.height,
            ]),
          ];
        };
        return [read(el), read(node)];
      } finally {
        f.remove();
      }
    }, css);
    assert.deepEqual(data[0], data[1]);
    assert.equal(data[1][4], "preserve");
    assert.equal(data[1][5], j ? "balance" : "auto");
  }
  for (const value of [
    title,
    "مَدَى",
    "فِي   مَدِينَةِ الحُرُوفِ 2026 / Font ١٢٣",
    "أَلِفٌ\n\nبَاءٌ",
    "https://khatt.test/" + "a".repeat(88),
  ]) {
    await box.fill(value);
    await ready();
    assert.deepEqual(await sample.allTextContents(), [value, value]);
    if (value.includes("\n"))
      assert.equal(await metrics.first().locator("b").textContent(), "3");
    for (const j of [0, 1]) await checkCSS(j);
  }
  await box.fill(title);
  await width.fill("288");
  await ready();
  await font.selectOption("1");
  await ready();
  await checkCSS(1);
  await font.selectOption("0");
  await width.fill("460");
  await ready();
  await shot("after");
  await width.fill("284");
  await q(".columns input[type=range]")
    .first()
    .evaluate((x) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(x, 30);
      x.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await ready();
  console.log("compact", await metrics.allTextContents());
  await checkCSS(1);
  for (const en of [false, true]) {
    if (en) await q(".lang").tap();
    for (const w of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width: w,
        height: w === 1440 ? 1080 : w === 768 ? 1024 : 844,
      });
      if (w >= 768) {
        await width.fill(w === 1440 ? "460" : "284");
        await q(".columns input[type=range]")
          .first()
          .evaluate(
            (x, n) => {
              Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value",
              ).set.call(x, n);
              x.dispatchEvent(new Event("input", { bubbles: true }));
            },
            w === 1440 ? 48 : 30,
          );
        await ready();
      }
      await shot(
        (en ? "" : "ar-") + (w === 1440 ? "desktop" : w === 390 ? "mobile" : w),
        w >= 768,
      );
      assert.equal(await q(".balanceText:visible").count(), w >= 768 ? 2 : 1);
    }
  }
  await toggle.tap();
  await q(".findSize").tap();
  await q(".fitCard").first().waitFor();
  assert.deepEqual(errors, []);
  await p.close();
  for (const unsupported of [true, false]) {
    const f = await browser.newPage();
    f.setDefaultTimeout(8000);
    try {
      if (unsupported)
        await f.addInitScript(() => {
          const old = CSS.supports.bind(CSS);
          CSS.supports = (...args) =>
            args.join(" ").includes("balance") ? false : old(...args);
        });
      else
        await f.route("**/noto-kufi-arabic-arabic-*.woff2*", (r) => r.abort());
      await f.goto(root + "compare");
      await f.locator(".wrapToggle").click();
      await f.locator(".balanceToggle").click();
      await f.locator(".balanceCopy:enabled").waitFor();
      if (unsupported) {
        assert.equal(await f.locator(".balanceText").count(), 1);
        assert.ok(
          await f.locator(".balanceOptions button").last().isDisabled(),
        );
        assert.match(await f.locator(".balanceFoot").innerText(), /لا يدعم/);
      } else {
        await f.locator(".balanceTools select").selectOption("1");
        await f.locator(".balanceFoot").getByText(/تعذّر/).waitFor();
        assert.ok(await f.locator(".balanceCopy").isDisabled());
        assert.equal(await f.locator(".balanceMetrics").count(), 0);
        await f.unrouteAll();
        await f.locator(".wrapRetry").click();
        await f.locator(".balanceCopy:enabled").waitFor();
      }
    } finally {
      await f.close();
    }
  }
  console.log(
    "PASS normal + balanced independent frames, selection, scrolling, unsupported, retry, both languages",
  );
}
