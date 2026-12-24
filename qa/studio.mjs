// Editor to export fidelity, weight and language memory, guides, web package, mark inspection.
// Build first, then: node qa/studio.mjs. KHATT_SHOTS keeps screenshots in an existing folder.
import { preview } from "vite";
import { chromium } from "playwright";
import { create } from "fontkit";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const phrase = "مَدِينَةُ الحُرُوفِ";
const server = await preview({
  preview: { host: "127.0.0.1", port: 14722, strictPort: true },
});
const root = server.resolvedUrls.local[0];
const shots = process.env.KHATT_SHOTS;
const local = resolve(
  process.env.LOCALAPPDATA || ".",
  "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
);
const browser = await chromium.launch({
  executablePath: existsSync(chromium.executablePath())
    ? undefined
    : existsSync(local)
      ? local
      : undefined,
});
let kitServer;
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ])
    for (const en of [false, true]) {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: width === 390,
        reducedMotion: "reduce",
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const p = await context.newPage();
      p.setDefaultTimeout(6000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      p.on("response", (r) => r.status() >= 400 && errors.push(r.url()));
      const t = (ar, eng) => (en ? eng : ar);
      const btn = (name) => p.getByRole("button", { name, exact: true }).first();
      const drawn = async () => {
        await p.locator('.stage canvas[style*="visible"]').first().waitFor();
        await p.evaluate(() => document.fonts.ready.then(() => {}));
      };
      const shot = async (name) => {
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `${width} ${name} overflow`,
        );
        if (shots)
          await p.screenshot({
            path: `${shots}/${name}-${en ? "en" : "ar"}-${width}.png`,
          });
      };
      await p.goto(root);
      await drawn();
      if (en) {
        await btn("EN").click();
        await p.reload();
      }
      // The language survives a reload.
      assert.equal(await p.locator("html").getAttribute("lang"), t("ar", "en"));
      await p.locator(".textBox textarea").fill(phrase);
      await drawn();
      await shot("editor");
      const tools = await p
        .locator(".board .toolbar button, .board .toolbar input")
        .evaluateAll((all) =>
          all.map((e) => {
            const b = e.getBoundingClientRect();
            return Math.round(b.top + b.height / 2);
          }),
        );
      assert(Math.max(...tools) - Math.min(...tools) <= 3, "toolbar wraps");

      // Guides sit on the numbers stored in the font file and on the alef glyph.
      const face = create(
        readFileSync(
          resolve("public/fonts/noto-naskh-arabic-arabic-wght-normal.woff2"),
        ),
      );
      const size = Number(
        (await p.locator(".board .actual").innerText())
          .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
          .replace(/[^\d]/g, ""),
      );
      const tops = await p.evaluate(() =>
        [...document.querySelectorAll(".board .guide")].map((g) => [
          g.className,
          parseFloat(g.style.top),
        ]),
      );
      const base = tops.find(([c]) => c.includes("base"))[1];
      const em = face.unitsPerEm;
      const near = (a, b, what) =>
        assert(Math.abs(a - b) <= 1.5, `${what}: ${a} vs ${b}`);
      for (const [c, top] of tops) {
        if (!c.includes("limit")) continue;
        near(
          base - top,
          ((top < base ? face.ascent : face.descent) / em) * size,
          "font limit",
        );
      }
      // Several lines show one baseline each instead of a single-line grid.
      const bases = tops.filter(([c]) => c.includes("base"));
      if (bases.length === 1) {
        const alef = face.getVariation({ wght: 650 }).layout("ا").glyphs[0].bbox;
        near(
          base - tops.find(([c]) => c.includes("alef"))[1],
          (alef.maxY / em) * size,
          "alef",
        );
      } else assert.equal(tops.length, bases.length);

      // Default PNG repeats the editor pixel for pixel, every format its lines.
      const inkBox = (selector) =>
        p.locator(selector).evaluate((c) => {
          const { width, height } = c;
          const { data } = c.getContext("2d").getImageData(0, 0, width, height);
          let [l, r, u, d] = [width, 0, height, 0];
          for (let y = 0; y < height; y++)
            for (let x = 0; x < width; x++)
              if (data[(y * width + x) * 4] < 128) {
                l = Math.min(l, x);
                r = Math.max(r, x);
                u = Math.min(u, y);
                d = Math.max(d, y);
              }
          return { l: l / width, r: r / width, ratio: (r - l) / (d - u), width, height };
        });
      const editor = await inkBox(".board canvas");
      await btn(t("تصدير PNG", "Export PNG")).click();
      await drawn();
      const same = (a, b, what) => {
        for (const k of ["l", "r"])
          assert(Math.abs(a[k] - b[k]) < 0.006, `${what} ${k} ${a[k]} ${b[k]}`);
        assert(Math.abs(a.ratio / b.ratio - 1) < 0.03, `${what} ${a.ratio} ${b.ratio}`);
      };
      const output = await inkBox(".export canvas");
      same(editor, output, "as in the editor");
      assert(Math.abs(editor.width / editor.height - output.width / output.height) < 0.01);
      assert(output.width >= 1500);
      await shot("export");
      const png = async () => {
        const pending = p.waitForEvent("download");
        await btn(t("تنزيل PNG", "Download PNG")).click();
        const file = readFileSync(await (await pending).path()).toString("base64");
        assert.equal(
          await p.locator(".export canvas").evaluate((c) => c.toDataURL().split(",")[1]),
          file,
          "the preview is the file",
        );
      };
      await png();
      for (const [i, [w, h]] of [
        [1080, 1080],
        [1080, 1920],
        [1200, 630],
      ].entries()) {
        await p.locator(".exportSizes button").nth(i + 1).click();
        await drawn();
        const box = await inkBox(".export canvas");
        assert.deepEqual([box.width, box.height], [w, h]);
        // A format shallower than the editor keeps the lines in smaller letters.
        if (w / h <= editor.width / editor.height) same(editor, box, w + "x" + h);
        else assert(Math.abs(box.ratio / editor.ratio - 1) < 0.04, w + "x" + h);
      }
      await p.locator(".exportSizes button").nth(1).click();
      await drawn();
      await shot("export-square");
      await png();
      // A banner is too shallow: same lines, smaller letters.
      await p.locator(".exportSizes button").nth(3).click();
      await p.locator(".export input[type=number]").last().fill("200");
      await drawn();
      const banner = await inkBox(".export canvas");
      assert(Math.abs(banner.ratio / editor.ratio - 1) < 0.05);
      await p.locator(".exportSizes button").first().click();

      // The CSS says what it needs and the package works on another origin.
      await btn(t("نسخ CSS", "Copy CSS")).click();
      await p.locator(".kitNote").waitFor();
      await shot("copied");
      const copied = await p.evaluate(() => navigator.clipboard.readText());
      assert.match(copied, /^\/\*.*\/fonts/);
      const pending = p.waitForEvent("download");
      await p.locator(".kitNote .red").click();
      const zip = readFileSync(await (await pending).path());
      await p.locator(".kitNote").waitFor({ state: "detached" });
      const files = {};
      for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
        const bytes = zip.readUInt32LE(at + 18),
          n = zip.readUInt16LE(at + 26);
        const name = zip.toString("utf8", at + 30, at + 30 + n);
        files[name] = zip.subarray(at + 30 + n, at + 30 + n + bytes);
        at += 30 + n + bytes;
      }
      assert.deepEqual(Object.keys(files).sort(), [
        "README.txt",
        "fonts/noto-naskh-arabic-arabic-wght-normal.woff2",
        "fonts/noto-naskh-arabic-latin-wght-normal.woff2",
        "fonts/noto-naskh-arabic.txt",
        "khatt.css",
        "preview.html",
      ]);
      assert.match(files["fonts/noto-naskh-arabic.txt"].toString(), /SIL OPEN FONT LICENSE/i);
      kitServer = createServer((req, res) => {
        const body = files[req.url.replace("/shop/", "")];
        res.writeHead(body ? 200 : 404, {
          "content-type": req.url.endsWith("html")
            ? "text/html"
            : req.url.endsWith("css")
              ? "text/css"
              : "font/woff2",
        });
        res.end(body);
      });
      await new Promise((r) => kitServer.listen(0, "127.0.0.1", r));
      const other = await context.newPage();
      await other.goto(`http://127.0.0.1:${kitServer.address().port}/shop/preview.html`);
      await other.waitForFunction(() =>
        [...document.fonts].some((f) => f.status === "loaded"),
      );
      assert.equal(await other.locator(".sample").innerText(), phrase);
      assert(!(await other.evaluate(() => [...document.fonts].some((f) => f.status === "error"))));
      await other.close();
      await new Promise((r) => kitServer.close(r));
      kitServer = undefined;

      // The weight returns after a font that has a single one.
      await btn(t("العودة للمحرّر", "Back to editor")).click();
      const pick = async (i) => {
        if (width === 390) await p.locator(".mobile select").selectOption(String(i));
        else await p.locator(".workspace aside .entry button[aria-current],.workspace aside .entry > button:first-child").nth(i).click();
        await drawn();
      };
      if (width === 390) await btn(t("ضبط الخط", "Adjust font")).click();
      const weight = () => p.locator(".drawer .controls label").nth(1).locator("input,select").inputValue();
      assert.equal(await weight(), "650");
      await pick(4);
      assert.equal(await weight(), "400");
      await pick(5);
      await pick(1);
      assert.equal(await weight(), "650");
      await pick(0);
      assert.equal(await weight(), "650");

      // Colouring the marks never changes which pixels carry ink.
      const pixels = () =>
        p.locator(".board canvas").evaluate((c) => {
          const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          const ink = [];
          let tinted = 0;
          for (let i = 0; i < d.length; i += 4) {
            // White paper, black ink: green stays closest to the drawn opacity.
            ink.push(255 - d[i + 1]);
            if (d[i] > d[i + 1] + 60) tinted++;
          }
          return { ink, tinted };
        });
      const verdicts = [];
      for (let i = 0; i < 10; i++) {
        await pick(i);
        const before = await pixels();
        assert.equal(before.tinted, 0);
        await btn(t("فحص التشكيل", "Inspect marks")).click();
        await drawn();
        const after = await pixels();
        const note = await p.locator(".markNote").innerText();
        // Tinted pixels lose at most the tint's own green share of their ink.
        let moved = 0;
        before.ink.forEach((v, j) => {
          const d = v - after.ink[j];
          if (d < -2 || d > v * 0.14 + 2) moved++;
        });
        assert.equal(moved, 0, `font ${i} moved ${moved}`);
        verdicts.push(i + ":" + (after.tinted ? "split" : note.slice(0, 12)) + ":" + moved);
        if (i < 2 || i === 4) await shot("marks-" + i);
        if (i === 0) {
          await p.locator(".inspectBar input").focus();
          for (let step = 0; step < 2; step++) await p.keyboard.press("ArrowUp");
          await drawn();
          await shot("zoom2");
          await p.keyboard.press("End");
          await drawn();
          const view = p.locator(".board .lens");
          assert((await view.evaluate((l) => l.scrollLeft)) > 0);
          await shot("zoom");
          await view.focus();
          const left = await view.evaluate((l) => l.scrollLeft);
          await p.keyboard.press("ArrowRight");
          await p.waitForFunction(
            (v) => document.querySelector(".board .lens").scrollLeft > v,
            left,
          );
          if (width === 1440) {
            // The arrow key scrolls smoothly. Start once it has settled.
            const at = await view.evaluate(async (l) => {
              for (let last = -1, still = 0; still < 10; ) {
                await new Promise(requestAnimationFrame);
                still = l.scrollLeft === last ? still + 1 : 0;
                last = l.scrollLeft;
              }
              return l.scrollLeft;
            });
            const area = await view.boundingBox();
            await p.mouse.move(area.x + 400, area.y + 100);
            await p.mouse.down();
            await p.mouse.move(area.x + 300, area.y + 100, { steps: 4 });
            await p.mouse.up();
            assert.equal(await view.evaluate((l) => l.scrollLeft), at + 100);
          }
        }
        await btn(t("فحص التشكيل", "Inspect marks")).click();
        await drawn();
      }
      if (width === 1440 && !en) console.log(verdicts.join("  "));

      // Compare: every column inspects at once and exports what it showed.
      await pick(0);
      await btn(t("قارن الخطوط", "Compare fonts")).click();
      await drawn();
      await btn(t("فحص التشكيل", "Inspect marks")).click();
      await drawn();
      assert.equal(await p.locator(".columns .markNote").count(), 2);
      await shot("compare");
      await btn(t("فحص التشكيل", "Inspect marks")).click();
      await drawn();
      const column = await inkBox(".columns section:nth-child(2) canvas");
      if (width === 390)
        await p.locator(".columns section:nth-child(2) .mobile button").click();
      await p.locator(".columns section:nth-child(2) .dark").click();
      await drawn();
      same(column, await inkBox(".export canvas"), "as in Compare");
      assert.deepEqual(errors, []);
      await context.close();
      console.log(width, en ? "EN" : "AR", "PASS studio");
    }
} finally {
  kitServer?.close();
  await browser.close();
  await server.close();
}
