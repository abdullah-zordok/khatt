import { faces, fonts, variable } from "./domain";

// Register the faces once. Browser matching starts a request only when needed.
const rules = document.createElement("style");
rules.textContent = fonts
  .flatMap((font, i) =>
    variable(i) ? [faces(i, font.range[0])] : font.range.map((w) => faces(i, w)),
  )
  .join("\n");
document.head.append(rules);

const faceKey = (family: string, weight: string) =>
  family.replace(/^["']|["']$/g, "") + ":" + weight.replace(/^normal$/, "400");

// FontFace.load() keeps a rejected promise after a network error. Replace
// only failed stylesheet rules, leaving loaded faces and local files alone.
export function retryFailedFonts() {
  const sheet = rules.sheet;
  if (!sheet) return;
  const failed = new Set(
    Array.from(document.fonts)
      .filter((face) => face.status === "error")
      .map((face) => faceKey(face.family, face.weight)),
  );
  for (const [i, rule] of Array.from(sheet.cssRules).entries()) {
    if (!(rule instanceof CSSFontFaceRule)) continue;
    const { fontFamily, fontWeight } = rule.style;
    if (!failed.has(faceKey(fontFamily, fontWeight))) continue;
    const next = rule.cssText.replace(
      /\.woff2(?:\?retry=\d+)?/g,
      ".woff2?retry=" + Date.now(),
    );
    sheet.insertRule(next, i);
    sheet.deleteRule(i + 1);
  }
}

// One observer for both lists. Keep the text, controls and searchable names
// in the document, and activate each specimen once, just before it enters.
const nearby =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(
        (entries, observer) => {
          for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            target.setAttribute("data-near", "");
            observer.unobserve(target);
          }
        },
        { rootMargin: "24px 0px" },
      );

export function observeSpecimen(node: HTMLElement | null) {
  if (!node) return;
  if (!nearby) {
    node.setAttribute("data-near", "");
    return;
  }
  nearby.observe(node);
  return () => nearby.unobserve(node);
}
