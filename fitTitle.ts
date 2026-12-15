import { measureBlock } from "./wrapMetrics.ts";
import { sampleRules, type Spec } from "./domain.ts";
export const smallest = 16,
  largest = 320;
type Box = ReturnType<typeof measureBlock>;
export type Answer = { size: number; after: Box; larger?: Box };
export function fits(box: Box, limit: number) {
  return box.lines <= limit && !box.overflow;
}
export async function scanSizes(
  count: number,
  sync: boolean,
  limit: number,
  read: (n: number) => Box[],
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const answers: (Answer | null)[] = Array(count).fill(null);
  let previous: Box[] = [];
  let start = performance.now();
  for (let size = largest; size >= smallest; size--) {
    signal.throwIfAborted();
    const boxes = read(size);
    if (!sync || boxes.every((b) => fits(b, limit))) {
      boxes.forEach((after, i) => {
        if (!answers[i] && fits(after, limit))
          answers[i] = { size, after, larger: previous[i] };
      });
      if (answers.every(Boolean)) break;
    }
    previous = boxes;
    if (performance.now() - start >= 6) {
      progress(size);
      await new Promise((done) => setTimeout(done, 0));
      start = performance.now();
    }
  }
  return answers;
}
export async function fitTitle(
  samples: Spec[],
  width: number,
  limit: number,
  sync: boolean,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  signal.throwIfAborted();
  const stage = document.createElement("div");
  stage.style.cssText =
    "position:fixed;inset:0;visibility:hidden;pointer-events:none;contain:strict;overflow:hidden";
  stage.setAttribute("aria-hidden", "true");
  const nodes = samples.map((s) => {
    const el = document.createElement("div");
    el.className = "wrapText";
    el.dir = s.dir;
    el.lang = s.dir === "rtl" ? "ar" : "en";
    el.textContent = s.text;
    el.style.cssText = sampleRules(s) + "width:" + width + "px;";
    stage.append(el);
    return el;
  });
  document.body.append(stage);
  try {
    const before = nodes.map(measureBlock);
    const answers = await scanSizes(
      samples.length,
      sync,
      limit,
      (n) => {
        nodes.forEach((node) => (node.style.fontSize = n + "px"));
        return nodes.map(measureBlock);
      },
      signal,
      progress,
    );
    return { before, answers };
  } finally {
    stage.remove();
  }
}
