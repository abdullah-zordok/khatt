import { useEffect, useMemo, useRef, useState } from "react";
import { Layers, X, Download } from "lucide-react";
import { type Work } from "./projects";
import type { Spec } from "./domain";
import { analyze, type Catalog } from "./coverage";
import { ready } from "./draw";
import { paint, sizes, fitScale } from "./poster";
import { pngFrom, zipImages } from "./pack";
import { limit, parseList, seriesName, reconcile, type Item } from "./series";
import "./series.css";

type Props = { draft: Work; en: boolean; pair: Spec[] | null; maps?: Catalog };

type Job = { row: number; format: number; title: string; scale: number };
type Proof = Job & {
  src: string;
  bad: boolean;
  codes: string[];
  best: number | null;
};
const pause = () => new Promise((resolve) => setTimeout(resolve, 16));
function proof(
  canvas: HTMLCanvasElement,
  draft: Work,
  pair: Spec[],
  maps: Catalog,
  job: Job,
): Proof {
  const d = { ...draft, ...job };
  const codes = new Set<string>();
  [d.title, d.body, d.signature].forEach((text, i) => {
    const s = pair[i ? 1 : 0],
      report = analyze(text, s.font, s.w, maps);
    if (report.kind === "unreadable") throw Error("coverage");
    if (report.kind === "ready")
      report.missing.forEach((m) => codes.add(m.code));
  });
  const bad = paint(canvas, d, pair);
  const small = document.createElement("canvas");
  const ratio = 480 / Math.max(canvas.width, canvas.height);
  small.width = Math.round(canvas.width * ratio);
  small.height = Math.round(canvas.height * ratio);
  const c = small.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(canvas, 0, 0, small.width, small.height);
  const src = small.toDataURL();
  const best = bad
    ? fitScale(
        (scale) => !paint(canvas, { ...d, scale }, pair, true),
        d.scale - 1,
      )
    : null;
  return { ...job, bad, src, best, codes: [...codes] };
}

