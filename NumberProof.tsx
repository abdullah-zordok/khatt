import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, Save } from "lucide-react";
import { family, fonts, type Spec } from "./domain";
import { loadFaces } from "./WrapProof";
import { mapKey, frequencies, type GlyphMap } from "./coverage";
import { readMaps } from "./coverageMaps";
import {
  example,
  layout,
  parseDraft,
  parseValues,
  parts,
  scripts,
  tabularTest,
  type Draft,
} from "./numbers";
import "./numbers.css";

const key = "khatt-number-proof-v1";
type Snapshot = {
  draft: Draft;
  origin: string | null;
  dirty: boolean;
  error?: boolean;
};
let memory: Snapshot | undefined;
function restore(): Snapshot {
  try {
    const origin = localStorage.getItem(key);
    return { draft: parseDraft(origin), origin, dirty: false };
  } catch {
    return { draft: example, origin: null, dirty: false, error: true };
  }
}
type Metrics = {
  normal: number[];
  on: number[];
  test: ReturnType<typeof tabularTest>;
  rows: { text: string[]; missing: string[]; size: [number, number] | null }[];
};
const settings = (on: boolean) => (on ? '"tnum" 1' : "normal");
function measure(
  el: HTMLElement,
  strings: string[],
  glyphs: GlyphMap,
  tabular: boolean,
): Metrics[] {
  const canTest = CSS.supports("font-feature-settings", settings(true));
  const missing = (text: string) =>
    frequencies(text)
      .filter((c) => !glyphs.has(c.point))
      .map((c) => c.code);
  // One DOM layout for both scripts and both feature settings. No reads on resize.
  const nodes = new Map<string, HTMLSpanElement>();
  const probe = (s: string, on: boolean) => {
    const k = Number(on) + s;
    if (!nodes.has(k)) {
      const node = document.createElement("span");
      node.style.fontFeatureSettings = settings(on);
      node.textContent = s;
      el.append(node);
      nodes.set(k, node);
    }
    return () => nodes.get(k)!.getBoundingClientRect().width;
  };
  el.replaceChildren();
  const pending = scripts.map((digits, i) => {
    const samples = (on: boolean) =>
      !canTest || missing(digits).length
        ? []
        : [...digits].map((d) => probe(d.repeat(8), on));
    const base = samples(false),
      toggle = samples(true);
    const cells = strings.map((s) => {
      const text = parts(s, i),
        absent = missing(text.join(""));
      return {
        text,
        absent,
        read: absent.length ? null : text.map((v) => probe(v, tabular)),
      };
    });
    return (): Metrics => {
      const normal = base.map((fn) => fn() / 8),
        on = toggle.map((fn) => fn() / 8);
      return {
        normal,
        on,
        test: tabularTest(normal, on),
        rows: cells.map(({ text, absent, read }) => {
          const size = read?.map((fn) => fn()) as [number, number] | undefined;
          return {
            text,
            missing: absent,
            size:
              size && size[0] > 0 && (!text[1] || size[1] > 0) ? size : null,
          };
        }),
      };
    };
  });
  const result = pending.map((read) => read());
  el.replaceChildren();
  return result;
}

