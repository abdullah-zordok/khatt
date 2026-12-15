import { fileName } from "./pack.ts";
export const limit = 8;
export function parseList(input: string) {
  const lines = input.split(/\r\n?|[\n\u2028\u2029]/);
  const titles = lines.map((s) => s.trim()).filter(Boolean);
  const blanks = input ? lines.length - titles.length : 0;
  const invalid = titles.findIndex(
    (s) =>
      s.length > 300 ||
      !s.replace(/[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/gu, "").trim(),
  );
  return {
    titles,
    blanks,
    invalid,
    valid: titles.length > 0 && titles.length <= limit && invalid < 0,
  };
}
export type Item = { title: string; include: boolean; scales: number[] };
export function reconcile(
  titles: string[],
  previous: Item[],
  scales: number[],
) {
  const remaining = previous.slice();
  return titles.map((title) => {
    const index = remaining.findIndex((x) => x.title.trim() === title);
    return index < 0
      ? { title, include: true, scales }
      : { ...remaining.splice(index, 1)[0], title };
  });
}
export function seriesName(row: number, format: number) {
  if (
    !Number.isInteger(row) ||
    row < 0 ||
    row >= limit ||
    ![0, 1, 2].includes(format)
  )
    throw Error("range");
  return String(row + 1).padStart(2, "0") + "-" + fileName(format);
}
