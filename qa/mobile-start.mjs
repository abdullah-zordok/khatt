// Run with pairs of production directories and JSON output paths. Alternate cold sessions on loopback.
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const builds = [];
for (let i = 2; i < process.argv.length; i += 2)
  builds.push({
    root: resolve(process.argv[i]),
    output: process.argv[i + 1],
    runs: [],
  });
let root;
const cache = new Map();
const types = {
  ".html": "text/html; charset=utf-8",
  ".woff2": "font/woff2",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
};
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const file = resolve(
    root,
    url.pathname === "/" ? "index.html" : "." + url.pathname,
  );
  const ext = extname(file);
  if (!file.startsWith(root + sep) || !types[ext])
    return res.writeHead(404).end();
  const compress = ext !== ".woff2";
  if (!cache.has(file)) {
    const bytes = readFileSync(file);
    cache.set(file, compress ? gzipSync(bytes) : bytes);
  }
  res.writeHead(200, {
    "Content-Type": types[ext],
    "Cache-Control": "no-store",
    ...(compress ? { "Content-Encoding": "gzip" } : {}),
  });
  res.end(cache.get(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let i = 0; i < 5; i++)
    for (const build of i % 2 ? [...builds].reverse() : builds) {
      root = build.root;
      const runs = build.runs;
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        serviceWorkers: "block",
      });
      const p = await context.newPage();
      const cdp = await context.newCDPSession(p);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 100,
        downloadThroughput: 500000,
        uploadThroughput: 500000,
        connectionType: "cellular4g",
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.addInitScript(() => {
        window.timing = { cls: 0 };
        for (const type of [
          "layout-shift",
          "largest-contentful-paint",
          "paint",
        ]) {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (type === "layout-shift" && !e.hadRecentInput)
                timing.cls += e.value;
              if (type === "largest-contentful-paint") {
                timing.lcp = Math.round(e.startTime);
                timing.element = e.element?.className;
              }
              if (e.name === "first-contentful-paint")
                timing.fcp = Math.round(e.startTime);
            }
          }).observe({ type, buffered: true });
        }
        const observer = new MutationObserver(() => {
          const canvas = document.querySelector(
            '.board canvas[style*="visible"]',
          );
          if (
            !canvas ||
            !canvas.width ||
            !document.querySelector("#sampleInput")
          )
            return;
          observer.disconnect();
          requestAnimationFrame(() =>
            requestAnimationFrame(
              () => (timing.sample = Math.round(performance.now())),
            ),
          );
        });
        observer.observe(document, {
          attributes: true,
          childList: true,
          subtree: true,
        });
      });
      await p.goto("http://127.0.0.1:" + server.address().port);
      await p.waitForFunction(() => timing.sample && timing.lcp);
      await p.evaluate(() => document.fonts.ready.then(() => true));
      await p.waitForTimeout(650);
      const row = await p.evaluate(() => ({
        ...timing,
        resources: performance
          .getEntriesByType("resource")
          .map((e) => [
            new URL(e.name).pathname,
            Math.round(e.startTime),
            Math.round(e.responseEnd),
            e.encodedBodySize,
          ]),
      }));
      row.js = row.resources
        .filter(([f]) => f.endsWith(".js"))
        .reduce((a, r) => a + r[3], 0);
      assert.ok(row.js && row.fcp && row.sample);
      runs.push(row);
      console.log(
        build.output,
        i + 1,
        row.fcp,
        row.lcp,
        row.sample,
        row.cls,
        row.js,
      );
      await context.close();
    }
  for (const { runs, output } of builds) {
    const median = Object.fromEntries(
      ["fcp", "lcp", "sample", "cls", "js"].map((k) => [
        k,
        runs.map((r) => r[k]).sort((a, b) => a - b)[2],
      ]),
    );
    console.log(median);
    writeFileSync(
      output,
      JSON.stringify({ browser: browser.version(), median, runs }, null, 2),
    );
  }
} finally {
  await browser.close();
  server.close();
}