export default function NumberProof({
  body,
  en,
  ready,
  failed,
  revision,
  modified,
}: {
  body: Spec;
  en: boolean;
  ready: boolean;
  failed: boolean;
  revision: number;
  modified: boolean;
}) {
  const t = (a: string, b: string) => (en ? b : a);
  const [snapshot, setSnapshot] = useState(() => memory ?? restore());
  const { draft, dirty, origin } = snapshot;
  const { width, raw, tabular } = draft;
  const [status, message] = useState("");
  const [retry, again] = useState(0);
  const [glyphs, coverage] = useState<GlyphMap | null>();
  // A shorter edit can remove rows before the next layout effect runs.
  // Only render measurements that belong to the current draft.
  const [metrics, setMetrics] = useState<{
    raw: string;
    tabular: boolean;
    measures: Metrics[];
  }>();
  const ruler = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const { rows, error } = useMemo(() => parseValues(raw), [raw]);
  const font = fonts[body.font];
  const fontStyle = {
    fontFamily: family(body.font),
    fontSize: body.size,
    fontWeight: body.w,
    fontKerning: "none" as const,
  };
  const fontKey = mapKey(body.font, body.w);
  useEffect(() => {
    if (!ready) return;
    let active = true,
      cancel: (() => void) | undefined;
    coverage(undefined);
    loadFaces(body)
      .then(() => {
        if (active)
          cancel = readMaps(
            retry > 0,
            ({ maps }) => {
              if (active) coverage(maps.get(fontKey) ?? null);
            },
            fontKey,
          );
      })
      .catch(() => {
        if (active) coverage(null);
      });
    return () => {
      active = false;
      cancel?.();
    };
  }, [ready, fontKey, retry]);
  useLayoutEffect(() => {
    if (ready && glyphs && rows.length && ruler.current) {
      setMetrics({
        raw,
        tabular,
        measures: measure(
          ruler.current,
          rows.map((r) => r.canonical),
          glyphs,
          tabular,
        ),
      });
    } else setMetrics(undefined);
  }, [glyphs, ready, rows, tabular, body.size]);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    function check() {
      try {
        setConflict(localStorage.getItem(key) !== origin);
      } catch {
        message("failed");
      }
    }
    check();
    window.addEventListener("storage", check);
    return () => window.removeEventListener("storage", check);
  }, [origin]);
  function edit(change: Partial<Draft>) {
    memory = { ...snapshot, draft: { ...draft, ...change }, dirty: true };
    setSnapshot(memory);
    message("");
  }
  function save() {
    try {
      if (localStorage.getItem(key) !== origin) {
        setConflict(true);
        return;
      }
      const next = JSON.stringify({ v: 1, ...draft });
      localStorage.setItem(key, next);
      memory = undefined;
      setSnapshot({ draft, origin: next, dirty: false });
      message("saved");
    } catch {
      message("failed");
    }
  }
  function reload() {
    const next = restore();
    if (next.error) {
      message("failed");
      return;
    }
    memory = undefined;
    setSnapshot(next);
    setConflict(false);
    message("");
  }
  const results =
    ready && glyphs && metrics?.raw === raw && metrics.tabular === tabular
      ? metrics.measures.map((m) => ({
          ...m,
          ...layout(
            width,
            m.rows.map((r) => r.size),
          ),
        }))
      : null;
  function download() {
    try {
      const link = document.createElement("a");
      const data = {
        version: 1,
        guide: {
          revision,
          modified,
          font: font.en,
          weight: body.w,
          size: body.size,
        },
        width,
        tabular,
        values: rows,
        arabic: results?.[0],
        latin: results?.[1],
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      link.href = url;
      link.download = "khatt-numbers.json";
      link.click();
      requestAnimationFrame(() => URL.revokeObjectURL(url));
      message("");
    } catch {
      message("export");
    }
  }
  const outcome = {
    unavailable: t("تعذّر اختبار الأرقام العشرة", "Ten-digit test unavailable"),
    unequal: t("بقيت العروض متفاوتة", "Widths still vary"),
    changed: t("أصبحت الأرقام متساوية العرض", "Equal widths with tnum"),
    unchanged: t(
      "متساوية أصلًا · لا أثر ظاهر",
      "Already equal · no visible change",
    ),
  };
  const state =
    error || failed || glyphs === null
      ? "error"
      : !rows.length
        ? "empty"
        : results
          ? "ready"
          : "pending";
  return (
    <section
      className="numberProof"
      data-testid="number-proof"
      data-state={state}
    >
      <div className="numTitle">
        <div>
          <h1>{t("محاذاة الأرقام", "Number alignment")}</h1>
          <p>
            {t("خط المتن", "Body font")} · <bdi>{en ? font.en : font.ar}</bdi> ·{" "}
            <bdi dir="ltr">
              {body.w} / {body.size} px
            </bdi>
          </p>
        </div>
        <button
          className="dark numExport"
          onClick={download}
          disabled={!results}
        >
          <Download />
          {t("تقرير JSON", "JSON report")}
        </button>
      </div>
      <div className="numWorkspace">
        <div className="numTools">
          <label htmlFor="numberValues">
            {t("القيم · رقم في كل سطر", "Values · one per line")}
          </label>
          <textarea
            ref={input}
            dir="ltr"
            id="numberValues"
            rows={5}
            value={raw}
            aria-invalid={!!error}
            spellCheck={false}
            onChange={(e) => edit({ raw: e.target.value })}
          />
          <small>
            {t("حتى ٢٤ قيمة، مثل ١٬٢٣٤٫٥٠", "Up to 24 values, e.g. 1,234.50")}
          </small>
          <label className="numWidth">
            <span>
              {t("عرض العمود", "Column width")} <bdi dir="ltr">{width} px</bdi>
            </span>
            <input
              id="numberWidth"
              type="range"
              min="80"
              max="248"
              step="1"
              value={width}
              onChange={(e) => edit({ width: +e.target.value })}
            />
          </label>
          <label className="numToggle">
            <input
              type="checkbox"
              checked={tabular}
              onChange={(e) => edit({ tabular: e.target.checked })}
            />
            {t("عرض موحّد", "Tabular digits")} <bdi>tnum</bdi>
          </label>
          <button
            className="outline numSave"
            disabled={!dirty || !!error || conflict || snapshot.error}
            onClick={save}
          >
            <Save />
            {t("حفظ محلي", "Save locally")}
          </button>
          {conflict ? (
            <div role="alert">
              {t(
                "تغيّرت المسودة في تبويب آخر. فتحها يستبدل تعديلاتك.",
                "Draft changed in another tab. Opening it replaces your edits.",
              )}
              <button className="outline numLatest" onClick={reload}>
                {t("فتح الأحدث", "Open latest")}
              </button>
            </div>
          ) : snapshot.error || status === "failed" ? (
            <p role="alert">
              {t(
                "تعذّر حفظ المسودة أو قراءتها. بقيت تعديلاتك في الذاكرة.",
                "Storage unavailable or invalid. Edits remain in memory.",
              )}
            </p>
          ) : (
            <small role="status">
              {status === "saved"
                ? t("حُفظت على هذا الجهاز", "Saved on this device")
                : dirty
                  ? t("تعديلات غير محفوظة", "Unsaved edits")
                  : origin
                    ? t("مسودة محلية", "Local draft")
                    : t("قيم تجريبية", "Sample values")}
            </small>
          )}
        </div>
        <div className="numOutput">
          <div
            ref={ruler}
            dir="ltr"
            className="numRuler"
            style={fontStyle}
            aria-hidden="true"
          />
          {status === "export" && (
            <p role="alert">{t("تعذّر تنزيل التقرير", "Download failed")}</p>
          )}
          {error ? (
            <p role="alert">
              {error === "limit"
                ? t(
                    "الحد ٢٤ قيمة و٢٠٤٨ محرفًا.",
                    "Use up to 24 values and 2048 characters.",
                  )
                : t("راجع السطر ", "Check line ") +
                  error +
                  t(
                    " · أدخل رقمًا فقط حتى ٣٢ محرفًا. استخدم نقطة أو ٫ للعشريّات.",
                    " · Enter a number up to 32 characters. Use . or ٫ for decimals.",
                  )}
            </p>
          ) : !rows.length ? (
            <p role="status">
              {t("أدخل قيمة لبدء الفحص.", "Enter a value to start.")}
            </p>
          ) : failed ? null : glyphs === null ? (
            <div role="alert">
              {t("تعذّرت قراءة بيانات الخط.", "Font data unavailable.")}
              <button className="outline" onClick={() => again(retry + 1)}>
                {t("إعادة المحاولة", "Retry")}
              </button>
            </div>
          ) : !results ? (
            <p role="status">
              {t("فحص محارف الخط…", "Checking font coverage…")}
            </p>
          ) : (
            <>
              <div
                className="numLedgers"
                style={{
                  gridTemplateColumns:
                    "repeat(auto-fit,minmax(min(100%," +
                    (width + 46) +
                    "px),1fr))",
                }}
              >
                {results.map((m, i) => (
                  <article key={i} data-digits={i ? "latin" : "arabic"}>
                    <h2>
                      {i ? t("لاتينية", "Latin") : t("عربية", "Arabic")}{" "}
                      <bdi dir="ltr">{scripts[i].slice(0, 3)}</bdi>
                    </h2>
                    <div className="numRows">
                      {m.rows.map((r, j) => {
                        const extra = m.excess[j];
                        return (
                          <button
                            key={j}
                            className="numLine"
                            data-excess={extra ?? "missing"}
                            aria-label={
                              t("تعديل السطر ", "Edit line ") +
                              rows[j].line +
                              " · " +
                              rows[j].text +
                              " · " +
                              (extra === null
                                ? t("غير متاح", "Unavailable")
                                : extra + " px")
                            }
                            onClick={() => {
                              const line = rows[j].line - 1;
                              const lines = raw.split("\n"),
                                start = lines
                                  .slice(0, line)
                                  .reduce((n, s) => n + s.length + 1, 0);
                              input.current?.focus();
                              input.current?.setSelectionRange(
                                start,
                                start + lines[line].length,
                              );
                            }}
                          >
                            {extra === null ? (
                              <span className="numAbsent">
                                {t("غير متاح", "Unavailable")}{" "}
                                <bdi dir="ltr">{r.missing.join(" ")}</bdi>
                              </span>
                            ) : (
                              <>
                                <span
                                  dir="ltr"
                                  className="numFrame"
                                  style={{
                                    ...fontStyle,
                                    width,
                                    fontFeatureSettings: settings(tabular),
                                    gridTemplateColumns: m.anchor + "px 1fr",
                                  }}
                                >
                                  <span>{r.text[0]}</span>
                                  <span>{r.text[1]}</span>
                                </span>
                                <bdi dir="ltr" className="numDelta">
                                  {extra ? "+" + extra : "✓"}
                                </bdi>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <p className="numTest" data-test={m.test}>
                      <bdi>tnum</bdi> · {outcome[m.test]}
                    </p>
                  </article>
                ))}
              </div>
              <p className="numHint">
                {t(
                  "الخط الأحمر يحدّد موضع الفاصلة. الزيادة بالبكسل. اختر أي صف لتعديله.",
                  "Red marks the decimal edge. Overflow is in pixels. Select a row to edit.",
                )}
              </p>
              <details>
                <summary>
                  {t("كيف نختبر تساوي العرض؟", "How are widths tested?")}
                </summary>
                <p>
                  {t(
                    "نقارن عرض كل رقم من ٠ إلى ٩ بالحالة العادية ثم بتفعيل tnum، مستقلًا عن خيار العرض. التساوي المسبق لا يثبت دعم الميزة. نحجز للكسر حتى نصف العمود.",
                    "Each digit is measured normally and with tnum regardless of the preview switch. Equal default widths cannot confirm support. Fractions get up to half the column.",
                  )}
                </p>
              </details>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
