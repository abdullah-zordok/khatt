import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { project } from "../server/domain.ts";
import {
  writeProjects,
  readVersions,
  restoreVersion,
  clean,
} from "../projects.ts";
test("authoritative licensed catalog and snapshot", () => {
  const { state, tables } = project(fixture(), null);
  assert.deepEqual(state, fixture());
  assert.equal(tables.fonts.length, 10);
  assert.ok(tables.fonts.every((f) => f.license === "OFL 1.1"));
  assert.equal(tables.favorites[0].fontId, tables.fonts[0].id);
  assert.deepEqual(project(state, state).state, state);
});
test("invalid or unrelated fields, bounds and duplicates fail", () => {
  for (const bad of [
    (x) => x.favorites.push(0),
    (x) => x.systems.push(x.systems[0]),
    (x) => (x.posters[0].scales[0] = 999),
    (x) => (x.versions[0].id = "missing"),
    (x) => (x.pair.parts[0].id = "unknown"),
    (x) => (x.comparison[1].size = 98),
    (x) => (x.editor.file = "binary"),
    (x) => (x.recipes[0].parts[0].w = 5000),
    (x) => (x.fonts = []),
    (x) => (x.editor.text = "x".repeat(524289)),
  ]) {
    const x = fixture();
    bad(x);
    assert.throws(() => project(x, null));
  }
});
test("previous versions remain immutable and bounded, editable restore", () => {
  let state = fixture();
  assert.throws(() =>
    project(
      { ...state, posters: [{ ...state.posters[0], body: "changed" }] },
      state,
    ),
  );
  let data = null,
    items = [];
  const storage = { getItem: () => data, setItem: (_, v) => (data = v) };
  for (let i = 3; i <= 11; i++) {
    const poster = {
      ...state.posters[0],
      revision: "rev-" + i,
      title: "عنوان " + i,
    };
    items = writeProjects(storage, items, [poster]);
    state = project({ ...state, posters: items, versions: [] }, state).state;
  }
  assert.deepEqual(readVersions(storage), state.versions);
  assert.equal(state.versions.length, 5);
  const d = restoreVersion(items[0], state.versions[1]);
  assert.equal(d.title, "عنوان 9");
  assert.equal(d.dirty, true);
  assert.equal(d.revision, "rev-11");
  const edited = clean({ ...d, body: "نص", revision: "rev-12" });
  writeProjects(storage, items, [edited]);
  assert.equal(readVersions(storage)[0].title, "عنوان 11");
});

import { capture, replaceLocal, restored } from "../workspace.ts";
test("restore, capture, quota rollback and reset only own data", () => {
  const values = new Map([["unrelated", "keep"]]);
  let blocked = false;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => values.get(k) ?? null,
      removeItem: (k) => values.delete(k),
      setItem: (k, v) => {
        if (blocked && k === "khatt-posters-v1") throw Error("quota");
        values.set(k, v);
      },
    },
  });
  try {
    const x = fixture();
    replaceLocal(x);
    const edited = fixture();
    edited.editor.text = "edit";
    blocked = true;
    assert.throws(() => replaceLocal(edited), /quota/);
    const state = capture(restored(), JSON.parse(values.get("khatt-v1")));
    assert.deepEqual(project(state, null).state, x);
    replaceLocal();
    assert.deepEqual([...values], [["unrelated", "keep"]]);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});
