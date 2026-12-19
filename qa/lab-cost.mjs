import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

export async function measureDraft(page, root, evidence) {
  const p = await page(360);
  await p.goto(root + "/subtitles");
  await p.locator(".playCues:enabled").waitFor({ state: "attached" });
  const stamp = (seconds) =>
    new Date(seconds * 1000).toISOString().slice(11, 23).replace(".", ",");
  const file = Array.from({ length: 150 }, (_, i) =>
    [i + 1, stamp(i) + " --> " + stamp(i + 1), "لُغَةٌ عَرَبِيَّةٌ 24h / ١٢٣ ".repeat(14)].join("\n")
  ).join("\n\n");
  const start = performance.now();
  await p.locator(".fileCue input").setInputFiles({
    name: "test.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(file),
  });
  await p.waitForFunction(() => document.querySelectorAll(".cueList button").length === 150);
  const loadMs = Math.round(performance.now() - start);
  const editMs = await p.locator(".cueText").evaluate(async (el) => {
    const measure = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await measure();
    const start = performance.now();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, "نَصٌّ 24h");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await measure();
    return Math.round(performance.now() - start);
  });
  assert.match(await p.locator(".cueList button").first().innerText(), /24h/);
  assert.equal(await p.evaluate(() => sessionStorage.length), 0);
  await p.locator(".undoCue").tap();
  assert.ok((await p.locator(".cueText").inputValue()).length > 300);
  const result = { width: 360, cues: 150, bytes: Buffer.byteLength(file), loadMs, editMs };
  writeFileSync(resolve(evidence, "cost.json"), JSON.stringify(result));
  console.log("PASS unsaved stress draft", result);
  await p.close();
}
