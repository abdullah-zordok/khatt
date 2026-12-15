import { create } from "fontkit";
import fs from "node:fs";
for (const file of fs
  .readdirSync("public/fonts")
  .filter(
    (x) =>
      x.includes("-arabic-") && x.endsWith(".woff2") && !x.includes("-latin-"),
  )) {
  const a = create(fs.readFileSync("public/fonts/" + file));
  const sample = new Set(
    "إِلَى بَيْتِي أَمْشِي لُغَةٌ حَيَّةٌ پ چ ژ ڤ گ ں ۞ ﷽ ١٢٣ 𞸀 𐩠 ٰ ٖ ٕ ٓ ۡ ۤ ۢ ۪ ݣ ڭ ڑ ۀ ۑ ڽ ڠ ؤ ة",
  );
  console.log(
    file,
    a.characterSet.length,
    [...sample]
      .filter((c) => !a.hasGlyphForCodePoint(c.codePointAt(0)))
      .map((c) => c + " " + c.codePointAt(0).toString(16))
      .join(" "),
  );
}
