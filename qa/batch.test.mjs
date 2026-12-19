import { test } from "node:test";
import assert from "node:assert/strict";
import { lineRange, parseLines, measureLabel, problem } from "../batch.ts";
const points = (s) => new Set(Array.from(s, (c) => c.codePointAt(0)));
test("batch keeps marks, repeated rows, blanks and UTF-16 editor positions", () => {
  const text = "𞸀\n\n  تَأْكِيد  \nOK 24h\nOK 24h";
  const { rows } = parseLines(text);
  assert.deepEqual(
    rows.map((r) => r.index),
    [0, 2, 3, 4],
  );
  assert.equal(rows[1].text, "  تَأْكِيد  ");
  for (const r of rows)
    assert.equal(text.slice(...lineRange(text, r.index)), r.text);
  assert.equal(parseLines("\n \n").rows.length, 0);
  assert.equal(parseLines("زر\n".repeat(40)).issue, null);
  assert.equal(parseLines("زر\n".repeat(41)).issue, "count");
  assert.equal(parseLines("𞸀".repeat(101)).issue, "length");
});
test("one measured width for three button sizes with 16 px per side", () => {
  let reads = 0;
  const measured = (n) =>
    measureLabel("زر", points("زر"), () => {
      reads++;
      return n;
    });
  assert.deepEqual(measured(80).overflows, [0, 0, 0]);
  assert.equal(reads, 1);
  assert.deepEqual(measured(80.01).overflows, [1, 0, 0]);
  assert.deepEqual(measured(184.125).overflows, [105, 57, 1]);
  assert.ok(!problem(measured(42)));
  assert.ok(problem(measured(NaN)));
  assert.ok(problem(measured(0)));
});
test("never accepts system fallback for absent combining marks or supplementary characters", () => {
  const m = measureLabel("زَر🪐", points("زر"), () =>
    assert.fail("fallback measured"),
  );
  assert.deepEqual(m.missing, ["U+064E", "U+1FA90"]);
  assert.equal(m.overflows, null);
  assert.ok(problem(m));
});
