# خَطّ · KHATT

KHATT | Arabic typography lab, font pairing and poster design

مختبر محلي للخطوط العربية، مبني بـ React وTypeScript وVite. يحتاج Node.js حديثًا، واختُبر مع 24.16.0. نفّذ الأوامر من جذر هذا المجلد في PowerShell. عند العمل بالتوازي على هذا الجهاز استخدم المشغّل الموجود في المجلد الأب كما يلي.

## Quick start

Node.js 24 and npm

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by the development server. The production build is in `dist/`.

This portfolio demo runs in the browser. Use sample data only.

[Asset credits and licensing](ASSETS.md)

## Editor, export and web fonts

- The export page draws the file you download. "As in the editor" keeps the shape of the preview, and every other format keeps its line breaks.
- The editor guides show the ascent and descent stored in the font file, the baseline and the measured height of the alef. Text on several lines shows one baseline per line.
- "Inspect marks" zooms in and colours vowel marks after the text is drawn. Letter shapes and mark positions are not changed. If a font prints different letters without the marks, they stay uncoloured and the page says so.
- Copied CSS needs its font files. "Download CSS, fonts and licence" gives a ZIP with relative paths, the OFL text and a preview page. Fonts you import yourself are not included.
- The chosen weight and the interface language are remembered.

After a build, `node qa/studio.mjs` checks all of this in Arabic and English at 1440 and 390 px.

## Project guide and subtitles

Open `/guide` to select a saved pairing, adjust the heading weight and save a local guide revision. Reopen a missing font using the original licensed file. The browser checks its fingerprint and supported weight. The file stays in memory. The guide and subtitle draft use separate storage keys.

- `/proofs` uses the guide's role at the chosen reference width. Check the 48 px button, 56 px field and wrapping headline after font loading. Horizontal overflow is measured from the laid-out text. Ink bounds are an estimate. Inspect Arabic marks visually.
- `/subtitles` accepts text entry or local SRT (UTF-8, or UTF-16 with BOM, 256 KiB, 150 cues, 500 UTF-16 units per cue). Use two-digit hours from 00 to 23 and three millisecond digits. Save in tab before refreshing. Undo is in memory. Splitting retains the outer timestamps and requires entering the cut time manually.
- `/handoff` downloads the guide CSS, a plain-text warning report and WebVTT. Non-empty lines and valid intervals in start order are required. Overlap is reported separately. The preview simulates text only, at 640 × 360 or 360 × 640 before display scaling. Players may override cue styles. No font binaries are exported.

Run `node --experimental-strip-types --test qa/captions.test.mjs` in addition to `npm test`. After a build, `node qa/lab.mjs dist qa/regression-output final` serves the build on loopback port 5712 with local rewrites, tests Chrome and saves isolated evidence. The `extra` argument instead of `final` runs a 150-cue load and the poster pack regression. Both browser checks require Chrome and Python 3 with the standard library.
