import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Pencil, Undo2 } from "lucide-react";
import { family, fonts, type Spec } from "./domain";
import { loadFaces } from "./WrapProof";
import { mapKey, type GlyphMap } from "./coverage";
import { readMaps } from "./coverageMaps";
import {
  fontSize,
  lineRange,
  maxLength,
  maxRows,
  measureLabel,
  padding,
  parseLines,
  problem,
  widths,
  type Measurement,
} from "./batch";
import "./batch.css";

const draftKey = "khatt-button-proof-v1";
const sample = [
  "تأكيد",
  "إضافة إلى السلّة",
  "احفظ التغييرات وتابع",
  "إشعارات الطلبات خلال ٢٤ ساعة",
  "حَمِّل الملف PDF",
].join("\n");
let memory: string | undefined;
function restore() {
  if (memory !== undefined) return memory;
  try {
    return sessionStorage.getItem(draftKey) ?? sample;
  } catch {
    return sample;
  }
}

type Props = {
  body: Spec;
  en: boolean;
  ready: boolean;
  failed: boolean;
  revision: number;
  modified: boolean;
};
export default function BatchProof({
  body,
  en,
  ready,
  failed,
  revision,
  modified,
}: Props) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const [raw, setRaw] = useState(restore);
  const [undo, setUndo] = useState<string>();
  const firstEdit = useRef(true);
  const [volatile, setVolatile] = useState(false);
  const [only, setOnly] = useState(false);
  const [retry, setRetry] = useState(0);
  const [coverage, setCoverage] = useState<GlyphMap | null>();
  const [exportError, setExportError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    ruler = useRef<HTMLDivElement>(null);
  const [measures, setMeasures] = useState(new Map<string, Measurement>());
  const lastRead = useRef<{
    glyphs: GlyphMap;
    dir: string;
    values: Map<string, Measurement>;
  } | null>(null);
  const { rows, issue } = useMemo(() => parseLines(raw), [raw]);
  const unique = useMemo(
    () => Array.from(new Set(rows.map((r) => r.text))),
    [rows],
  );
  const font = fonts[body.font],
    key = mapKey(body.font, body.w);
  const style = {
    fontFamily: family(body.font),
    fontSize,
    fontWeight: body.w,
    lineHeight: body.line,
  };
  const active = ready && !!rows.length;
  useEffect(() => {
    if (!active) return;
    let live = true;
    let cancel: (() => void) | undefined;
    setCoverage(undefined);
    loadFaces({ ...body, size: fontSize })
      .then(() => {
        if (live)
          cancel = readMaps(
            retry > 0,
            ({ maps }) => {
              if (live) setCoverage(maps.get(key) ?? null);
            },
            key,
          );
      })
      .catch(() => {
        if (live) setCoverage(null);
      });
    return () => {
      live = false;
      cancel?.();
    };
  }, [active, key, retry]);
  // Group DOM reads in one layout pass. Each distinct label needs just one width.
  useLayoutEffect(() => {
    if (!active || !coverage || !ruler.current) {
      lastRead.current = null;
      setMeasures(new Map());
      return;
    }
    const nodes = ruler.current.children;
    const previous = lastRead.current;
    const reusable =
      previous?.glyphs === coverage && previous.dir === body.dir
        ? previous.values
        : null;
    const values = new Map(
      unique.map((text, i) => [
        text,
        reusable?.get(text) ??
          measureLabel(
            text,
            coverage,
            () => nodes[i].getBoundingClientRect().width,
          ),
      ]),
    );
    lastRead.current = { glyphs: coverage, dir: body.dir, values };
    setMeasures(values);
  }, [active, coverage, unique, body.dir, body.line]);
  const checked =
    active && !!coverage && unique.every((text) => measures.has(text));
  const problems = checked
    ? rows.filter((r) => problem(measures.get(r.text)!))
    : [];
  const visible = only ? problems : rows;
  function change(next: string) {
    setRaw(next);
    memory = next;
    setExportError(false);
    try {
      sessionStorage.setItem(draftKey, next);
      setVolatile(false);
    } catch {
      setVolatile(true);
    }
  }
  function edit(index: number) {
    const el = input.current!;
    const [start, end] = lineRange(raw, index);
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    el.scrollTop = Math.max(
      0,
      (index - 1) * parseFloat(getComputedStyle(el).lineHeight),
    );
    el.scrollIntoView({ block: "nearest" });
  }
  function download() {
    if (!checked) return;
    const report = {
      version: 1,
      guide: { revision, modified },
      button: {
        family: font.en,
        weight: body.w,
        fontSize,
        paddingInline: padding,
        widths,
        direction: body.dir,
      },
      unit: "px",
      rows: rows.map(({ text, index }) => {
        const result = measures.get(text)!;
        return {
          line: index + 1,
          text,
          status: !result.overflows
            ? "unmeasurable"
            : problem(result)
              ? "overflow"
              : "fits",
          textWidth: result.width,
          missing: result.missing,
          overflow:
            result.overflows?.map((excess, i) => ({
              width: widths[i],
              excess,
            })) ?? null,
        };
      }),
    };
    try {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json;charset=utf-8",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "khatt-buttons.json";
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      a.click();
      setExportError(false);
    } catch {
      setExportError(true);
    }
  }
  const status = failed
    ? t(
        "تعذّر تحميل الخط. أعد المحاولة أعلاه.",
        "Font unavailable. Retry above.",
      )
    : issue === "count"
      ? t("الحد ٤٠ عبارة. قلّل عدد الأسطر.", "Use up to 40 labels.")
      : issue === "length"
        ? t(
            "تجاوزت عبارة ١٠٠ حرف. اختصرها للفحص.",
            "Shorten labels over 100 characters.",
          )
        : !rows.length
          ? t(
              "أدخل عبارة واحدة على الأقل لبدء الفحص.",
              "Enter a label to begin.",
            )
          : coverage === null
            ? t("تعذّر التحقق من محارف الخط.", "Could not verify font coverage.")
            : !checked
              ? t("جارٍ التحقق من الخط والقياس…", "Verifying and measuring…")
              : "";
  return (
    <section className="batchLab">
      <div className="batchHead">
        <h1>{t("فحص نصوص الأزرار", "Button label proof")}</h1>
        <button
          className="dark batchExport"
          disabled={!checked}
          onClick={download}
        >
          <Download size={18} />
          {t("تقرير الكل", "Export all")} · JSON
        </button>
      </div>
      {exportError && (
        <p role="alert">
          {t(
            "تعذّر إنشاء التقرير. أعد المحاولة.",
            "Could not create report. Try again.",
          )}
        </p>
      )}
      <div className="batchDesk">
        <div className="batchInputs">
          <div className="batchTools">
            <label htmlFor="batchText">
              {t("عبارة في كل سطر", "One label per line")}
            </label>
            <button
              disabled={undo === undefined}
              onClick={() => {
                if (undo !== undefined) {
                  change(undo);
                  setUndo(undefined);
                }
              }}
            >
              <Undo2 size={16} />
              {t("تراجع", "Undo")}
            </button>
          </div>
          <textarea
            ref={input}
            id="batchText"
            dir="auto"
            rows={6}
            value={raw}
            onChange={(e) => {
              if (firstEdit.current) {
                setUndo(raw);
                firstEdit.current = false;
              }
              change(e.target.value);
            }}
            onFocus={() => {
              firstEdit.current = true;
            }}
            aria-describedby="batchLimit"
            aria-invalid={!!issue}
          />
          <small id="batchLimit">
            {t(
              "حتى ٤٠ عبارة، ١٠٠ حرف لكل عبارة.",
              "Up to 40 labels, 100 characters each.",
            )}{" "}
            {volatile
              ? t(
                  "المسودة مؤقتة حتى التحديث.",
                  "Draft retained until reload only.",
                )
              : t("المسودة لهذا التبويب فقط.", "Draft stays in this tab.")}
          </small>
          <div className="batchSpec">
            <bdi>{en ? font.en : font.ar}</bdi>
            <bdi dir="ltr">
              {body.w} · {fontSize} px
            </bdi>
          </div>
          <small>
            {t(
              "زر بسطر واحد وحشوة ١٦ بكسل لكل جانب. الزيادة بالأحمر هي العرض الإضافي المطلوب.",
              "Single line with 16 px padding per side. Red values show the extra width needed.",
            )}
          </small>
        </div>
        <div
          className="batchResults"
          data-testid="batch-results"
          data-state={
            checked
              ? "ready"
              : issue || coverage === null || failed
                ? "error"
                : !rows.length
                  ? "empty"
                  : "pending"
          }
        >
          <div className="batchTools">
            <strong aria-live="polite">
              {checked ? t("تحتاج مراجعة", "Needs review") + " · " : ""}
              {checked && (
                <bdi dir="ltr">
                  {problems.length} / {rows.length}
                </bdi>
              )}
            </strong>
            <button
              disabled={!checked}
              aria-pressed={only}
              onClick={() => setOnly(!only)}
              className="batchProblems"
            >
              {t("المشاكل فقط", "Issues only")}
            </button>
          </div>
          {status ? (
            <div className="batchNotice" role="status">
              {status}
              {active && coverage === null && (
                <button
                  className="outline"
                  onClick={() => setRetry((n) => n + 1)}
                >
                  {t("إعادة المحاولة", "Retry")}
                </button>
              )}
            </div>
          ) : !visible.length ? (
            <div className="batchNotice" role="status">
              {t(
                "كل العبارات تتّسع. ألغِ التصفية لعرضها.",
                "All labels fit. Clear the filter to see them.",
              )}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("النص", "Label")}</th>
                  {widths.map((w) => (
                    <th key={w} scope="col">
                      <bdi dir="ltr">{w} px</bdi>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ text, index }) => {
                  const result = measures.get(text)!;
                  return (
                    <tr data-line={index + 1} key={index}>
                      <th scope="row">
                        <button
                          className="batchEdit"
                          onClick={() => edit(index)}
                          aria-label={
                            t("تعديل السطر ", "Edit line ") +
                            (index + 1) +
                            " " +
                            text
                          }
                        >
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <bdi
                            style={result.overflows ? style : undefined}
                            dir={body.dir}
                          >
                            {text}
                          </bdi>
                          <Pencil size={15} />
                        </button>
                      </th>
                      {result.overflows ? (
                        result.overflows.map((extra, i) => (
                          <td
                            key={i}
                            data-excess={extra}
                            className={extra ? "over" : "fit"}
                          >
                            <span
                              className="batchMock"
                              aria-hidden="true"
                              dir={body.dir}
                              style={{
                                ...style,
                                width: widths[i],
                                paddingInline: padding,
                              }}
                            >
                              <span>{text}</span>
                            </span>
                            <span className="batchVerdict">
                              {extra ? (
                                <bdi dir="ltr">+{extra} px</bdi>
                              ) : (
                                <>
                                  <Check size={15} />
                                  {t("يتّسع", "Fits")}
                                </>
                              )}
                            </span>
                          </td>
                        ))
                      ) : (
                        <td colSpan={3} className="batchMissing">
                          {result.missing.length
                            ? t("محارف غير مدعومة", "Missing glyphs")
                            : t("تعذّر القياس", "Cannot measure")}{" "}
                          <bdi dir="ltr">{result.missing.join(" · ")}</bdi>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <div
        ref={ruler}
        className="batchRuler"
        aria-hidden="true"
        dir={body.dir}
        style={style}
      >
        {active &&
          coverage &&
          unique.map((text) => <span key={text}>{text}</span>)}
      </div>
    </section>
  );
}
