import { useState, useRef, useLayoutEffect, useEffect } from "react";
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Undo2,
  Bookmark,
  FileUp,
  ScanLine,
  TriangleAlert,
  Monitor,
  Smartphone,
  Tablet,
  Code2,
} from "lucide-react";
import {
  contrast,
  fonts,
  initial,
  family,
  variable,
  local,
  weightMemory,
} from "./domain";
import { readRecipes, resolveRecipe, type Recipe } from "./recipes";
import {
  type SystemConfig,
  typeScale,
  switchFamily,
  systemCSS,
  parseSystem,
} from "./system";
import { ready } from "./draw";
import { SystemPaper } from "./SystemPaper";
import { LibraryView, useShelf } from "./LibraryView";
import { missing } from "./library";

function saveFile(name: string, content: string, mime: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
type Props = {
  value: SystemConfig;
  set: (s: SystemConfig) => void;
  en: boolean;
  recipe: Recipe;
  copy: (s: string) => void;
  openFont: (library?: boolean) => void;
};
export default function TypeLab({
  value: c,
  set,
  en,
  recipe,
  copy,
  openFont,
}: Props) {
  const t = (a: string, b: string) => (en ? b : a);
  const n = (value: number) =>
    value.toLocaleString(en ? "en" : "ar-EG", {
      maximumFractionDigits: 1,
      useGrouping: false,
    });
  const labels = [
    t("رئيسي", "Headline"),
    t("فرعي", "Subhead"),
    t("متن", "Body"),
    t("تعليق", "Caption"),
  ];
  const templates = [
    t("مجلّة", "Magazine"),
    t("منتج", "Product"),
    t("ثنائي اللغة", "Bilingual"),
  ];
  const shelf = useShelf(en);
  const [showLibrary, browse] = useState(false);
  const [active, select] = useState("");
  const current = shelf.value.items.find((e) => e.id === active);
  function openLibrary() {
    browse(true);
    window.scrollTo(0, 0);
  }
  function closeLibrary() {
    browse(false);
    window.scrollTo(0, 0);
  }
  const [last, undo] = useState<SystemConfig>();
  const [stress, inspect] = useState(false);
  const [msg, say] = useState("");
  const [overflow, warn] = useState(false);
  const [failure, fail] = useState("");
  const [box, resize] = useState(0);
  const [height, measure] = useState(0);
  const [reload, retry] = useState(0);
  const recall = useRef(weightMemory());
  const frame = useRef<HTMLDivElement>(null),
    page = useRef<HTMLDivElement>(null),
    result = useRef<HTMLDialogElement>(null);
  const recipes = readRecipes();
  const styles = typeScale(c);
  const { ink, paper, parts } = c.recipe;
  const ratio = contrast({ ...initial, ink, paper });
  const factor = box ? Math.min(1, box / c.width) : 1;
  const fileIds = parts.map((p) => p.id + "-" + p.w).join();
  const resourceError = t(
    "الخط غير متاح. استورد الملف الأصلي وأعد المحاولة.",
    "Missing font. Load the original file and retry.",
  );
  useEffect(() => {
    let live = true;
    fail("loading");
    Promise.all(
      resolveRecipe(c.recipe).map((s) =>
        ready(s).catch(() => Promise.reject(fonts[s.font][en ? "en" : "ar"])),
      ),
    ).then(
      () => {
        if (live) fail("");
      },
      (name) => {
        if (live) fail(name);
      },
    );
    return () => {
      live = false;
    };
  }, [fileIds, en, reload]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(entry.contentRect.width),
    );
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const paper = page.current!;
    function check() {
      measure(paper.offsetHeight);
      const nodes = [...paper.querySelectorAll<HTMLElement>("[data-level]")];
      warn(
        paper.scrollWidth > paper.clientWidth + 1 ||
          nodes.some((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const b = paper.getBoundingClientRect();
            return (
              (el.parentElement?.classList.contains("issueLine") &&
                el.scrollWidth > el.clientWidth + 2) ||
              [...range.getClientRects()].some(
                (r) =>
                  r.left < b.left - 2 ||
                  r.right > b.right + 2 ||
                  r.bottom > b.bottom + 2 ||
                  r.top < b.top - 2,
              )
            );
          }),
      );
    }
    const obs = new ResizeObserver(check);
    obs.observe(paper);
    check();
    return () => obs.disconnect();
  }, [c, stress, box, failure, en]);
  function update(p: Partial<SystemConfig>) {
    undo(c);
    set({ ...c, ...p });
    say("");
  }
  function restore(value: unknown) {
    try {
      const next = parseSystem(value);
      update(next);
      say(t("استُعيد النظام", "System restored"));
      return true;
    } catch (e) {
      say(
        (e as Error).message.startsWith("khatt-")
          ? resourceError
          : t(
              "إعداد غير صالح. لم تتغيّر المعاينة.",
              "Invalid settings. Preview unchanged.",
            ),
      );
    }
  }
  const issue = ratio < 4.5 || overflow;
  const css = systemCSS(c);
  const layout = c.template;
  const warning = (
    <div
      className={"checkLine " + (issue || failure ? "problem" : "")}
      role="status"
    >
      {failure === "loading" ? (
        t("جارٍ فحص الخطوط…", "Checking fonts…")
      ) : failure ? (
        <>
          {failure} · {resourceError}
          <button onClick={() => retry(reload + 1)}>
            {t("إعادة الفحص", "Retry")}
          </button>
        </>
      ) : (
        <>
          {issue ? <TriangleAlert /> : <Check />}
          <bdi dir="ltr">{n(ratio)}:1</bdi>
          {ratio < 4.5
            ? t("تباين النص منخفض", "Low text contrast")
            : t("تباين مناسب", "Text contrast passes")}
          <span>·</span>
          {overflow
            ? t("خطر قصّ النص", "Possible clipping")
            : t("النص داخل الحدود", "Text fits")}
        </>
      )}
    </div>
  );
  const codeButton = (
    <button
      className="red"
      disabled={!!failure}
      onClick={() => result.current?.showModal()}
    >
      <Code2 />
      {t("تصدير النظام", "Export system")}
    </button>
  );
  return (
    <>
      {showLibrary && (
        <LibraryView
          shelf={shelf}
          en={en}
          c={c}
          close={closeLibrary}
          copy={copy}
          openFont={() => openFont(true)}
          open={(config, id) => {
            set(config);
            select(id);
            undo(undefined);
            inspect(false);
            say("");
            closeLibrary();
          }}
        />
      )}
      <div className="lab" hidden={showLibrary}>
        <div className="labTop">
          <h1>{t("نظام الكتابة", "Type system")}</h1>
          <div className="row">
            <button className="shelfLink" onClick={openLibrary}>
              {t("مكتبة الأنظمة", "Systems")}{" "}
              <bdi>{n(shelf.value.items.length)}</bdi>
            </button>
            <button aria-pressed={stress} onClick={() => inspect(!stress)}>
              <ScanLine />
              {t("فحص الحروف", "Glyph check")}
            </button>
            {codeButton}
          </div>
        </div>
        <div className="labLayout">
          <section className="labPreview">
            <div className="labModes">
              {templates.map((l, i) => (
                <button
                  key={l}
                  aria-pressed={!stress && i === layout}
                  onClick={() => {
                    inspect(false);
                    update({ template: i });
                  }}
                >
                  {l}
                </button>
              ))}
              <small>{t("نموذج تجريبي", "Demo")}</small>
            </div>
            <div className="labWidth">
              {[360, 768, 1280].map((w, i) => {
                const Icon = [Smartphone, Tablet, Monitor][i];
                return (
                  <button
                    key={w}
                    className="icon"
                    aria-label={w + " px"}
                    title={w + " px"}
                    aria-pressed={c.width === w}
                    onClick={() => update({ width: w })}
                  >
                    <Icon />
                  </button>
                );
              })}
              <input
                aria-label={t("عرض المعاينة", "Preview width")}
                type="range"
                dir="ltr"
                min={320}
                max={1280}
                step={1}
                value={c.width}
                onChange={(e) => update({ width: +e.target.value })}
              />
              <bdi dir="ltr">{n(c.width)} px</bdi>
            </div>
            <div className="labDesk">
              <div ref={frame} className="labFrame">
                <div
                  style={{
                    height: height * factor,
                    width: c.width * factor,
                    margin: "auto",
                  }}
                >
                  <SystemPaper
                    c={c}
                    page={page}
                    factor={factor}
                    stress={stress}
                    labels={labels}
                    n={n}
                  />
                </div>
              </div>
            </div>
            <div className="labFoot">
              {warning}
              <small>
                {t("تكبير", "Zoom")} <bdi>{n(factor * 100)}%</bdi>
              </small>
            </div>
          </section>
          <section className="labSettings">
            <div className="spread">
              <h2>{t("ضبط النظام", "Settings")}</h2>
              <button
                disabled={!last}
                onClick={() => {
                  if (last) {
                    set(last);
                    undo(undefined);
                    say("");
                  }
                }}
              >
                <Undo2 />
                {t("تراجع", "Undo")}
              </button>
            </div>
            {current && (
              <div className="activeSystem">
                {t("تعديل", "Editing")} <bdi>{current.name}</bdi>
              </div>
            )}
            <select
              className="systemRecipe"
              aria-label={t("اختيار وصفة", "Choose recipe")}
              value=""
              onChange={(e) => {
                const idx = +e.target.value;
                restore({ ...c, recipe: idx === -1 ? recipe : recipes[idx] });
              }}
            >
              <option disabled value="">
                {c.recipe.title || t("اختيار وصفة", "Choose recipe")}
              </option>
              <option value="-1">{t("من شاشة التوليف", "From pairing")}</option>
              {recipes.map((r, i) => (
                <option value={i} key={i}>
                  {r.title}
                </option>
              ))}
            </select>
            {parts.map((part, i) => {
              const idx = styles[i * 2].font,
                f = fonts[idx],
                label = i
                  ? t("خط المتن", "Body font")
                  : t("خط العنوان", "Heading font");
              return (
                <div className="systemPart" key={i}>
                  <label>
                    {label}
                    <select
                      value={idx}
                      aria-label={label}
                      onChange={(e) =>
                        update(switchFamily(c, i, +e.target.value, recall.current))
                      }
                    >
                      {fonts.map((f, j) => (
                        <option value={j} key={j}>
                          {en ? f.en : f.ar}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("الوزن", "Weight")}
                    <select
                      aria-label={label + " " + t("الوزن", "weight")}
                      value={part.w}
                      disabled={f.range.length === 1}
                      onChange={(e) =>
                        update({
                          recipe: {
                            ...c.recipe,
                            parts: parts.map((p, j) =>
                              i === j ? { ...p, w: +e.target.value } : p,
                            ),
                          },
                        })
                      }
                    >
                      {(variable(idx)
                        ? [
                            ...new Set([
                              part.w,
                              f.range[0],
                              f.range[1],
                              ...Array.from(
                                { length: 10 },
                                (_, j) => (j + 1) * 100,
                              ).filter(
                                (w) => w >= f.range[0] && w <= f.range[1],
                              ),
                            ]),
                          ].sort((a, b) => a - b)
                        : f.range
                      ).map((w) => (
                        <option value={w} key={w}>
                          {n(w)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              );
            })}
            <label className="slider">
              <span>
                {t("المقياس", "Scale")}
                <bdi dir="ltr">{n(c.scale)}%</bdi>
              </span>
              <input
                type="range"
                min="75"
                max="150"
                dir="ltr"
                value={c.scale}
                aria-label={t("المقياس", "Scale")}
                onChange={(e) => update({ scale: +e.target.value })}
              />
            </label>
            <div className="swatches">
              {(["ink", "paper"] as const).map((k) => (
                <label key={k}>
                  {k === "ink" ? t("الحبر", "Ink") : t("الورق", "Paper")}
                  <input
                    type="color"
                    value={c.recipe[k]}
                    onChange={(e) =>
                      update({ recipe: { ...c.recipe, [k]: e.target.value } })
                    }
                  />
                </label>
              ))}
              <button
                className="icon"
                aria-label={t("تبديل الألوان", "Swap colors")}
                onClick={() =>
                  update({ recipe: { ...c.recipe, ink: paper, paper: ink } })
                }
              >
                <ArrowLeftRight />
              </button>
            </div>
            <div className="labSizes">
              {styles.map((s, i) => (
                <div key={s.role}>
                  <span>{labels[i]}</span>
                  <bdi dir="ltr">{n(s.px)} px</bdi>
                </div>
              ))}
            </div>
            <div className="row">
              <button
                className="dark"
                onClick={() => {
                  const id = current?.id || crypto.randomUUID();
                  const name =
                    c.recipe.title ||
                    t("نظام ", "System ") + n(shelf.value.items.length + 1);
                  if (
                    shelf.run(
                      current
                        ? { type: "edit", id, config: c }
                        : { type: "add", entry: { id, name, config: c } },
                    )
                  ) {
                    select(id);
                    say(t("حُفظ النظام", "System saved"));
                  }
                }}
              >
                <Bookmark />
                {current
                  ? t("تحديث النظام", "Update system")
                  : t("حفظ النظام", "Save system")}
              </button>
              <button
                onClick={() => {
                  const entry = current || shelf.value.items[0];
                  if (!entry)
                    return say(t("لا يوجد نظام محفوظ", "No saved system"));
                  if (missing(entry.config).length) {
                    openLibrary();
                    return;
                  }
                  select(entry.id);
                  restore(entry.config);
                }}
              >
                {t("استعادة", "Restore")}
              </button>
            </div>
            {shelf.error && <p role="alert">{shelf.error}</p>}
            <div className="row">
              <label className="fileLabel">
                <FileUp />
                {t("استيراد JSON", "Import JSON")}
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      if (file.size > 16384 || !file.name.endsWith(".json"))
                        throw Error();
                      if (restore(JSON.parse(await file.text()))) select("");
                    } catch {
                      restore(null);
                    }
                  }}
                />
              </label>
              <button onClick={() => openFont()}>
                {t("استيراد خط", "Import font")}
              </button>
            </div>
            <div role="status">{msg}</div>
          </section>
        </div>
        <dialog className="systemResult" ref={result}>
          <div className="spread">
            <h2>{t("نظام الكتابة المتجاوب", "Responsive type system")}</h2>
            <button onClick={() => result.current?.close()}>
              {t("إغلاق", "Close")}
            </button>
          </div>
          {warning}
          <div className="outputScale">
            {styles.map((s, i) => (
              <div key={i}>
                <strong>{labels[i]}</strong>
                <bdi dir="ltr">
                  {n(s.min)} – {n(s.max)} px
                </bdi>
              </div>
            ))}
          </div>
          <pre dir="ltr">{css}</pre>
          <p>
            {t(
              "ضع ملفات الخطوط المرخّصة في ‎/fonts‎. يتدرّج المقاس بين عرضَي ٣٢٠ و١٢٨٠ بكسل.",
              "Place licensed fonts in /fonts. Sizes interpolate between 320 and 1280 px.",
            )}
          </p>
          <details className="files">
            <summary>
              {t("ملفات الخطوط والرخص", "Font files and licenses")}
            </summary>
            {[...new Set(styles.map((style) => style.font))].map((i) => (
              <div key={i}>
                <strong>{en ? fonts[i].en : fonts[i].ar}</strong>
                {local(i) ? (
                  <bdi>{fonts[i].id}</bdi>
                ) : (
                  <>
                    <a download href={"/fonts/" + fonts[i].id + ".txt"}>
                      OFL
                    </a>
                    {[...css.matchAll(/url\("([^"]+)"\)/g)]
                      .filter((m) =>
                        m[1].startsWith("/fonts/" + fonts[i].id + "-"),
                      )
                      .map((m) => (
                        <a download key={m[1]} href={m[1]}>
                          {m[1].split("/").pop()}
                        </a>
                      ))}
                  </>
                )}
              </div>
            ))}
          </details>
          <div className="row">
            <button
              className="red"
              onClick={() => {
                result.current?.close();
                copy(css);
              }}
            >
              <Copy />
              {t("نسخ CSS", "Copy CSS")}
            </button>
            <button
              className="outline"
              onClick={() => saveFile("khatt-system.css", css, "text/css")}
            >
              <Download />
              CSS
            </button>
            <button
              className="outline"
              onClick={() =>
                saveFile(
                  "khatt-system.json",
                  JSON.stringify(c, null, 2),
                  "application/json",
                )
              }
            >
              <Download />
              JSON
            </button>
          </div>
        </dialog>
      </div>
    </>
  );
}
