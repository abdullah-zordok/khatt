import { useEffect, useRef, useState, useLayoutEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ChevronsLeftRight,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Project } from "./projects";
import { ready } from "./draw";
import { paint, sizes } from "./poster";
import { missing } from "./library";
import { readMaps } from "./coverageMaps";
import { coverageFor, nextSize, posterPair } from "./comparison";
import "./comparePoster.css";

type Props = {
  d: Project;
  p: Project;
  en: boolean;
  formats: string[];
  changes: string[][];
  back: () => void;
};
export default function PosterCompare({
  d,
  p,
  en,
  formats,
  changes,
  back,
}: Props) {
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const [size, choose] = useState(p.format),
    [split, move] = useState(50),
    [zoom, enlarge] = useState(false);
  const [report, setReport] = useState<{ size: number; clips: boolean[] }>(),
    [failed, fail] = useState(false);
  const [glyphs, coverage] = useState<(string[] | null)[]>(),
    [retry, again] = useState(0);
  const layers = useRef<(HTMLCanvasElement | null)[]>([]),
    tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const [w, h] = sizes[size],
    ratio = w / h;
  const blocked = !!(missing(p.system).length || missing(d.system).length);
  const visible = !failed && !blocked && report?.size === size;
  const names = [t("المسودة", "Draft"), t("الوارد", "Incoming")];
  useLayoutEffect(() => {
    tabs.current[p.format]?.focus({ preventScroll: true });
  }, [p.format]);
  useLayoutEffect(() => {
    const v = viewport.current!;
    v.scrollLeft = (v.scrollWidth - v.clientWidth) / 2;
    v.scrollTop = (v.scrollHeight - v.clientHeight) / 2;
  }, [size, zoom, visible]);
  useEffect(() => {
    if (blocked) return;
    let cancelled = false;
    async function show() {
      const pairs = [d, p].map(posterPair);
      await Promise.all(pairs.flat().map(ready));
      if (cancelled) return;
      const clips = [d, p].map((x, i) =>
        paint(
          layers.current[i]!,
          { ...x, source: "", format: size, scale: x.scales[size] },
          pairs[i],
        ),
      );
      setReport({ size, clips });
    }
    show().catch(() => {
      if (!cancelled) fail(true);
    });
    return () => {
      cancelled = true;
    };
  }, [size, d, p, blocked, retry]);
  useEffect(() => {
    if (blocked) return;
    return readMaps(retry > 0, ({ maps }) => {
      try {
        coverage([d, p].map((x) => coverageFor(x, maps)));
      } catch {
        coverage([null, null]);
      }
    });
  }, [p, d, retry, blocked]);
  const channels = en ? [0, 1] : [1, 0];
  const Arrow = en ? ArrowLeft : ArrowRight;
  const Zoom = zoom ? ZoomOut : ZoomIn;
  const percent = en ? split : 100 - split;
  const rangeProps = {
    type: "range",
    min: 0,
    max: 100,
    value: split,
    dir: "ltr",
    "aria-label": t("موضع الستارة", "Curtain position"),
    "aria-valuetext":
      names[0] +
      " " +
      percent +
      "% · " +
      names[1] +
      " " +
      (100 - percent) +
      "%",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => move(+e.target.value),
  };
  return (
    <section className="posterCompare">
      <div className="pcHead">
        <button onClick={back} className="pcBack">
          <Arrow />
          {t("المعاينة", "Preview")}
        </button>
        <h2 id="pcHeading">{t("مقارنة النسختين", "Compare versions")}</h2>
        <button
          className="pcZoom"
          aria-label={
            zoom
              ? t("العودة إلى الحجم الأصلي", "Reset zoom")
              : t("تكبير مرتين", "Zoom 2×")
          }
          aria-pressed={zoom}
          onClick={() => enlarge(!zoom)}
        >
          <Zoom /> <bdi dir="ltr">2×</bdi>
        </button>
      </div>
      <div
        className="pcTabs"
        role="group"
        aria-label={t("مقاس المقارنة", "Comparison format")}
      >
        {formats.map((f, i) => (
          <button
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            aria-pressed={size === i}
            tabIndex={i === size ? 0 : -1}
            onClick={() => choose(i)}
            onKeyDown={(e) => {
              const n = nextSize(i, e.key, !en);
              if (n === i) return;
              e.preventDefault();
              choose(n);
              tabs.current[n]?.focus();
            }}
          >
            {f}
            <bdi dir="ltr">{sizes[i].join(" × ")}</bdi>
          </button>
        ))}
      </div>
      <div className="pcGrid">
        <div className="pcProof">
          <div
            className="pcViewport"
            aria-label={t("المقارنة البصرية", "Visual comparison")}
            role="region"
            dir="ltr"
            ref={viewport}
            tabIndex={zoom ? 0 : -1}
          >
            <div
              className="pcFrame"
              data-zoom={zoom}
              style={{
                width:
                  "min(" +
                  (zoom ? 200 : 100) +
                  "cqw," +
                  (zoom ? 200 : 100) * ratio +
                  "cqh)",
                aspectRatio: w + "/" + h,
                visibility: visible ? "visible" : "hidden",
              }}
            >
              {channels.map((j, i) => (
                <canvas
                  key={j}
                  aria-label={names[j]}
                  ref={(el) => {
                    layers.current[j] = el;
                  }}
                  style={{
                    clipPath: i ? "inset(0 0 0 " + split + "%)" : undefined,
                  }}
                />
              ))}
              {split > 0 && split < 100 && (
                <span className="pcLine" style={{ left: split + "%" }}>
                  {!zoom && <ChevronsLeftRight />}
                </span>
              )}
              {!zoom && visible && <input className="pcDrag" {...rangeProps} />}
            </div>
            {!visible && (
              <p dir={en ? "ltr" : "rtl"}>
                {blocked
                  ? t("خط غير متاح", "Missing font")
                  : failed
                    ? t("تعذّرت المقارنة", "Cannot render comparison")
                    : t("جارٍ الرسم…", "Rendering…")}
              </p>
            )}
          </div>
          {zoom && visible && <input className="pcRange" {...rangeProps} />}
          <div className="pcSwitch">
            <button
              aria-pressed={percent === 100}
              onClick={() => move(en ? 100 : 0)}
            >
              {names[0]}
            </button>
            <button aria-pressed={percent === 50} onClick={() => move(50)}>
              <ChevronsLeftRight />
              {t("منتصف", "Center")}
            </button>
            <button
              aria-pressed={percent === 0}
              onClick={() => move(en ? 0 : 100)}
            >
              {names[1]}
            </button>
          </div>
        </div>
        <div className="pcInfo">
          <div className="pcChecks" role="status">
            {[d, p].map((x, i) => {
              const bad = !!report?.clips[i] || !x.title.trim();
              const list = glyphs?.[i];
              return (
                <div key={i}>
                  <b>
                    {names[i]} <bdi dir="ltr">{x.scales[size]}%</bdi>
                  </b>
                  <span data-warning={bad}>
                    {!visible
                      ? "—"
                      : !x.title.trim()
                        ? t("بلا عنوان", "No title")
                        : bad
                          ? t("خطر القص", "Clipped")
                          : t("دون قص", "Fits")}
                  </span>
                  <span data-warning={list === null || !!list?.length}>
                    {list === null
                      ? t("تعذّر فحص المحارف", "Glyph check failed")
                      : !list
                        ? "…"
                        : list.length
                          ? t("محارف ناقصة", "Missing glyphs")
                          : t("المحارف متاحة", "Glyphs covered")}
                  </span>
                  {!!list?.length && (
                    <small dir="ltr">{list.join(" · ")}</small>
                  )}
                </div>
              );
            })}
          </div>
          {(failed || glyphs?.includes(null)) && (
            <button
              className="pcRetry"
              onClick={() => {
                fail(false);
                coverage(undefined);
                setReport(undefined);
                again((n) => n + 1);
              }}
            >
              {t("إعادة المحاولة", "Retry")}
            </button>
          )}
          {glyphs?.some((list) => list?.length) && (
            <p className="pcWarning">
              {t(
                "قد يعرض المتصفح خطًا بديلًا للمحارف الناقصة.",
                "Missing glyphs may use fallback fonts.",
              )}
            </p>
          )}
          <h3>
            {t("الفروق", "Differences")} · {changes.length}
          </h3>
          {changes.length ? (
            <div className="pcDiff">
              {changes.map(([key, a, b]) => (
                <div key={key}>
                  <strong>{key}</strong>
                  <bdi>{a || "—"}</bdi>
                  <bdi>{b || "—"}</bdi>
                </div>
              ))}
            </div>
          ) : (
            <p className="pcSame">
              {t("النص والإعدادات متطابقة", "Text and settings match")}
            </p>
          )}
        </div>
      </div>
      <p className="pcNote">
        {zoom
          ? t(
              "مرّر الصورة لفحص التفاصيل، وحرّك المنزلق للمقارنة.",
              "Pan the image to inspect details. Move the slider to compare.",
            )
          : t(
              "اسحب الستارة أو استخدم الأسهم. اختر المقاس للتنقّل بين المقاسات بالأسهم.",
              "Drag the divider or use arrow keys. Focus a format to cycle through sizes.",
            )}
      </p>
    </section>
  );
}
