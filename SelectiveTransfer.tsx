import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  AlertTriangle,
  Copy,
} from "lucide-react";
import { fonts, isolate } from "./domain";
import { missing } from "./library";
import { independentName, safeTitle } from "./transfer";
import {
  combine,
  differences,
  textFields,
  scaleFields,
  type Choice,
} from "./selective";
import { coverageFor, posterPair } from "./comparison";
import { readMaps } from "./coverageMaps";
import type { Catalog } from "./coverage";
import { ready } from "./draw";
import { paint, sizes } from "./poster";
import type { Project } from "./projects";
import "./selective.css";

type Props = {
  p: Project;
  d: Project;
  en: boolean;
  names: string[];
  error: string;
  cancel: () => void;
  back: () => void;
  save: (name: string, p: Project) => void;
};
type Report = {
  project: Project;
  index: number;
  clips: boolean[];
  failed?: boolean;
};
function useProof(project: Project, index: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [report, set] = useState<Report>();
  const unavailable = missing(project.system).length > 0;
  useEffect(() => {
    if (unavailable) return;
    let stopped = false;
    async function draw() {
      const pair = posterPair(project);
      await Promise.all(pair.map(ready));
      if (stopped) return;
      const clips = sizes.map((_, i) =>
        paint(
          canvas.current!,
          { ...project, format: i, scale: project.scales[i], source: "" },
          pair,
          index !== i,
        ),
      );
      set({ project, index, clips });
    }
    draw().catch(() => {
      if (!stopped) set({ project, index, clips: [], failed: true });
    });
    return () => {
      stopped = true;
    };
  }, [project, index, unavailable]);
  const active =
    report?.project === project && report.index === index ? report : undefined;
  return {
    canvas,
    unavailable,
    clips: active?.clips,
    failed: active?.failed,
    loaded: !unavailable && !!active && !active.failed,
  };
}
export default function SelectiveTransfer({
  p,
  d,
  en: initialEn,
  names,
  error,
  cancel,
  back,
  save,
}: Props) {
  const [expanded, expand] = useState(false);
  const [en, language] = useState(initialEn);
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const options = useMemo(() => differences(d, p), [d, p]);
  const [selection, select] = useState<Choice[]>([]),
    [index, show] = useState(d.format);
  const [name, rename] = useState(
    independentName(p.name + (initialEn ? " · Edit" : " · تعديل"), names),
  );
  const [maps, store] = useState<Catalog>();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    return readMaps(false, (r) => store(r.maps));
  }, []);
  const result = useMemo(() => combine(d, p, selection), [d, p, selection]);
  const before = useProof(d, index),
    after = useProof(result, index);
  const title = independentName(name, names);
  const labels: Record<Choice, string> = {
    title: t("العنوان", "Title"),
    body: t("المتن", "Body"),
    signature: t("التوقيع", "Signature"),
    type: t("النمط الطباعي", "Typography"),
    design: t("القالب", "Design"),
    square: t("مربّع", "Square"),
    story: t("قصّة", "Story"),
    wide: t("أفقي", "Wide"),
  };
  const designs = en ? ["Sweep", "Orbit", "Steps"] : ["انسياب", "مدار", "دَرَج"];
  const face = (x: Project) =>
    x.system.recipe.parts
      .map((a) => {
        const f = fonts.find((f) => f.id === a.id);
        return (f ? (en ? f.en : f.ar) : a.id.slice(6, 14)) + " " + a.w;
      })
      .join(" / ");
  const change = (key: Choice) => {
    select(
      selection.includes(key)
        ? selection.filter((k) => k !== key)
        : [...selection, key],
    );
    const format = scaleFields.findIndex((k) => key === k);
    if (format >= 0) show(format);
  };
  const option = (key: Choice, value: string) => (
    <label key={key} className="pickRow" data-on={selection.includes(key)}>
      <input
        type="checkbox"
        value={key}
        checked={selection.includes(key)}
        onChange={() => change(key)}
      />
      <span>{labels[key]}</span>
      <bdi
        dir={scaleFields.some((k) => k === key) ? "ltr" : "auto"}
        title={value}
      >
        {isolate(value) || t("فارغ", "Empty")}
      </bdi>
    </label>
  );
  const Arrow = en ? ArrowLeft : ArrowRight;
  const sourceMissing = missing(p.system);
  const gap = (x: Project) => {
    if (!maps || missing(x.system).length) return;
    try {
      return coverageFor(x, maps);
    } catch {
      return null;
    }
  };
  const gaps = [gap(d), gap(result)];
  const guard = !selection.length || !safeTitle(name) || !after.loaded || !maps;
  return (
    <section
      className="selectSheet"
      dir={en ? "ltr" : "rtl"}
      lang={en ? "en" : "ar"}
    >
      <div className="selectTop">
        <button className="selectBack" ref={first} onClick={back}>
          <Arrow />
          {t("المراجعة", "Review")}
        </button>
        <h2 id="selectHeading">{t("نقل التعديلات", "Transfer changes")}</h2>
        <button className="selectLang" onClick={() => language(!en)}>
          {en ? "عربي" : "EN"}
        </button>
      </div>
      <div className="selectBody">
        <section className="editProof">
          <div className="selectTabs">
            {scaleFields.map((key, i) => (
              <button
                key={key}
                aria-pressed={index === i}
                onClick={() => show(i)}
              >
                {labels[key]}
                {after.clips?.[i] && (
                  <AlertTriangle aria-label={t("قص", "Clipped")} />
                )}
              </button>
            ))}
          </div>
          <div className="editPair">
            {[before, after].map((side, i) => {
              const x = i ? result : d,
                issues = gaps[i];
              return (
                <div className="editSide" key={i}>
                  <div className="editCanvas">
                    <canvas
                      ref={side.canvas}
                      aria-label={i ? t("بعد", "After") : t("قبل", "Before")}
                      style={{ visibility: side.loaded ? "visible" : "hidden" }}
                    />
                    {!side.loaded && (
                      <span>
                        {side.unavailable
                          ? t("خط مفقود", "Missing font")
                          : side.failed
                            ? t("فشل الرسم", "Render failed")
                            : t("تحميل…", "Loading…")}
                      </span>
                    )}
                  </div>
                  <div className="editTag">
                    <b>{i ? t("بعد", "After") : t("قبل", "Before")}</b>
                    <bdi>{x.scales[index]}%</bdi>
                  </div>
                  <div
                    className="editHealth"
                    data-warning={
                      !!issues?.length ||
                      side.clips?.[index] ||
                      issues === null ||
                      !x.title.trim()
                    }
                  >
                    {side.loaded && (
                      <>
                        {!x.title.trim()
                          ? t("عنوان فارغ", "Empty title")
                          : side.clips?.[index]
                            ? t("خطر القص", "Clipped")
                            : t("دون قص", "Fits")}{" "}
                        ·{" "}
                        {issues === null
                          ? t("تعذّر الفحص", "Check failed")
                          : !issues
                            ? "…"
                            : issues.length
                              ? t("محارف ناقصة", "Glyph gaps")
                              : t("تغطية كاملة", "Covered")}
                        {!!issues?.length && (
                          <small dir="ltr">
                            {issues.slice(0, 5).join(" · ")}
                            {issues.length > 5 ? " …" : ""}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="editSummary" role="status">
            {after.unavailable
              ? t(
                  "ألغِ نقل النمط أو أعد ربط الخط قبل الحفظ.",
                  "Deselect typography or relink the font before saving.",
                )
              : after.clips?.some(Boolean)
                ? t(
                    "راجع القص قبل تصدير الصور",
                    "Check clipping before image export",
                  ) +
                  " · " +
                  scaleFields
                    .filter((_, i) => after.clips?.[i])
                    .map((k) => labels[k])
                    .join(en ? ", " : "، ")
                : !options.length
                  ? t("النسختان متطابقتان.", "The versions match.")
                  : t(
                      "تُحفظ نسخة مستقلة وتبقى مسودتك مفتوحة.",
                      "A separate copy will be saved. Your draft stays open.",
                    )}
          </p>
        </section>
        <section className="pickPanel" data-expanded={expanded}>
          <div className="pickHead">
            <b>
              {t("من الملف", "From file")} · {selection.length}/{options.length}
            </b>
            <button
              disabled={!options.length}
              onClick={() =>
                select(selection.length === options.length ? [] : options)
              }
            >
              {selection.length === options.length
                ? t("مسح الكل", "Clear all")
                : t("اختيار الكل", "Select all")}
            </button>
          </div>
          <small className="pickSource">
            {t("الفروق فقط", "Differences only")} ·{" "}
            <bdi>{safeTitle(p.name)}</bdi>
          </small>
          {options.length > 0 && (
            <button
              className="pickExpand"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded
                ? t("اختصار القيم", "Collapse values")
                : t("عرض القيم كاملة", "Show full values")}
            </button>
          )}
          {textFields
            .filter((k) => options.includes(k))
            .map((k) => option(k, p[k]))}
          {options.includes("type") && option("type", face(p))}
          {options.includes("design") && option("design", designs[p.design])}
          {!!sourceMissing.length && (
            <p className="sourceWarn">
              {t(
                "الملف يفتقد خطًا. يمكنك نقل النص وحده.",
                "The file needs a font. You can still transfer text.",
              )}
            </p>
          )}
          {scaleFields.some((k) => options.includes(k)) && (
            <h3>{t("مقاييس النص", "Text scales")}</h3>
          )}
          {scaleFields.map(
            (key, i) =>
              options.includes(key) &&
              option(key, d.scales[i] + "% → " + p.scales[i] + "%"),
          )}
        </section>
      </div>
      <div className="selectFoot">
        <label>
          {t("اسم النسخة", "Copy name")}
          <input
            maxLength={64}
            dir="auto"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <button
          className="red saveSelected"
          disabled={guard}
          onClick={() => save(title, result)}
        >
          <Copy />
          {t("حفظ نسخة", "Save copy")}
        </button>
        <button className="dropSelected" onClick={cancel}>
          {t("إلغاء", "Cancel")}
        </button>
        {!safeTitle(name) ? (
          <small role="alert">
            {t("أدخل اسمًا صالحًا", "Enter a valid name")}
          </small>
        ) : (
          name !== title && (
            <small>
              {t("ستُحفظ باسم", "Will be saved as")}{" "}
              <bdi dir="auto">{title}</bdi>
            </small>
          )
        )}
        {error && <div role="alert">{error}</div>}
      </div>
    </section>
  );
}
