export const scripts = ["٠١٢٣٤٥٦٧٨٩", "0123456789"];
export const maxLines = 24;
export type Draft = { raw: string; width: number; tabular: boolean };
export const example: Draft = {
  raw: "١٢٫٥٠\n1,280.00\n٩٫٧٥\n-٤٢٫٢٥\n٢٣٬٨٤٠٫٠٠",
  width: 110,
  tabular: true,
};

export function parseDraft(raw: string | null): Draft {
  if (raw === null) return example;
  const d = JSON.parse(raw);
  if (
    d?.v !== 1 ||
    typeof d.raw !== "string" ||
    d.raw.length > 2048 ||
    !Number.isInteger(d.width) ||
    d.width < 80 ||
    d.width > 248 ||
    typeof d.tabular !== "boolean"
  )
    throw Error("draft");
  return { raw: d.raw, width: d.width, tabular: d.tabular };
}

// Preserve leading/trailing zeroes and the original precision without Number().
export function parseValues(raw: string) {
  if (raw.length > 2048) return { rows: [], error: "limit" } as const;
  const lines = raw
    .split("\n")
    .map((s, i) => ({ text: s.trim(), line: i + 1 }))
    .filter((s) => s.text);
  if (lines.length > maxLines) return { rows: [], error: "limit" } as const;
  const rows = [];
  for (const { line, text } of lines) {
    const canonical = text
      .replace(/[٠-٩۰-۹]/gu, (d) => String(d.charCodeAt(0) % 16))
      .replaceAll("٬", ",")
      .replace("٫", ".")
      .replace("−", "-");
    if (
      !/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(canonical) ||
      canonical.length > 32
    )
      return { rows: [], error: line } as const;
    rows.push({ line, text, canonical });
  }
  return { rows, error: null } as const;
}
export function parts(canonical: string, script: number) {
  const [whole, fraction] = canonical.split(".");
  const digits = (s: string) => s.replace(/\d/g, (d) => scripts[script][+d]);
  return [
    digits(whole.replaceAll(",", script ? "," : "٬")),
    fraction ? (script ? "." : "٫") + digits(fraction) : "",
  ];
}

export function tabularTest(normal: number[], on: number[]) {
  const spread = (values: number[]) =>
    Math.max(...values) - Math.min(...values);
  if (
    [normal, on].some(
      (w) => w.length !== 10 || w.some((n) => !Number.isFinite(n) || n <= 0),
    )
  )
    return "unavailable";
  if (spread(on) > 0.01) return "unequal";
  return normal.some((w, i) => Math.abs(w - on[i]) > 0.01)
    ? "changed"
    : "unchanged";
}

// The decimal edge is shared. Reserve up to half the column for the fraction.
export function layout(width: number, values: ([number, number] | null)[]) {
  const anchor =
    width - Math.min(width / 2, Math.max(0, ...values.map((v) => v?.[1] ?? 0)));
  return {
    anchor,
    excess: values.map((v) =>
      v
        ? Math.ceil(
            Math.max(0, v[0] - anchor) + Math.max(0, v[1] - (width - anchor)),
          )
        : null,
    ),
  };
}
