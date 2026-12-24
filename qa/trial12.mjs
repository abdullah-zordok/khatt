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
    await q(".textBox textarea").fill("مَدَى");
    await q(".quickOut button").first().click();
    for (const title of ["مَدَى", "نُور"]) {
      await q(".posterEdit textarea").first().fill(title);
      await q(".getPoster:enabled").waitFor();
      await q(".packTrigger").click();
      await q(".packDownload:enabled").waitFor();
      if (title === "نُور")
        await p.screenshot({ path: resolve("qa/round12/before.png") });
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        q(".packDownload").click(),
      ]);
      console.log(title, dl.suggestedFilename(), await dl.failure());
      await p.keyboard.press("Escape");
    }
    assert.equal(await q(".posterEdit textarea").first().inputValue(), "نُور");
  } else {
    const { round12 } = await import("./round12.mjs");
    await round12(browser, root, process.argv[2]);
  }
} finally {
  await browser?.close();
  await server.close();
}
