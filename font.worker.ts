import { create } from "fontkit";
function cmap(face: ReturnType<typeof create>) {
  return Uint32Array.from(
    face.characterSet.filter(
      (cp) => cp >= 0 && cp <= 0x10ffff && face.hasGlyphForCodePoint(cp),
    ),
  );
}
self.onmessage = async ({ data }) => {
  if (data.kind === "cmap") {
    try {
      const response = await fetch(data.url, {
        cache: data.retry ? "reload" : "default",
      });
      if (!response.ok) throw Error();
      const points = cmap(create(new Uint8Array(await response.arrayBuffer())));
      if (!points.length) throw Error();
      self.postMessage({ key: data.key, points });
    } catch {
      self.postMessage({ key: data.key, error: "unreadable" });
    }
    return;
  }
  try {
    const face = create(new Uint8Array(data));
    const points = cmap(face);
    // The Arabic admission check is separate from the complete coverage report.
    if (![0x627, 0x644, 0x645].every((cp) => points.includes(cp)))
      return self.postMessage({ error: "arabic" });
    const axis = face.variationAxes?.wght;
    const range = axis
      ? [Math.ceil(axis.min), Math.floor(axis.max)]
      : [face["OS/2"].usWeightClass];
    if (
      !range.every((n) => Number.isInteger(n) && n >= 1 && n <= 1000) ||
      range[0] >= range[1]
    )
      throw Error();
    self.postMessage({
      name: face.familyName?.slice(0, 60) || "Local",
      range,
      points,
    });
  } catch {
    self.postMessage({ error: "invalid" });
  }
};
