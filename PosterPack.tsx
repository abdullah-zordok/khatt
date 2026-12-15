import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Archive,
  Check,
  Download,
  AlertTriangle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { archiveName, pack, pngFrom } from "./pack";
import { sizes } from "./poster";
import "./pack.css";
import RepairReview from "./RepairReview";
import type { Work } from "./projects";
import type { Spec } from "./domain";

type Props = {
  draft: Work;
  pair: Spec[] | null;
  update: (d: Work) => void;
  en: boolean;
  name: string;
  formats: string[];
  canvases: RefObject<(HTMLCanvasElement | null)[]>;
  available: boolean;
  loaded: boolean;
  checked: boolean;
  failed: boolean;
  title: boolean;
  clipped: boolean[];
  lost: string[];
  edit: (i: number, target: string) => void;
};
export default function PosterPack({
  draft,
  pair,
  update,
  en,
  name,
  formats,
  canvases,
  available,
  loaded,
  checked,
  failed,
  title,
  clipped,
  lost,
  edit,
}: Props) {
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const dialog = useRef<HTMLDialogElement>(null),
    previews = useRef<(HTMLCanvasElement | null)[]>([]);
  const [shown, show] = useState(false),
    [selection, select] = useState([true, true, true]),
    [state, stage] = useState<"idle" | "packing" | "done" | "failed">("idle"),
    [count, progress] = useState(0);
  const [review, openReview] = useState(false);
  const [history, remember] = useState<{
    original: Work;
    applied: Work;
    excluded: number[];
  }>();
  useEffect(() => {
    if (history && history.applied !== draft) remember(undefined);
  }, [history, draft]);
  const canReview =
    loaded &&
    checked &&
    !failed &&
    title &&
    selection.some((v, i) => v && clipped[i]);
  function back() {
    openReview(false);
    requestAnimationFrame(() =>
      (
        dialog.current?.querySelector<HTMLButtonElement>(
          ".repairUndo,.repairStart",
        ) ??
        dialog.current?.querySelector<HTMLButtonElement>(".packCount button")
      )?.focus({ preventScroll: true }),
    );
  }
  const task = useRef(0);
  const busy = state === "packing";
  const indices = sizes.map((_, i) => i).filter((i) => selection[i]);
  const waiting = !loaded || !checked;
  const blocked =
    !title ||
    !available ||
    failed ||
    waiting ||
    indices.some((i) => clipped[i]);
  const label = t("حزمة الملصقات", "Poster pack");
  const filename = archiveName(name);
  useEffect(
    () => () => {
      task.current++;
    },
    [],
  );
  useEffect(() => {
    if (shown) {
      const modal = dialog.current!;
      modal.showModal();
      modal
        .querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    }
  }, [shown]);
  useEffect(() => {
    if (review || !shown || !loaded) return;
    previews.current.forEach((target, i) => {
      const source = canvases.current[i];
      if (!target || !source) return;
      const ratio = 520 / Math.max(source.width, source.height);
      target.width = Math.round(source.width * ratio);
      target.height = Math.round(source.height * ratio);
      const ctx = target.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, target.width, target.height);
    });
  }, [shown, loaded, canvases, review, draft]);
  function close() {
    task.current++;
    dialog.current?.close();
    show(false);
    stage("idle");
  }
  function adjust(i: number) {
    const target = !available
      ? ".recoverPoster"
      : failed
        ? ".posterFoot [role=status] button"
        : !title
          ? ".posterEdit textarea"
          : clipped[i]
            ? ".postScale input"
            : lost.length
              ? ".posterEdit select"
              : ".postScale input";
    close();
    edit(i, target);
  }
  async function download() {
    if (!indices.length || blocked || busy) return;
    const token = ++task.current;
    stage("packing");
    progress(0);
    try {
      const zip = await pack(
        indices,
        async (i) => {
          await new Promise((resolve) => setTimeout(resolve, 40));
          if (token !== task.current) throw Error("cancel");
          return pngFrom(canvases.current[i]!, i);
        },
        (n) => {
          if (token === task.current) progress(n);
        },
      );
      if (token !== task.current) return;
      const link = document.createElement("a"),
        url = URL.createObjectURL(zip);
      try {
        link.download = filename;
        link.href = url;
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      stage("done");
    } catch {
      if (token === task.current) stage("failed");
    }
  }
  const hint = !indices.length
    ? t("اختر مقاسًا واحدًا على الأقل", "Choose at least one size")
    : !available
      ? t("أعِد ربط الخط للمتابعة", "Relink the font to continue")
      : failed
        ? t("تعذّر التحقق من الخط", "Font check failed")
        : waiting
          ? t("جارٍ فحص المقاسات…", "Checking sizes…")
          : !title
            ? t("أضف عنوانًا أولًا", "Add a title first")
            : blocked
              ? t(
                  "اضبط المقاس المقصوص أو ألغِ اختياره",
                  "Adjust or deselect clipped sizes",
                )
              : lost.length
                ? t(
                    "قد يظهر خط بديل للمحارف الناقصة",
                    "Missing glyphs may use a fallback font",
                  )
                : t(
                    "صور PNG فقط، بلا هوامش إرشادية أو ملفات خطوط",
                    "Only PNGs, without guides or font files",
                  );
  return (
    <>
      <button
        className="packTrigger dark"
        onClick={() => {
          show(true);
        }}
      >
        <Archive />
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={review ? "repairHeading" : "packHeading"}
        className="packDialog"
        onCancel={(e) => {
          e.preventDefault();
          if (review) back();
          else close();
        }}
      >
        {shown && review && (
          <RepairReview
            draft={draft}
            pair={canReview ? pair : null}
            selected={selection}
            clipped={clipped}
            lost={lost}
            en={en}
            cancel={back}
            apply={(changes, excluded) => {
              if (!canReview) return;
              if (changes.size) {
                const scales = draft.scales.map((n, i) => changes.get(i) ?? n);
                const applied = {
                  ...draft,
                  scales,
                  scale: scales[draft.format],
                  dirty: true,
                };
                remember({ original: draft, applied, excluded });
                update(applied);
              } else if (excluded.length)
                remember({ original: draft, applied: draft, excluded });
              select(selection.map((v, i) => v && !excluded.includes(i)));
              stage("idle");
              back();
            }}
          />
        )}
        {shown && !review && (
          <>
            <div className="packHead">
              <div>
                <h2 id="packHeading">{label}</h2>
                <bdi dir="ltr">{filename}</bdi>
              </div>
              <button
                className="icon"
                onClick={close}
                aria-label={
                  busy
                    ? t("إلغاء التوليد", "Cancel export")
                    : t("إغلاق", "Close")
                }
              >
                <X />
              </button>
            </div>
            <div className="packBody">
              <div className="packCount">
                <b>
                  {t("المقاسات المحدّدة", "Selected sizes")}{" "}
                  <bdi dir="ltr">{indices.length} / 3</bdi>
                </b>
                <button
                  disabled={busy}
                  onClick={() => {
                    select(selection.map(() => indices.length !== 3));
                    stage("idle");
                  }}
                >
                  {indices.length === 3
                    ? t("إلغاء الكل", "Clear all")
                    : t("اختيار الكل", "Select all")}
                </button>
              </div>
              <div className="packCards">
                {formats.map((format, i) => {
                  const bad = clipped[i] && loaded;
                  const rows = [
                    [
                      !title || bad,
                      !title
                        ? t("العنوان فارغ", "Title missing")
                        : !loaded
                          ? t("القص غير مفحوص", "Crop unchecked")
                          : bad
                            ? t("يتجاوز الحدود", "Clipped")
                            : t("دون قص", "Fits"),
                    ],
                    [
                      !available || failed,
                      !available
                        ? t("الخط مفقود", "Font missing")
                        : failed
                          ? t("فشل فحص الخط", "Font check failed")
                          : !loaded
                            ? t("تحميل الخط…", "Loading font…")
                            : t("الخط متاح", "Font loaded"),
                    ],
                    [
                      !!lost.length,
                      !checked || failed || !available || !title
                        ? t("المحارف غير مفحوصة", "Glyphs unchecked")
                        : lost.length
                          ? t("نقص محارف", "Glyph gaps") +
                            " (" +
                            lost.length +
                            ")"
                          : t("المحارف متاحة", "Glyphs covered"),
                    ],
                  ] as const;
                  return (
                    <article
                      key={i}
                      data-selected={selection[i]}
                      data-blocked={bad || !available || failed || !title}
                    >
                      <label>
                        <span className="packThumb">
                          {loaded ? (
                            <canvas
                              aria-hidden="true"
                              ref={(el) => {
                                previews.current[i] = el;
                              }}
                            />
                          ) : (
                            <Archive />
                          )}
                        </span>
                        <span className="packLabel">
                          <input
                            aria-describedby={"packCheck" + i}
                            type="checkbox"
                            disabled={busy}
                            checked={selection[i]}
                            onChange={() => {
                              select(
                                selection.map((v, j) => (i === j ? !v : v)),
                              );
                              stage("idle");
                            }}
                          />
                          <span>
                            {format}
                            <bdi dir="ltr">{sizes[i].join(" × ")} px</bdi>
                          </span>
                        </span>
                      </label>
                      <ul id={"packCheck" + i}>
                        {rows.map(([warn, text], j) => (
                          <li key={j} data-warn={warn}>
                            {warn ? (
                              <AlertTriangle />
                            ) : waiting || !title || failed ? (
                              "–"
                            ) : (
                              <Check />
                            )}
                            {text}
                          </li>
                        ))}
                      </ul>
                      <button
                        className="packAdjust"
                        disabled={busy}
                        onClick={() => adjust(i)}
                        aria-label={t("ضبط", "Adjust") + " " + format}
                      >
                        <SlidersHorizontal />
                        {t("ضبط", "Adjust")} {format}
                      </button>
                    </article>
                  );
                })}
              </div>
              {lost.length > 0 && (
                <p className="packCodes" dir="ltr">
                  {lost.slice(0, 8).join(" · ")}
                  {lost.length > 8 ? " …" : ""}
                </p>
              )}
            </div>
            {(canReview || history?.applied === draft) && (
              <div className="repairActions">
                {canReview && (
                  <button
                    className="dark repairStart"
                    disabled={busy}
                    onClick={() => openReview(true)}
                  >
                    {t("مراجعة القص", "Review clipping")} (
                    {indices.filter((i) => clipped[i]).length})
                  </button>
                )}
                {history?.applied === draft && (
                  <button
                    className="repairUndo"
                    disabled={busy}
                    onClick={() => {
                      select(
                        selection.map(
                          (v, i) => v || history.excluded.includes(i),
                        ),
                      );
                      update(history.original);
                      remember(undefined);
                      stage("idle");
                    }}
                  >
                    {history.excluded.length
                      ? t("تراجع", "Undo")
                      : t("تراجع عن الضبط", "Undo fit")}
                  </button>
                )}
              </div>
            )}
            <div className="packBottom">
              <div
                role="status"
                className={
                  state === "failed" || blocked || !indices.length
                    ? "packProblem"
                    : ""
                }
              >
                {busy ? (
                  <>
                    {t("جارٍ تجهيز الصور", "Preparing images")}{" "}
                    <bdi dir="ltr">
                      {count} / {indices.length}
                    </bdi>
                    <progress value={count} max={indices.length} />
                  </>
                ) : state === "failed" ? (
                  t(
                    "تعذّر تجهيز الحزمة. لم يبدأ التنزيل.",
                    "Could not create the pack. Download did not start.",
                  )
                ) : state === "done" ? (
                  t(
                    "جُهّزت الحزمة وطُلب التنزيل",
                    "Pack ready. Download requested.",
                  )
                ) : (
                  hint
                )}
              </div>
              <button
                className="red packDownload"
                disabled={busy || !indices.length || blocked}
                onClick={download}
              >
                <Download />
                {state === "failed"
                  ? t("إعادة المحاولة", "Retry")
                  : t("تنزيل ZIP", "Download ZIP")}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
