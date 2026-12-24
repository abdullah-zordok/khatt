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
    await q(".textBox textarea").fill("سَطْر");
    await q(".quickOut button").first().click();
    await q(".posterEdit textarea").last().fill("2026 / 05");
    for (const [i, key] of ["PageDown", "PageUp", "PageDown"].entries()) {
      await q(".previewSizes button").nth(i).click();
      await q(".postScale input").press(key);
    }
    await q(".getPoster:enabled").waitFor();
    await q(".projectTrigger").click();
    await q(".projectsDialog input").fill("مجلّة");
    await q(".projectsDialog input").press("Enter");
    await q(".openProject").waitFor();
    const [fc] = await Promise.all([
      p.waitForEvent("filechooser"),
      q(".importProject").click(),
    ]);
    await fc.setFiles(resolve("qa/round9/poster.json"));
    await q(".launchCompare:enabled").click();
    await q(".pcDrag").waitFor();
    await q(".pcBack").click();
    await q(".launchCompare").waitFor();
    console.log(await q(".projectReview").innerText());
    await p.screenshot({ path: resolve("qa/round10/before.png") });
    await q(".cancelTransfer").click();
    await p.keyboard.press("Escape");
    console.log(
      "draft",
      await q(".posterEdit textarea").first().inputValue(),
      await q(".previewSizes").innerText(),
    );
  } else {
    const { round10 } = await import("./round10.mjs");
    await round10(browser, root, process.argv[2]);
  }
} finally {
  await browser?.close();
  await server.close();
}