export default function Series(props: Props) {
  const [open, show] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const label = props.en ? "Poster series" : "سلسلة ملصقات";
  return (
    <>
      <button
        ref={trigger}
        className="seriesTrigger"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <Layers />
        {label}
      </button>
      {open && (
        <Sheet
          {...props}
          close={() => {
            show(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </>
  );
}

function Sheet({
  draft,
  en: initial,
  pair,
  maps,
  close,
}: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    token = useRef(0);
  const [en, lang] = useState(initial),
    [text, type] = useState(""),
    [items, set] = useState<Item[]>([]),
    [selected, choose] = useState([true, true, true]);
  const [state, stage] = useState<
      "idle" | "packing" | "cancelled" | "failed" | "done"
    >("idle"),
    [count, progress] = useState(0);
  const previous = useRef<Item[]>([]);
  const [retry, again] = useState(0);
  const t = (a: string, b: string) => (en ? b : a);
  const formats = en ? ["Square", "Story", "Wide"] : ["مربّع", "قصّة", "أفقي"];
  const list = parseList(text),
    busy = state === "packing",
    review = items.length > 0;
  const valid = (s: string) => {
    const parsed = parseList(s);
    return parsed.valid && parsed.titles.length === 1;
  };
  useEffect(() => {
    if (review)
      dialog.current
        ?.querySelector<HTMLElement>("#seriesHeading")
        ?.focus({ preventScroll: true });
    else dialog.current?.querySelector("textarea")?.focus();
  }, [review]);
  const jobs = useMemo(
    () =>
      items.flatMap(({ title, scales }, row) =>
        valid(title)
          ? scales.flatMap((scale, format) =>
              selected[format] ? [{ title, format, row, scale }] : [],
            )
          : [],
      ),
    [items, selected],
  );
  const cache = useRef(new Map<string, Proof>());
  const key = (job: Job) => JSON.stringify(job);
  const [result, finish] = useState<{
    jobs: Job[];
    proofs: Proof[];
    error?: boolean;
  }>();
  const current = result?.jobs === jobs ? result : undefined;
  const images =
      current?.proofs ?? jobs.flatMap((j) => cache.current.get(key(j)) ?? []),
    included = images.filter((j) => items[j.row].include);
  const clipped = included.filter((j) => j.bad),
    invalid = items.some((x) => x.include && !valid(x.title));
  const blocked =
    !pair ||
    !maps ||
    !current ||
    current.error ||
    !included.length ||
    invalid ||
    clipped.length > 0;
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => {
      token.current++;
      modal.close();
    };
  }, []);
  useEffect(() => {
    if (!review || !pair || !maps) return;
    let stop = false;
    const timer = setTimeout(async () => {
      const canvas = document.createElement("canvas");
      try {
        await Promise.all(pair.map(ready));
        const proofs: Proof[] = [];
        for (const job of jobs) {
          if (stop) return;
          const old = cache.current.get(key(job));
          proofs.push(old ?? proof(canvas, draft, pair, maps, job));
          if (!old) await pause();
        }
        if (!stop) {
          cache.current = new Map(proofs.map((p, i) => [key(jobs[i]), p]));
          finish({ jobs, proofs });
        }
      } catch {
        if (!stop) finish({ jobs, proofs: [], error: true });
      } finally {
        canvas.width = 0;
      }
    }, 100);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [jobs, draft, pair, maps, retry, review]);
  function patch(row: number, v: Partial<Item>) {
    stage("idle");
    set(items.map((item, i) => (i === row ? { ...item, ...v } : item)));
  }
  function cancel() {
    token.current++;
    stage("cancelled");
  }
  function back() {
    if (busy) {
      cancel();
      return;
    }
    if (review) {
      previous.current = items;
      type(items.map((i) => i.title).join("\n"));
      set([]);
      stage("idle");
      return;
    }
    close();
  }
  async function download() {
    if (!pair || blocked || busy) return;
    const id = ++token.current,
      canvas = document.createElement("canvas");
    stage("packing");
    progress(0);
    try {
      await Promise.all(pair.map(ready));
      const zip = await zipImages(
        included.map((j) => seriesName(j.row, j.format)),
        async (i) => {
          await pause();
          if (id !== token.current) throw Error("cancel");
          const { title, format, scale } = included[i];
          if (paint(canvas, { ...draft, title, format, scale }, pair))
            throw Error("clipping");
          return pngFrom(canvas, format);
        },
        (n) => {
          if (id === token.current) progress(n);
        },
      );
      if (id !== token.current) return;
      const url = URL.createObjectURL(zip);
      try {
        const a = document.createElement("a");
        a.href = url;
        a.download = "khatt-series.zip";
        a.click();
        stage("done");
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      if (id === token.current) stage("failed");
    } finally {
      canvas.width = 0;
    }
  }
  const status = busy
    ? t("تجهيز الصور", "Rendering") + " " + count + " / " + included.length
    : state === "cancelled"
      ? t("أُلغي التصدير", "Export cancelled")
      : state === "failed"
        ? t("تعذّر التصدير", "Export failed")
        : state === "done"
          ? t("بدأ التنزيل", "Download started")
          : !pair || !maps
            ? t("تحقّق من الخط في الاستوديو", "Check the font in the studio")
            : !selected.some(Boolean)
              ? t("اختر مقاسًا", "Choose a size")
              : invalid
                ? t("راجع العناوين", "Check titles")
                : current?.error
                  ? t("تعذّر الرسم", "Preview failed")
                  : !current
                    ? t("جارٍ القياس…", "Checking…")
                    : !included.length
                      ? t("اختر عنوانًا", "Select a title")
                      : clipped.length
                        ? t("صور مقصوصة", "Clipped images") +
                          " · " +
                          clipped.length
                        : included.length + " PNG";
  return (
    <dialog
      ref={dialog}
      className="packDialog series"
      dir={en ? "ltr" : "rtl"}
      lang={en ? "en" : "ar"}
      aria-labelledby="seriesHeading"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
    >
      <div className="packHead">
        <h2 id="seriesHeading" tabIndex={-1}>
          {t("سلسلة ملصقات", "Poster series")}
        </h2>
        <button className="seriesLang" onClick={() => lang(!en)}>
          {en ? "عربي" : "EN"}
        </button>
        <button
          className="icon seriesClose"
          onClick={busy ? cancel : close}
          aria-label={
            busy ? t("إلغاء التصدير", "Cancel export") : t("إغلاق", "Close")
          }
        >
          <X />
        </button>
      </div>
      <div className="seriesSizes" role="group" aria-label={t("المقاسات", "Sizes")}>
        {formats.map((f, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={selected[i]}
              disabled={busy}
              onChange={() => {
                stage("idle");
                choose(selected.map((b, j) => (i === j ? !b : b)));
              }}
            />
            {f}
          </label>
        ))}
      </div>
      {!review ? (
        <div className="packBody seriesEntry" key="entry">
          <label>
            {t("عنوان واحد في كل سطر", "One title per line")}
            <textarea
              rows={7}
              autoFocus
              dir="auto"
              value={text}
              onChange={(e) => type(e.target.value)}
              placeholder={"مَدِينَةُ الحُرُوفِ\nصَوْتُ المَدَى\nForm / 2026"}
            />
          </label>
          <p>
            {t(
              "حتى 8 عناوين، بحد 300 وحدة نصية لكل عنوان. تُهمل الأسطر الفارغة.",
              "Up to 8 titles, 300 UTF-16 units each. Blank lines are skipped.",
            )}
          </p>
          <p>
            {t(
              "نفس المتن والتوقيع والخط والقالب. تُمسح القائمة عند الإغلاق ولا تتغيّر المسودة.",
              "Same body, signature, font and design. Closing clears this list and leaves your draft intact.",
            )}
          </p>
          <div role="alert" className="packProblem">
            {!pair || !maps
              ? t("تحقّق من الخط في الاستوديو", "Check the font in the studio")
              : !selected.some(Boolean)
                ? t("اختر مقاسًا", "Choose a size")
                : list.titles.length > limit
                  ? t(
                      "تجاوزت 8 عناوين. قلّل العدد للمتابعة.",
                      "Over 8 titles. Reduce the list to continue.",
                    )
                  : list.invalid >= 0
                    ? t(
                        "راجع طول ومحتوى العنوان رقم ",
                        "Check length and content of title ",
                      ) +
                      (list.invalid + 1)
                    : null}
          </div>
        </div>
      ) : (
        <div className="packBody seriesList" key="list">
          {items.map(({ title, include, scales }, row) => (
            <article key={row} data-included={include} className="seriesRow">
              <div className="seriesTitle">
                <label title={t("تضمين العنوان", "Include title")}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={include}
                    onChange={() => patch(row, { include: !include })}
                    aria-label={
                      t("تضمين العنوان ", "Include title ") + (row + 1)
                    }
                  />
                  <bdi>{String(row + 1).padStart(2, "0")}</bdi>
                </label>
                <input
                  dir="auto"
                  value={title}
                  aria-label={t("عنوان ", "Title ") + (row + 1)}
                  disabled={busy}
                  onChange={(e) =>
                    patch(row, { title: e.target.value, scales: draft.scales })
                  }
                />
              </div>
              {!valid(title) && (
                <p className="packProblem">
                  {t(
                    "أدخل عنوانًا صالحًا حتى 300 وحدة.",
                    "Enter a valid title up to 300 units.",
                  )}
                </p>
              )}
              <div className="seriesGrid">
                {images
                  .filter((j) => j.row === row)
                  .map(({ src, format: i, bad, codes, best, scale }) => (
                    <section
                      key={i}
                      data-bad={bad}
                      tabIndex={-1}
                      id={"series-" + row + "-" + i}
                    >
                      <img src={src} alt={title + " · " + formats[i]} />
                      <div>
                        <b>
                          {formats[i]} · <bdi dir="ltr">{scale}%</bdi>
                        </b>
                        <small dir="ltr">{sizes[i].join(" × ")}</small>
                        <span className={bad ? "packProblem" : "fitOk"}>
                          {bad
                            ? best === null
                              ? t("قص حتى عند 30%", "Clipped at 30%")
                              : t("مقصوص", "Clipped")
                            : t("دون قص", "Fits")}
                        </span>
                        <small className={codes.length ? "packProblem" : ""}>
                          {codes.length ? (
                            <>
                              {t("نقص محارف", "Glyph gaps")}{" "}
                              <bdi dir="ltr">
                                {codes.slice(0, 3).join(" ")}
                                {codes.length > 3 ? " …" : ""}
                              </bdi>
                            </>
                          ) : (
                            t("المحارف متاحة", "Glyphs covered")
                          )}
                        </small>
                        {(best !== null || scale !== draft.scales[i]) && (
                          <button
                            className="seriesFit"
                            disabled={busy || !include}
                            onClick={() =>
                              patch(row, {
                                scales: scales.map((n, j) =>
                                  j === i ? (best ?? draft.scales[i]) : n,
                                ),
                              })
                            }
                          >
                            {best
                              ? t("ضبط ", "Fit ") + best + "%"
                              : t("تراجع", "Undo")}
                          </button>
                        )}
                      </div>
                    </section>
                  ))}
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="packBottom">
        {!review ? (
          <>
            <span role="status">
              <bdi dir="ltr">{list.titles.length} / 8</bdi>
              {!!list.blanks && " · " + list.blanks + t(" فارغ", " blank")}
            </span>
            <button
              className="red seriesNext"
              disabled={
                !list.valid || !selected.some(Boolean) || !pair || !maps
              }
              onClick={() =>
                set(reconcile(list.titles, previous.current, draft.scales))
              }
            >
              {t("معاينة", "Preview")}
            </button>
          </>
        ) : (
          <>
            <button className="seriesBack" onClick={back}>
              {busy ? t("إلغاء", "Cancel") : t("القائمة", "List")}
            </button>
            {current && clipped.length > 0 && !invalid ? (
              <button
                className="seriesLocate"
                onClick={() => {
                  const { row, format } = clipped[0];
                  const card = document.getElementById(
                    "series-" + row + "-" + format,
                  );
                  card?.focus({ preventScroll: true });
                  card?.scrollIntoView({ block: "center" });
                }}
              >
                {t("راجع القص", "Find clipping")} ({clipped.length})
              </button>
            ) : (
              <span role="status">
                {status}
                {busy && <progress max={included.length} value={count} />}
              </span>
            )}
            {current?.error ? (
              <button onClick={() => again(retry + 1)}>
                {t("إعادة المحاولة", "Retry")}
              </button>
            ) : (
              <button
                className="red seriesDownload"
                disabled={busy || blocked}
                onClick={download}
              >
                <Download />
                {state === "failed" || state === "cancelled"
                  ? t("إعادة المحاولة", "Retry")
                  : t("تنزيل ZIP", "Download ZIP")}
              </button>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
