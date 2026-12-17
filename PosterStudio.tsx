import { useEffect, useRef, useState, useMemo } from "react";
import { Download, Undo2, Scan } from "lucide-react";
import { fonts, type Spec } from "./domain";
import { loadShelf, missing } from "./library";
import { resolveRecipe } from "./recipes";
import { analyze, type Catalog } from "./coverage";
import { readMaps } from "./coverageMaps";
import { ready } from "./draw";
import { paint, fitScale, sizes, type Draft } from "./poster";
import "./poster.css";
import "./projects.css";
import Series from "./PosterSeries";
import PosterPack from "./PosterPack";
import PosterProjects from "./PosterProjects";
import { editorSystem, reviseWork, type Work } from "./projects";

export function newPoster(s: Spec, en: boolean): Work {
  return {
    source: "",
    system: editorSystem(s),
    sourceLabel: "",
    id: "",
    name: "",
    revision: "",
    dirty: false,
    scales: [100, 100, 100],
    title: s.text,
    body: en ? "The rhythm of Arabic letters" : "إِيقَاعُ الحُرُوفِ العَرَبِيَّةِ",
    signature: "KHATT   /   01",
    design: 0,
    format: 0,
    scale: 100,
  };
}
export default function PosterStudio({
  s,
  en,
  d,
  set,
  go,
  recover,
}: {
  s: Spec;
  en: boolean;
  d: Work;
  recover: () => void;
  set: (v: Work) => void;
  go: (n: number) => void;
}) {
  const t = (a: string, b: string) => (en ? b : a);
  const [shelf] = useState(() => {
    try {
      return loadShelf(localStorage).items;
    } catch {
      return null;
    }
  });
  const unavailable = missing(d.system);
  const activeSource = d.source
    ? shelf?.find((item) => item.id === d.source)?.config
    : editorSystem(s);
  const snapshot =
    d.source === "@snapshot" ||
    JSON.stringify(activeSource) !== JSON.stringify(d.system);
  const sourceFont = fonts.find((f) => f.id === d.system.recipe.parts[0].id);
  const shortId = (id: string) =>
    id.replace(/^khatt-([a-f0-9]{8})[a-f0-9]+\./, "$1.");
  const pair = useMemo(() => {
    try {
      return resolveRecipe(d.system.recipe).map((p) => ({
        ...p,
        size: (p.size * d.system.scale) / 100,
      }));
    } catch {
      return null;
    }
  }, [d.system, fonts.length]);
  const [reviewing, review] = useState(false);
  const [guide, guides] = useState(true),
    [undo, remember] = useState<number | null>(null),
    [retry, reload] = useState(0),
    [maps, store] = useState<Catalog>(),
    [failed, fail] = useState(false),
    [noFit, noRoom] = useState(false);
  const [rendered, render] = useState<{ draft: Draft; overflow: boolean[] }>();
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(
    () => readMaps(retry > 0, (r) => store(r.maps)),
    [retry, fonts.length],
  );
  useEffect(() => {
    let cancelled = false;
    fail(false);
    if (pair)
      Promise.all(pair.map(ready))
        .then(() => {
          if (cancelled) return;
          const overflow = sizes.map((_, format) =>
            paint(
              thumbs.current[format]!,
              { ...d, format, scale: d.scales[format] },
              pair,
            ),
          );
          const active = thumbs.current[d.format]!,
            large = ref.current!;
          large.width = active.width;
          large.height = active.height;
          large.getContext("2d")!.drawImage(active, 0, 0);
          render({ draft: d, overflow });
        })
        .catch(() => {
          if (!cancelled) fail(true);
        });
    return () => {
      cancelled = true;
    };
  }, [d, pair, retry]);
  const loaded = !!pair && rendered?.draft === d && !failed;
  const reports =
    pair && maps
      ? [d.title, d.body, d.signature].map((v, i) => {
          const p = pair[i ? 1 : 0];
          return analyze(v, p.font, p.w, maps);
        })
      : [];
  const lost = [
    ...new Set(
      reports.flatMap((r) =>
        r.kind === "ready" ? r.missing.map((m) => m.code) : [],
      ),
    ),
  ];
  const error = failed || reports.some((r) => r.kind === "unreadable");
  const patch = (v: Partial<Work>) => {
    remember(null);
    noRoom(false);
    set(reviseWork(d, v));
  };
  function fit() {
    if (!loaded) return;
    const value = fitScale(
      (scale) => !paint(ref.current!, { ...d, scale }, pair, true),
    );
    noRoom(value === null);
    if (value !== null && value !== d.scale) {
      remember(d.scale);
      set(reviseWork(d, { scale: value }));
    }
  }
  const [w, h] = sizes[d.format];
  const clipped = loaded && rendered.overflow[d.format];
  const returnToStatus = useRef(false);
  const status = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (returnToStatus.current && (loaded || error)) {
      returnToStatus.current = false;
      status.current?.focus({ preventScroll: true });
    }
  }, [loaded, error, d, noFit]);
  const editTitle = () =>
    document
      .querySelector<HTMLTextAreaElement>(".posterEdit textarea")
      ?.focus();
  const canExport =
    loaded &&
    maps &&
    !error &&
    !rendered.overflow[d.format] &&
    !!d.title.trim();
  function download() {
    if (!canExport) return;
    const a = document.createElement("a");
    a.download = "khatt-" + w + "x" + h + ".png";
    a.href = ref.current!.toDataURL("image/png");
    a.click();
  }
  const names = en ? ["Sweep", "Orbit", "Steps"] : ["انسياب", "مدار", "دَرَج"];
  const formats = en ? ["Square", "Story", "Wide"] : ["مربّع", "قصّة", "أفقي"];
  const actions = (
    <button
      className="red getPoster"
      aria-describedby="pngStatus"
      disabled={!canExport}
      onClick={download}
    >
      <Download />
      {t("تنزيل PNG", "Download PNG")}
    </button>
  );
  return (
    <section className="studio">
      <div className="studioHead">
        <h1>{t("استوديو الملصقات", "Poster studio")}</h1>
        <div className="projectTop">
          <bdi>
            {d.name || t("مسودة", "Draft")}
            {d.dirty ? t(" · غير محفوظة", " · Unsaved") : ""}
          </bdi>
          <button className="returnEditor" onClick={() => go(0)}>
            {t("العودة للمحرّر", "Back to editor")}
          </button>
          <PosterProjects
            en={en}
            d={d}
            set={(next) => {
              remember(null);
              noRoom(false);
              set(next);
            }}
          />
        </div>
      </div>
      <Series
        draft={d}
        en={en}
        pair={loaded && !error ? pair : null}
        maps={maps}
      />
      <div className="studioGrid">
        <div className="posterStage">
          <div className="posterTools">
            <label>
              <input
                type="checkbox"
                checked={guide}
                onChange={(e) => guides(e.target.checked)}
              />
              {t("الهوامش الآمنة", "Safe margins")}
            </label>
            <span className="activeSize">
              {formats[d.format]} ·{" "}
              <bdi dir="ltr">
                {w} × {h} px
              </bdi>
            </span>
          </div>
          <div className="posterMat">
            <div
              className={"posterSheet" + (guide ? " safe" : "")}
              style={{
                aspectRatio: w + "/" + h,
                width: "min(100%, calc(var(--height) * " + w / h + "))",
              }}
            >
              <canvas
                ref={ref}
                aria-label={d.title + " " + d.body + " " + d.signature}
                style={{ visibility: loaded ? "visible" : "hidden" }}
              />
              {!loaded && (
                <div>
                  {!pair ? (
                    <section className="relink">
                      <strong>
                        {t(
                          "أعِد استيراد الخط الأصلي",
                          "Reimport the original font",
                        )}
                      </strong>
                      <bdi dir="ltr" title={unavailable.join(", ")}>
                        {unavailable.map(shortId).join(", ")}
                      </bdi>
                      <button className="recoverPoster dark" onClick={recover}>
                        {t("إعادة ربط الخط", "Relink font")}
                      </button>
                    </section>
                  ) : failed ? (
                    t("تعذّر تحميل الخط", "Font load failed")
                  ) : (
                    t("جارٍ التحميل…", "Loading…")
                  )}
                </div>
              )}
            </div>
          </div>
          <div
            className="formats previewSizes"
            role="group"
            aria-label={t("اختيار المقاس", "Choose format")}
          >
            {formats.map((name, i) => {
              const clipped = loaded && rendered.overflow[i];
              const warning =
                !pair || error || clipped || lost.length > 0 || !d.title.trim();
              const status = !pair
                ? t("خط مفقود", "Font missing")
                : error
                  ? t("تعذّر الفحص", "Check failed")
                  : !loaded || !maps
                    ? "…"
                    : !d.title.trim()
                      ? t("بلا عنوان", "No title")
                      : [
                          clipped ? t("قص", "Clipped") : "",
                          lost.length ? t("نقص محارف", "Glyph gaps") : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || t("جاهز", "Ready");
              return (
                <button
                  key={i}
                  className={warning ? "attention" : ""}
                  aria-pressed={d.format === i}
                  onClick={() => patch({ format: i })}
                >
                  <span className="miniArt">
                    <canvas
                      aria-hidden="true"
                      ref={(el) => {
                        thumbs.current[i] = el;
                      }}
                      style={{
                        visibility: loaded ? "visible" : "hidden",
                        aspectRatio: sizes[i].join("/"),
                      }}
                    />
                  </span>
                  <span>
                    <b>
                      {name} <bdi>{d.scales[i]}%</bdi>
                    </b>
                    <small>{status}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="posterFoot">
            <div className="posterCheck">
              <div ref={status} id="pngStatus" role="status" tabIndex={-1}>
                {!pair ? (
                  <strong>
                    {t(
                      "اختر الملف المطابق أو غيّر مصدر الخطوط",
                      "Choose the matching file or change type source",
                    )}
                  </strong>
                ) : error ? (
                  <button
                    onClick={() => {
                      store(undefined);
                      render(undefined);
                      reload(retry + 1);
                    }}
                  >
                    {t("تعذّرت القراءة · إعادة المحاولة", "Read failed · Retry")}
                  </button>
                ) : !d.title.trim() ? (
                  <strong>
                    {t("العنوان مطلوب للتنزيل", "Title required for PNG")}
                  </strong>
                ) : !maps || !loaded ? (
                  t("جارٍ فحص الخط والمقاس…", "Checking font and fit…")
                ) : (
                  <>
                    {clipped && (
                      <strong>
                        {noFit
                          ? t(
                              "قص عند 30٪ · اختصر النص",
                              "Clipped at 30% · Shorten text",
                            )
                          : t(
                              "النص مقصوص · التنزيل معطّل",
                              "Clipped · PNG disabled",
                            )}
                      </strong>
                    )}
                    {!clipped && undo !== null && (
                      <b>
                        {formats[d.format]} ·{" "}
                        <bdi dir="ltr">
                          {undo}% → {d.scale}%
                        </bdi>{" "}
                      </b>
                    )}
                    {lost.length > 0 && (
                      <strong>
                        {t("محارف ناقصة", "Missing glyphs")}{" "}
                        <bdi dir="ltr">
                          {lost.slice(0, 4).join(" ")}
                          {lost.length > 4 ? " …" : ""}
                        </bdi>
                      </strong>
                    )}
                    {!lost.length &&
                      !clipped &&
                      t("جاهز للتنزيل", "Ready to download")}
                  </>
                )}
              </div>
              {pair &&
                !error &&
                (!d.title.trim() || (clipped && noFit) ? (
                  <button className="fixTitle" onClick={editTitle}>
                    {t("تحرير النص", "Edit text")}
                  </button>
                ) : loaded && maps && clipped ? (
                  <button
                    className="fitHere"
                    onClick={() => {
                      returnToStatus.current = true;
                      fit();
                    }}
                  >
                    <Scan />
                    {t("ضبط تلقائي", "Auto-fit")}
                  </button>
                ) : undo !== null && loaded ? (
                  <button
                    className="undoHere"
                    onClick={() => {
                      returnToStatus.current = true;
                      patch({ scale: undo });
                    }}
                  >
                    <Undo2 />
                    {t("تراجع", "Undo")}
                  </button>
                ) : null)}
            </div>
            <div className="packActions">
              {actions}
              <PosterPack
                draft={d}
                pair={pair}
                update={(v) => {
                  remember(null);
                  noRoom(false);
                  set(v);
                }}
                en={en}
                name={d.name}
                formats={formats}
                canvases={thumbs}
                available={!!pair}
                loaded={loaded}
                checked={!!maps}
                failed={error}
                title={!!d.title.trim()}
                clipped={rendered?.overflow ?? []}
                lost={lost}
                edit={(format, target) => {
                  review(true);
                  patch({ format });
                  requestAnimationFrame(() => {
                    const control = document.querySelector<HTMLElement>(
                      ".studio " + target,
                    );
                    control?.focus({ preventScroll: true });
                    control?.scrollIntoView({ block: "center" });
                  });
                }}
              />
            </div>
          </div>
        </div>
        <div className="posterEdit">
          <div className="postOptions">
            {names.map((name, i) => (
              <button
                key={i}
                aria-pressed={d.design === i}
                onClick={() => patch({ design: i })}
              >
                <i className={"motif m" + i} />
                {name}
              </button>
            ))}
          </div>
          <label>
            {t("مصدر الخطوط", "Type source")}
            <select
              value={snapshot ? "@snapshot" : d.source}
              onChange={(e) => {
                const source = e.target.value;
                const entry = shelf?.find((item) => item.id === source);
                patch({
                  source,
                  system: entry?.config ?? editorSystem(s),
                  sourceLabel: entry?.name ?? "",
                });
              }}
            >
              {snapshot && (
                <option disabled value="@snapshot">
                  {t("إعدادات المشروع", "Project settings")} ·{" "}
                  {d.sourceLabel ||
                    (sourceFont
                      ? en
                        ? sourceFont.en
                        : sourceFont.ar
                      : shortId(d.system.recipe.parts[0].id))}
                </option>
              )}
              <option value="">
                {t("من المحرّر", "Editor")} ·{" "}
                {en ? fonts[s.font].en : fonts[s.font].ar}
              </option>
              {shelf?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="posterLinks">
            <button onClick={() => patch({ title: s.text })}>
              {t("استخدم نص المحرّر", "Use editor text")}
            </button>
            <button onClick={() => go(6)}>
              {shelf === null
                ? t("تعذّرت قراءة المكتبة", "Library unavailable")
                : t("مكتبة الأنظمة", "System library")}
            </button>
          </div>
          {(["title", "body", "signature"] as const).map((key, i) => (
            <label key={key}>
              {
                [
                  t("العنوان", "Title"),
                  t("المتن", "Body"),
                  t("التوقيع · اختياري", "Signature · optional"),
                ][i]
              }
              <textarea
                rows={1}
                dir="auto"
                maxLength={i === 2 ? 90 : 300}
                value={d[key]}
                onChange={(e) => patch({ [key]: e.target.value })}
              />
            </label>
          ))}
          <label className="postScale">
            <span>
              {t("مقياس النص", "Text scale")} · {formats[d.format]}{" "}
              <bdi>{d.scale}%</bdi>
            </span>
            <input
              type="range"
              min="30"
              max="150"
              value={d.scale}
              onChange={(e) => patch({ scale: +e.target.value })}
            />
          </label>
          <div className="postOptions">
            <button
              className="dark"
              disabled={!loaded || !d.title.trim()}
              onClick={fit}
            >
              <Scan />
              {t("ضبط تلقائي", "Auto-fit")}
            </button>
            <button
              disabled={undo === null}
              onClick={() => undo !== null && patch({ scale: undo })}
            >
              <Undo2 />
              {t("تراجع", "Undo")}
            </button>
          </div>
          {reviewing && (
            <button
              className="returnPack"
              onClick={() =>
                document
                  .querySelector<HTMLButtonElement>(".studio .packTrigger")
                  ?.click()
              }
            >
              {t("العودة إلى الحزمة", "Return to pack")}
            </button>
          )}
          {noFit && (
            <p role="alert">
              {t("اختصر النص حتى يتّسع", "Shorten the text to fit")}
            </p>
          )}
          <small>
            {t(
              "النص مشترك والمقياس مستقل. الحفظ يدوي. لا تظهر الهوامش في الصورة. قد يستخدم المتصفح خطًا بديلًا للمحارف الناقصة.",
              "Shared text, independent scales. Save manually. Guides are hidden in PNG. Missing glyphs may use a fallback font.",
            )}
          </small>
        </div>
      </div>
    </section>
  );
}
