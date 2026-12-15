import { useEffect, useRef, useState } from "react";
import { X, Copy, AlertTriangle, Check } from "lucide-react";
import { fonts } from "./domain";
import { missing } from "./library";
import { ready } from "./draw";
import { fontChanged, posterPair } from "./comparison";
import PosterCompare from "./PosterCompare";
import { Columns2 } from "lucide-react";
import { paint, sizes } from "./poster";
import { independentName, safeTitle } from "./transfer";
import { type Project, type Work } from "./projects";
import "./transfer.css";
import SelectiveTransfer from "./SelectiveTransfer";

export default function ProjectReview({
  en,
  d,
  p,
  names,
  error,
  cancel,
  accept,
}: {
  en: boolean;
  d: Work;
  p: Project;
  names: string[];
  error: string;
  cancel: () => void;
  accept: (name: string, keep?: boolean, candidate?: Project) => void;
}) {
  const t = (a: string, b: string) => (en ? b : a);
  const dialog = useRef<HTMLDialogElement>(null),
    canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [name, rename] = useState(p.name),
    [clips, setClips] = useState<boolean[]>(),
    [failed, fail] = useState(false);
  const absent = missing(p.system);
  const currentAbsent = missing(d.system);
  const [comparing, compare] = useState(false);
  const [selecting, select] = useState(false);
  const pick = useRef<HTMLButtonElement>(null);
  function returnReview() {
    select(false);
    requestAnimationFrame(() => pick.current?.focus());
  }
  const openCompare = useRef<HTMLButtonElement>(null);
  const back = () => {
    compare(false);
    requestAnimationFrame(() => openCompare.current?.focus());
  };
  const finalName = independentName(name, names);
  const formats = en ? ["Square", "Story", "Wide"] : ["مربّع", "قصّة", "أفقي"];
  const designs = en ? ["Sweep", "Orbit", "Steps"] : ["انسياب", "مدار", "دَرَج"];
  const label = (id: string) => {
    const f = fonts.find((f) => f.id === id);
    return f ? (en ? f.en : f.ar) : id.slice(6, 14);
  };
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    if (missing(p.system).length) return;
    let stopped = false;
    async function preview() {
      const pair = posterPair(p);
      await Promise.all(pair.map(ready));
      if (stopped) return;
      const buffer = document.createElement("canvas");
      try {
        setClips(
          sizes.map(([w, h], format) => {
            const clipped = paint(
              buffer,
              { ...p, source: "", format, scale: p.scales[format] },
              pair,
            );
            const small = canvases.current[format]!;
            const ratio = 540 / Math.max(w, h);
            small.width = Math.round(w * ratio);
            small.height = Math.round(h * ratio);
            const ctx = small.getContext("2d")!;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(buffer, 0, 0, small.width, small.height);
            return clipped;
          }),
        );
      } finally {
        buffer.width = buffer.height = 0;
      }
    }
    preview().catch(() => {
      if (!stopped) fail(true);
    });
    return () => {
      stopped = true;
    };
  }, [p]);
  const type = (project: Project) =>
    project.system.recipe.parts
      .map((part) => label(part.id) + " " + part.w)
      .join(" / ");
  const changes = [
    [t("العنوان", "Title"), d.title, p.title],
    [t("المتن", "Body"), d.body, p.body],
    [t("التوقيع", "Signature"), d.signature, p.signature],
    [t("القالب", "Design"), designs[d.design], designs[p.design]],
    [t("المقاس النشط", "Active size"), formats[d.format], formats[p.format]],
    ...(fontChanged(d, p)
      ? [
          [
            t("الخطوط", "Fonts"),
            ...[d, p].map((x) =>
              type(d) === type(p)
                ? x.system.recipe.parts.map((a) => a.id + " " + a.w).join(" / ")
                : type(x),
            ),
          ],
        ]
      : []),
    [
      t("حجم الخط", "Font sizes"),
      ...[d, p].map(
        (x) =>
          x.system.recipe.parts.map((a) => a.size).join(" / ") +
          " · " +
          x.system.scale +
          "%",
      ),
    ],
    [
      t("ارتفاع السطر", "Line heights"),
      ...[d, p].map((x) =>
        x.system.recipe.parts.map((a) => a.line).join(" / "),
      ),
    ],
    [t("الاتجاه", "Direction"), d.system.recipe.dir, p.system.recipe.dir],
    ...formats.map((format, i) => [
      format,
      d.scales[i] + "%",
      p.scales[i] + "%",
    ]),
  ].filter(([, a, b]) => a !== b);
  const waiting = !absent.length && !clips && !failed;
  return (
    <dialog
      className={
        "projectReview" +
        (comparing ? " comparing" : selecting ? " selecting" : "")
      }
      ref={dialog}
      aria-labelledby={
        comparing ? "pcHeading" : selecting ? "selectHeading" : "reviewHeading"
      }
      onCancel={(e) => {
        e.preventDefault();
        if (selecting) returnReview();
        else if (comparing) back();
        else cancel();
      }}
    >
      {selecting && (
        <SelectiveTransfer
          d={d}
          p={p}
          en={en}
          names={names}
          error={error}
          back={returnReview}
          cancel={cancel}
          save={(title, project) => accept(title, true, project)}
        />
      )}
      {comparing && (
        <PosterCompare
          d={d}
          p={p}
          en={en}
          formats={formats}
          changes={changes}
          back={back}
        />
      )}
      <div className="transferHead">
        <div>
          <small dir="ltr">KHATT · JSON v1</small>
          <h2 id="reviewHeading">
            {t("مراجعة المشروع", "Review project")}{" "}
            <bdi>{safeTitle(p.name) || "KHATT"}</bdi>
          </h2>
        </div>
        <button
          className="icon"
          onClick={cancel}
          aria-label={t("إغلاق", "Close")}
        >
          <X />
        </button>
      </div>
      <div className="transferBody">
        <div className="transferSizes">
          {formats.map((format, i) => (
            <article key={i} data-active={p.format === i}>
              <div className="transferArt">
                {absent.length || failed ? (
                  <AlertTriangle />
                ) : (
                  <canvas
                    ref={(c) => {
                      canvases.current[i] = c;
                    }}
                    aria-label={format}
                  />
                )}
              </div>
              <div>
                <b>
                  {format} <bdi dir="ltr">{p.scales[i]}%</bdi>
                </b>
                <small dir="ltr">{sizes[i].join(" × ")}</small>
                <span
                  data-alert={
                    !!absent.length || failed || clips?.[i] || !p.title.trim()
                  }
                >
                  {absent.length ? (
                    t("خط مفقود", "Missing font")
                  ) : failed ? (
                    t("تعذّر الرسم", "Preview failed")
                  ) : waiting ? (
                    "…"
                  ) : !p.title.trim() ? (
                    t("بلا عنوان", "No title")
                  ) : clips?.[i] ? (
                    t("خطر القص", "Clipped")
                  ) : (
                    <>
                      <Check />
                      {t("دون قص", "Fits")}
                    </>
                  )}
                </span>
              </div>
            </article>
          ))}
        </div>
        {!!absent.length && (
          <p className="transferWarn">
            {t(
              "الخط غير مرفق. افتح النسخة ثم أعد ربط الملف المطابق في الاستوديو.",
              "Font not included. Open the copy, then relink the matching file in the studio.",
            )}{" "}
            <bdi>{absent.map(label).join(" · ")}</bdi>
          </p>
        )}
        {clips?.some(Boolean) && (
          <p className="transferWarn">
            {t(
              "يمكن فتح النسخة وضبط المقاس المقصوص قبل تنزيل الصور.",
              "Open the copy and adjust clipped sizes before downloading images.",
            )}
          </p>
        )}
        {currentAbsent.length > 0 && (
          <p className="transferWarn">
            {t(
              "تعذّرت المقارنة لأن خط المسودة مفقود.",
              "Comparison unavailable. The draft font is missing.",
            )}
          </p>
        )}
        <div className="reviewTools">
          <button
            className="selectTransfer red"
            ref={pick}
            onClick={() => select(true)}
          >
            {t("نقل تعديلات محددة", "Transfer selected changes")}
          </button>
          <button
            className="launchCompare dark"
            ref={openCompare}
            disabled={
              !!absent.length || !!currentAbsent.length || waiting || failed
            }
            onClick={() => compare(true)}
          >
            <Columns2 />
            {t("مقارنة بالمسودة", "Compare with draft")}
          </button>
        </div>
        <h3>
          {t("الفروق عن المسودة", "Changes from draft")}{" "}
          <bdi>{changes.length}</bdi>
        </h3>
        {changes.length ? (
          <table>
            <thead>
              <tr>
                <th>{t("العنصر", "Field")}</th>
                <th>{t("المسودة", "Current")}</th>
                <th>{t("الملف", "Incoming")}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map(([key, a, b]) => (
                <tr key={key}>
                  <th>{key}</th>
                  <td>
                    <bdi>{a || "—"}</bdi>
                  </td>
                  <td>
                    <bdi>{b || "—"}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>{t("النص والإعدادات متطابقة", "Text and settings match")}</p>
        )}
      </div>
      <div className="transferFooter">
        <label>
          {t("اسم النسخة", "Copy name")}
          <input
            dir="auto"
            value={name}
            maxLength={64}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        {!safeTitle(name) && (
          <p role="alert">
            {t("أدخل اسمًا صالحًا للنسخة.", "Enter a valid copy name.")}
          </p>
        )}
        {safeTitle(name) && finalName !== name && (
          <p>
            {t("ستُحفظ باسم", "Will be saved as")} <bdi>{finalName}</bdi>
          </p>
        )}
        {d.dirty && (
          <p className="transferWarn">
            {t(
              "لديك تعديلات غير محفوظة. يمكنك حفظ النسخة دون فتحها.",
              "Unsaved edits. Save without opening to keep your draft.",
            )}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div>
          <button
            className="red acceptTransfer"
            disabled={waiting || failed || !safeTitle(name)}
            onClick={() => accept(finalName)}
          >
            <Copy />
            {t("حفظ وفتح نسخة", "Save and open copy")}
          </button>
          <button
            className="keepDraft"
            disabled={waiting || failed || !safeTitle(name)}
            onClick={() => accept(finalName, true)}
          >
            {t("حفظ دون فتح", "Save without opening")}
          </button>
          <button className="cancelTransfer" onClick={cancel}>
            {t("إلغاء", "Cancel")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
