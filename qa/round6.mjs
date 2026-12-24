import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
export async function round6(browser, root) {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const q = (s) => p.locator(s),
    file = (name) => resolve("qa/regression-output/round6/" + name + ".png");
  async function shot(name) {
    await p.evaluate(async () => {
      scrollTo(0, 0);
      await document.fonts.ready;
    });
    await p.waitForTimeout(140);
    await p.screenshot({ path: file(name) });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflow",
    );
  }
  const ready = () => q(".getPoster:enabled").waitFor();
  async function checkClipping() {
    await q("#pngStatus").filter({ hasText: /النص مقصوص|Clipped/ }).waitFor();
    assert.ok(await q(".getPoster").isDisabled());
    await q(".fitHere:enabled").waitFor();
  }
  async function download(name, w, h) {
    await ready();
    const [item] = await Promise.all([
      p.waitForEvent("download"),
      q(".getPoster").click(),
    ]);
    const bytes = readFileSync(await item.path()),
      png = PNG.sync.read(bytes);
    assert.deepEqual([png.width, png.height], [w, h]);
    assert.equal(
      (await q(".posterSheet canvas").evaluate(
        (c) => c.toDataURL().split(",")[1],
      )) === bytes.toString("base64"),
      true,
    );
    writeFileSync(file(name), bytes);
  }
  await p.goto(root);
  await p.evaluate(() => {
    const recipe = {
      v: 1,
      title: "سطر",
      layout: 0,
      dir: "rtl",
      ink: "#111111",
      paper: "#ffffff",
      parts: [
        { id: "noto-kufi-arabic", w: 650, size: 42, line: 1.6 },
        { id: "noto-naskh-arabic", w: 400, size: 22, line: 1.9 },
      ],
    };
    const config = { v: 1, scale: 100, width: 768, template: 0, recipe };
    const absent = structuredClone(config);
    absent.recipe.parts[0].id = "local-missing";
    localStorage.setItem(
      "khatt-systems-v2",
      JSON.stringify({
        v: 2,
        items: [
          { id: "demo", name: "سطر · Satr", config },
          { id: "lost", name: "Missing", config: absent },
        ],
      }),
    );
  });
  const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage, "khatt-lang": undefined }));
  const before = await storage();
  for (const en of [false, true])
    for (const width of [1440, 768, 390, 360]) {
      await p.setViewportSize({
        width,
        height: width === 1440 ? 950 : width === 768 ? 1024 : 844,
      });
      await p.goto(root);
      if (en) await q(".lang").click();
      await p.mouse.move(0, 0);
      assert.ok(
        await q(".logo img").evaluateAll((imgs) =>
          imgs.every(
            (i) =>
              i.naturalWidth > 0 && getComputedStyle(i).transform === "none",
          ),
        ),
      );
      assert.equal(
        await q("link[rel=icon]").getAttribute("href"),
        "/brand/favicon.svg",
      );
      await shot(
        en
          ? "en" + width
          : width === 1440
            ? "desktop"
            : width === 390
              ? "mobile"
              : "ar" + width,
      );
      assert.ok(
        await q("nav a").evaluateAll((items) =>
          items.every((a, i) => {
            const box = a.getBoundingClientRect();
            return (
              box.left >= 0 &&
              box.right <= innerWidth + 1 &&
              a.scrollWidth <= a.clientWidth + 1 &&
              items.slice(i + 1).every((b) => {
                const other = b.getBoundingClientRect();
                return (
                  box.right <= other.left + 0.5 ||
                  box.left >= other.right - 0.5 ||
                  box.bottom <= other.top + 0.5 ||
                  box.top >= other.bottom - 0.5
                );
              })
            );
          }),
        ),
        "overlapping links " + width + " " + en,
      );
      if (width === 360 && en) {
        await p.evaluate(async () => {
          const row = document.createElement("div");
          row.id = "brandCheck";
          row.style.cssText = "display:flex;width:max-content;gap:0";
          for (const name of ["mark", "inverse", "favicon"]) {
            const img = new Image(16, 16);
            img.src = "/brand/" + name + ".svg";
            await img.decode();
            const cell = document.createElement("div");
            cell.style.cssText =
              "display:grid;padding:10px;background:" +
              (name === "inverse" ? "#10191d" : "white");
            cell.append(img);
            row.append(cell);
          }
          document.body.prepend(row);
        });
        await q("#brandCheck").screenshot({ path: file("brand16") });
        await q("#brandCheck").evaluate((el) => el.remove());
      }
      if (width === 1440 && !en) {
        await q(".logo").focus();
        await shot("inverse");
      }
      await q(".textBox textarea").fill(en ? "FORM" : "حُرُوف");
      await q(".quickOut button").first().press("Enter");
      await ready();
      const fields = q(".posterEdit textarea");
      assert.equal(await fields.first().inputValue(), en ? "FORM" : "حُرُوف");
      await fields.nth(1).fill(en ? "Studies in type" : "المسافة بين السطور");
      await fields.last().fill("01 / 2026");
      await ready();
      await shot(
        en
          ? "studio-en" + width
          : width === 1440
            ? "feature"
            : width === 390
              ? "feature-mobile"
              : "studio-ar" + width,
      );
      if (width === 1440 && !en) {
        await download("square", 1080, 1080);
        await q(".posterEdit select").selectOption("lost");
        await p.getByText(/أعِد استيراد/).waitFor();
        assert.ok(await q(".getPoster").isDisabled());
        await q(".posterEdit select").selectOption("demo");
        await q(".postOptions").first().locator("button").nth(1).click();
        await q(".formats button").nth(1).click();
        await fields.first().fill("خَطّ");
        await fields.last().fill("");
        await ready();
        await shot("arabic");
        await download("story", 1080, 1920);
        await q(".formats button").nth(2).click();
        await q(".postOptions").first().locator("button").nth(2).click();
        await fields.first().fill("مَدَى");
        await ready();
        await shot("wide");
        await download("result", 1920, 1080);
        for (let design = 0; design < 3; design++)
          for (let format = 0; format < 3; format++) {
            await q(".postOptions")
              .first()
              .locator("button")
              .nth(design)
              .click();
            await q(".formats button").nth(format).click();
            await ready();
            assert.equal(
              await q(".posterSheet canvas").evaluate(
                (c) => c.width + "x" + c.height,
              ),
              ["1080x1080", "1080x1920", "1920x1080"][format],
            );
          }
        await fields.first().fill("🪐");
        await p.getByText(/U\+1FA90/).waitFor();
        await fields.first().fill("");
        assert.ok(await q(".getPoster").isDisabled());
      }
      await q(".formats button").first().click();
      await q(".postOptions").first().locator("button").first().click();
      await fields.first().fill("ABCDEFGHI");
      await q(".postScale input").press("End");
      await checkClipping();
      await q(".posterEdit .dark").click();
      await ready();
      assert.ok(Number(await q(".postScale input").inputValue()) < 150);
      await q(".postOptions").last().locator("button").last().click();
      assert.equal(await q(".postScale input").inputValue(), "150");
      await checkClipping();
      await q(".posterTools input").uncheck();
      assert.equal(await q(".safe").count(), 0);
      assert.equal(await storage(), before);
    }

  await p.goto(root);
  await p.getByRole("button", { name: "استيراد خط", exact: true }).click();
  await q(".fontDialog input[type=file]").setInputFiles(
    resolve("public/fonts/noto-naskh-arabic-arabic-wght-normal.woff2"),
  );
  await q(".fontDialog input[type=checkbox]").check();
  await p.getByRole("button", { name: "تحميل الخط", exact: true }).click();
  await q(".localNote").waitFor();
  await q(".textBox textarea").fill("خَطّ F");
  await q("nav a[href='/posters']").click();
  await p.getByText(/U\+0046/).waitFor();
  await download("session", 1080, 1080);
  assert.equal(await storage(), before);
  assert.deepEqual(errors, []);
  await p.close();
  console.log("PASS posters");
}
