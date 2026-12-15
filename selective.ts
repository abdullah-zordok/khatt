import type { Project } from "./projects.ts";
import { fontChanged } from "./comparison.ts";
export const textFields = ["title", "body", "signature"] as const;
export const scaleFields = ["square", "story", "wide"] as const;
export const fields = [
  ...textFields,
  "type",
  "design",
  ...scaleFields,
] as const;
export type Choice = (typeof fields)[number];
export function differences(d: Project, p: Project) {
  const a = d.system,
    b = p.system;
  const typeChanged =
    fontChanged(d, p) ||
    a.scale !== b.scale ||
    a.recipe.dir !== b.recipe.dir ||
    a.recipe.parts.some(
      (part, i) =>
        part.size !== b.recipe.parts[i].size ||
        part.line !== b.recipe.parts[i].line,
    );
  return fields.filter((k) => {
    if (k === "type") return typeChanged;
    if (k === "title" || k === "body" || k === "signature" || k === "design")
      return d[k] !== p[k];
    const index = scaleFields.indexOf(k);
    return d.scales[index] !== p.scales[index];
  });
}
// Draft is the base. The incoming project's active format, identities and labels
// never replace the user's navigation state or the stored source projects.
export function combine(
  d: Project,
  p: Project,
  selected: readonly Choice[],
): Project {
  const has = (key: Choice) => selected.includes(key);
  const result: Project = {
    ...d,
    id: "",
    revision: "",
    system: structuredClone(has("type") ? p.system : d.system),
    sourceLabel: has("type") ? p.sourceLabel : d.sourceLabel,
    design: has("design") ? p.design : d.design,
    scales: d.scales.map((value, i) =>
      has(scaleFields[i]) ? p.scales[i] : value,
    ),
  };
  for (const key of textFields) if (has(key)) result[key] = p[key];
  return result;
}
