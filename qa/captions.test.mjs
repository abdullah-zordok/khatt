import { test } from "node:test";
import assert from "node:assert/strict";
import {
  demo,
  timing,
  parseSRT,
  millis,
  clock,
  splitAtWord,
  maxBytes,
} from "../captions.ts";
const sample =
  "1\r\n00:00:01,000 --> 00:00:04,000\r\nمَرْحَبًا 24h / ١٢٣\r\nسطر ثانٍ\r\n\r\n\r\n";
const utf8 = (s) => new TextEncoder().encode(s).buffer;
test("SRT local UTF-8 and BOM UTF-16, mixed text and extra blank lines", () => {
  const rows = parseSRT(utf8("\ufeff" + sample + sample));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].text, "مَرْحَبًا 24h / ١٢٣\nسطر ثانٍ");
  for (const swap of [false, true]) {
    const buf = Buffer.from("\ufeff" + sample, "utf16le");
    if (swap) buf.swap16();
    assert.deepEqual(parseSRT(Uint8Array.from(buf).buffer), rows.slice(0, 1));
  }
  for (const bad of [
    utf8(" "),
    utf8(sample + "bad"),
    utf8(sample.repeat(151)),
    new ArrayBuffer(maxBytes + 1),
    Uint8Array.of(255, 192).buffer,
  ])
    assert.throws(() => parseSRT(bad));
});
test("timing uses actual intersection and permits touching intervals", () => {
  assert.deepEqual(
    timing(demo).map((r) => r.overlap),
    [1000, 1000],
  );
  assert.equal(
    timing([demo[0], { ...demo[1], start: demo[0].end }])[1].overlap,
    0,
  );
  assert.equal(timing([{ ...demo[0], end: demo[0].start }])[0].invalid, true);
  assert.ok(Number.isNaN(millis("00:60:01.000")));
  assert.equal(clock(millis("23:59:59,999")), "23:59:59.999");
  assert.deepEqual(splitAtWord("نَصٌّ جَمِيلٌ"), ["نَصٌّ", "جَمِيلٌ"]);
  assert.equal(splitAtWord("مُتَّصِل"), null);
});

import { webVTT } from "../captions.ts";
test("WebVTT escapes markup, retains mixed lines and blocks invalid or out of order times", () => {
  const text = "مُشَكَّل 24h ١٢٣\n<b>& -->";
  assert.equal(
    webVTT([{ ...demo[0], text }]),
    "WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nمُشَكَّل 24h ١٢٣\n&lt;b&gt;&amp; --&gt;\n",
  );
  for (const bad of [
    [],
    [...demo].reverse(),
    [{ ...demo[0], start: "" }],
    [{ ...demo[0], text: "a\n\nb" }],
    [{ ...demo[0], end: demo[0].start }],
  ])
    assert.throws(() => webVTT(bad));
});

test("import, edit, playback and VTT share a 00–23 hour and 00–59 minute range", () => {
  for (const bad of ["24:00:00,000", "00:60:00,000", "00:00:60,000"]) {
    assert.ok(Number.isNaN(millis(bad)));
    assert.throws(() => parseSRT(utf8(sample.replace("00:00:04,000", bad))));
    assert.throws(() => webVTT([{ ...demo[0], end: bad }]));
  }
  const late = parseSRT(utf8(sample.replace("00:00:04,000", "23:59:59,999")));
  assert.match(webVTT(late), /23:59:59\.999/);
  assert.equal(clock(86400000), "");
});
