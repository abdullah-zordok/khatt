import { initial, change } from "../domain.ts";
import { defaults } from "../recipes.ts";
import { systemDefault } from "../system.ts";
export function fixture() {
  const editor = { ...initial, text: "حُرُوفٌ 2026", size: 56 };
  const poster = {
    id: "poster-1",
    revision: "rev-2",
    name: "حروف",
    title: editor.text,
    body: "مَدَى",
    signature: "",
    sourceLabel: "",
    format: 0,
    design: 0,
    scales: [90, 100, 110],
    system: systemDefault,
  };
  return JSON.parse(
    JSON.stringify({
      v: 1,
      editor,
      comparison: [editor, change(editor, 1)],
      sync: true,
      pinned: false,
      favorites: [0, 1],
      designs: [{ title: "خط", s: editor }],
      pair: defaults,
      recipes: [{ ...defaults, title: "عنوان" }],
      systems: [{ id: "sys", name: "نظام", config: systemDefault }],
      posters: [poster],
      versions: [{ ...poster, revision: "rev-1", title: "أمس" }],
    }),
  );
}
