import { startInArabic } from "./language.mjs";
import { preview } from "vite";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 14712, strictPort: false },
});
let browser;
try {
  const local = resolve(
    process.env.LOCALAPPDATA || ".",
    "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
  );
  browser = await chromium.launch({
    executablePath: existsSync(chromium.executablePath()) ? undefined : local,
  });
  startInArabic(browser);
  const root = server.resolvedUrls.local[0];
  if (process.argv[2] === "before") {
    const p = await browser.newPage({
        viewport: { width: 1440, height: 960 },
        reducedMotion: "reduce",
      }),
      q = (s) => p.locator(s);
    p.setDefaultTimeout(12000);
    await p.goto(root);
    assert.equal(await p.evaluate(() => localStorage.length), 0);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await q(".textBox textarea").fill("فِي مَدِينَةِ الحُرُوفِ نَكْتُبُ غَدًا");
    await p.getByRole("button", { name: "قارن الخطوط" }).click();
    await q(".wrapToggle").click();
    await q(".wrapSettings input[type=number]").fill("460");
    await q(".wrapSettings select").selectOption("2");
    for (const n of [48]) {
      await q(".columns input[type=range]")
        .first()
        .evaluate((x, n) => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(x, n);
          x.dispatchEvent(new Event("input", { bubbles: true }));
        }, n);
      await q(".wrapLines").nth(1).waitFor();
      console.log(n, await q(".wrapSummary").allInnerTexts());
      console.log(
        await q(".wrapText").evaluateAll((nodes) =>
          nodes.map((el) => {
            const r = new Range();
            r.selectNodeContents(el);
            return Array.from(r.getClientRects(), (x) => x.width);
          }),
        ),
      );
      await p.screenshot({ path: resolve("qa/round15/before.png") });
      await q(".columns button").filter({ hasText: "CSS" }).first().click();
      console.log(
        (await p.evaluate(() => navigator.clipboard.readText())).slice(-155),
      );
    }
  } else {
    const { round15 } = await import("./round15.mjs");
    await round15(browser, root, process.argv[2]);
  }
} finally {
  await browser?.close();
  await server.close();
}
