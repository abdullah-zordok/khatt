import test from "node:test";
import assert from "node:assert/strict";
import {
  parseValues,
  parts,
  layout,
  tabularTest,
  parseDraft,
  example,
} from "../numbers.ts";

test("mixed digits, precision, sign, groups, blank lines and duplicates", () => {
  const { rows } = parseValues("  −٠٠١٬٢۳۴٫۰۰ \n\n1.2\n1.2\n+0");
  assert.deepEqual(
    rows.map((r) => r.canonical),
    ["-001,234.00", "1.2", "1.2", "+0"],
  );
  assert.equal(rows[1].line, 3);
  assert.deepEqual(parts(rows[0].canonical, 0), ["-٠٠١٬٢٣٤", "٫٠٠"]);
  assert.deepEqual(parts(rows[0].canonical, 1), ["-001,234", ".00"]);
  assert.deepEqual(parts("+0", 0), ["+٠", ""]);
  assert.equal(parseValues("9".repeat(32)).rows[0].canonical, "9".repeat(32));
});
test("reject invalid grouping, truncation, markup, exponents and ambiguous separators", () => {
  for (const v of [
    "1,2",
    "1٫٢.5",
    "1e3",
    "1.",
    "<b>",
    "--2",
    "٤٥ ٫٣",
    "9".repeat(33),
  ]) {
    assert.equal(parseValues("2\n\n" + v).error, 3);
  }
  assert.equal(parseValues("\n ").rows.length, 0);
  assert.equal(parseValues("2\n".repeat(25)).error, "limit");
});
test("equal by default is inconclusive, absent glyph is unmeasurable", () => {
  const equal = new Array(10).fill(15),
    other = [...equal];
  other[1] = 11;
  assert.equal(tabularTest(other, equal), "changed");
  assert.equal(tabularTest(equal, equal), "unchanged");
  assert.equal(tabularTest(other, other), "unequal");
  assert.equal(tabularTest([], []), "unavailable");
  assert.equal(tabularTest(equal, [...equal.slice(1), NaN]), "unavailable");
});
test("aligned overhang counts both edges, missing is not zero", () => {
  assert.deepEqual(layout(120, [[92.125, 30], [91, 3], null]), {
    anchor: 90,
    excess: [3, 1, null],
  });
  assert.deepEqual(
    layout(80, [
      [60, 50],
      [10, 0],
    ]),
    { anchor: 40, excess: [30, 0] },
  );
});
test("versioned draft preserves strings and rejects corrupt or future values", () => {
  assert.deepEqual(parseDraft(null), example);
  assert.deepEqual(parseDraft(JSON.stringify({ v: 1, ...example })), example);
  for (const c of [
    { v: 2 },
    { raw: 42 },
    { width: 79 },
    { width: 249 },
    { tabular: 0 },
  ])
    assert.throws(() => parseDraft(JSON.stringify({ v: 1, ...example, ...c })));
});
