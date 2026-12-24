import { fonts, builtins } from "./domain.ts";

export const needsFonts = (css: string) => css.includes("@font-face");
// Bundled WOFF2 files named in the CSS, with the licence of each family.
export function kitFiles(css: string) {
  const files = [
    ...new Set(
      [...css.matchAll(/url\("\/fonts\/([a-z0-9-]+\.woff2)"\)/g)].map(
        ([, file]) => file,
      ),
    ),
  ];
  const licences = new Set<string>();
  const bundled = files.filter((file) => {
    const font = fonts
      .slice(0, builtins)
      .find(({ id }) =>
        ["-arabic-", "-latin-"].some((part) => file.startsWith(id + part)),
      );
    if (font) licences.add(font.id + ".txt");
    return font;
  });
  return { files: bundled, licences: [...licences] };
}
export const localCSS = (css: string) =>
  css.replaceAll('url("/fonts/', 'url("fonts/');
const escape = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
export function previewPage(css: string, text: string, dir: string) {
  const classes = [...css.matchAll(/^\.([a-z][\w-]*) \{/gm)].map(([, c]) => c);
  return (
    `<!doctype html>\n<html lang="ar" dir="${dir === "ltr" ? "ltr" : "rtl"}">\n<meta charset="utf-8">\n` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>KHATT</title>\n` +
    `<link rel="stylesheet" href="khatt.css">\n` +
    [...new Set(classes)]
      .map((c) => `<p class="${c}">${escape(text)}</p>`)
      .join("\n") +
    "\n</html>\n"
  );
}
const readme = `KHATT · خَطّ

1. ارفع مجلد fonts وملف khatt.css إلى موقعك في المجلد نفسه.
2. أضف هذا السطر داخل head: <link rel="stylesheet" href="khatt.css">
3. ضع اسم الصنف الموجود في khatt.css على النص. افتح preview.html لترى مثالًا.
الخطوط مرخّصة وفق SIL OFL 1.1. أبقِ ملفات الرخصة مع ملفات الخط.

1. Upload the fonts folder and khatt.css to the same folder on your site.
2. Add this line inside head: <link rel="stylesheet" href="khatt.css">
3. Put the class name found in khatt.css on your text. Open preview.html for an example.
The fonts are licensed under SIL OFL 1.1. Keep the licence files with the font files.
`;
export async function webKit(css: string, text: string, dir: string) {
  const { files, licences } = kitFiles(css);
  if (!files.length) throw Error("fonts");
  const { zipFiles } = await import("./pack.ts");
  const fetched = await Promise.all(
    [...files, ...licences].map(async (file) => {
      const response = await fetch("/fonts/" + file);
      // The site answers unknown addresses with a page, never with a font.
      if (
        !response.ok ||
        response.headers.get("content-type")?.includes("text/html")
      )
        throw Error(file);
      return { name: "fonts/" + file, blob: await response.blob() };
    }),
  );
  const page = (name: string, body: string) => ({
    name,
    blob: new Blob([body], { type: "text/plain" }),
  });
  return zipFiles([
    page("khatt.css", localCSS(css) + "\n"),
    page("preview.html", previewPage(css, text, dir)),
    page("README.txt", readme),
    ...fetched,
  ]);
}
