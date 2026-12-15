import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ScanText,
  Check,
  X,
  Undo2,
  TriangleAlert,
  ArrowLeftRight,
} from "lucide-react";
import { family, fonts, isolate, type Spec } from "./domain";
import { analyze, type Catalog } from "./coverage";
import { readMaps } from "./coverageMaps";
import "./coverage.css";

type Face = { font: number; w: number };
type Props = {
  en: boolean;
  s: Spec;
  slots: Face[];
  pinned: boolean;
  write: (text: string) => void;
  replace: (i: number, v: Face) => void;
};
type Undo = { index: number; before: Face; after: Face };
function faceKey(f: Face) {
  return f.font + "-" + f.w;
}
export default function Coverage({
  en,
  s,
  slots,
  pinned,
  write,
  replace,
}: Props) {
  const t = (a: string, b: string) => (en ? b : a);
  const n = (x: number) =>
    x.toLocaleString(en ? "en" : "ar-EG", { useGrouping: false });
  const name = (i: number) => fonts[i][en ? "en" : "ar"];
  const label = t("تغطية النص", "Text coverage");
  const [open, show] = useState(false);
  const [position, choose] = useState(0);
  const [option, preview] = useState("");
  const [retry, refresh] = useState(0);
  const [source, load] = useState<{ maps: Catalog; failures: string[] }>();
  const [history, record] = useState<Undo[]>([]);
  const modal = useRef<HTMLDialogElement>(null);
  const slot = Math.min(position, slots.length - 1);
  const face = slots[slot];
  const locked = slot === 0 && pinned;
  const undo = history.find(
    (u) => u.index === slot && faceKey(u.after) === faceKey(face),
  );
  const check = (f: Face) =>
    source ? analyze(s.text, f.font, f.w, source.maps) : null;
  const report = check(face);
  const result = report?.kind === "ready" ? report : null;
  const suggestions = result?.options ?? [];
  const pick = suggestions.find((a) => faceKey(a) === option) ?? suggestions[0];
  const leftover = pick ? check(pick) : null;
  const familyLabel = (f: Face) => name(f.font) + " · " + n(f.w);
  useLayoutEffect(() => {
    if (open) modal.current?.showModal();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    return readMaps(retry > 0, load);
  }, [open, retry]);
  useEffect(() => {
    record((old) =>
      old.filter(
        (u) => slots[u.index] && faceKey(u.after) === faceKey(slots[u.index]),
      ),
    );
  }, [slots.map(faceKey).join("/")]);
  function hide() {
    modal.current?.close();
    show(false);
    load(undefined);
    preview("");
  }
  function retryMaps() {
    load(undefined);
    refresh((v) => v + 1);
  }
  function apply() {
    if (!pick || locked) return;
    const after = { font: pick.font, w: pick.w };
    record([
      ...history.filter((u) => u.index !== slot),
      { index: slot, before: { font: face.font, w: face.w }, after },
    ]);
    replace(slot, after);
    preview("");
  }
  function rollback() {
    if (!undo || locked) return;
    replace(slot, undo.before);
    record(history.filter((u) => u.index !== slot));
    preview("");
  }
  const retryButton = (
    <button onClick={retryMaps}>{t("إعادة الفحص", "Retry")}</button>
  );
  const sample = (f: Face) => (
    <div
      className="coverageSample"
      dir={s.dir}
      style={{ fontFamily: family(f.font), fontWeight: f.w }}
    >
      {isolate(s.text)}
    </div>
  );
  return (
    <>
      <button
        className="coverageOpen"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          choose(0);
          show(true);
        }}
      >
        <ScanText />
        {label}
      </button>
      {open && (
        <dialog
          className="coverageDialog"
          ref={modal}
          aria-labelledby="coverageHeading"
          onCancel={(e) => {
            e.preventDefault();
            hide();
          }}
        >
          <div className="coverageHead">
            <h2 id="coverageHeading">{label}</h2>
            <button
              type="button"
              className="icon"
              aria-label={t("إغلاق", "Close")}
              onClick={hide}
            >
              <X />
            </button>
          </div>
          <div className="coverageBody">
            {slots.length > 1 && (
              <div className="coverageTabs">
                {slots.map((f, i) => {
                  const item = check(f);
                  return (
                    <button
                      key={i}
                      aria-pressed={i === slot}
                      onClick={() => {
                        choose(i);
                        preview("");
                      }}
                    >
                      <bdi>
                        {n(i + 1)} · {name(f.font)}
                      </bdi>
                      {item?.kind === "ready" ? (
                        item.lost ? (
                          <span>
                            {n(item.missing.length)} {t("ناقص", "missing")}
                          </span>
                        ) : (
                          <Check />
                        )
                      ) : item?.kind === "unreadable" ? (
                        <TriangleAlert />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
            <label className="coverageText">
              {t("نص العينة", "Sample text")}
              <textarea
                dir={s.dir}
                rows={1}
                maxLength={300}
                value={s.text}
                onChange={(e) => {
                  write(e.target.value);
                  preview("");
                }}
                placeholder={t("اكتب عيّنتك هنا", "Type a sample")}
              />
            </label>
            <div className="coverageInfo">
              <strong>
                <bdi>{familyLabel(face)}</bdi>
              </strong>
              {undo && !locked && (
                <button onClick={rollback}>
                  <Undo2 />
                  {t("تراجع عن الاستبدال", "Undo replacement")}
                </button>
              )}
            </div>
            {locked && (
              <p>
                {t(
                  "العينة مثبّتة. ألغِ التثبيت في المقارنة لتغيير الخط.",
                  "Pinned sample. Unpin in Compare to replace the font.",
                )}
              </p>
            )}
            <div className="coverageState" aria-live="polite">
              {!report ? (
                t("جارٍ قراءة ملفات الخطوط…", "Reading font files…")
              ) : report.kind === "empty" ? (
                t("أدخل نصًا قابلًا للفحص.", "Enter text to check.")
              ) : report.kind === "unreadable" ? (
                <div className="coverageError" role="alert">
                  <TriangleAlert />
                  {t(
                    "تعذّرت قراءة ملف الخط. التغطية غير معروفة.",
                    "Cannot read this font file. Coverage is unknown.",
                  )}
                  {retryButton}
                </div>
              ) : (
                <div className="coverageSummary">
                  <div className={report.lost ? "shortfall" : "covered"}>
                    {report.lost ? <TriangleAlert /> : <Check />}
                    {report.lost
                      ? t("محارف غير مغطّاة", "Missing characters")
                      : t("كل المحارف مغطّاة", "All characters covered")}
                  </div>
                  <span>
                    {t("محارف مختلفة", "Distinct")} <b>{n(report.distinct)}</b>
                  </span>
                  <span>
                    {t("غير مغطّاة", "Missing")}{" "}
                    <b>{n(report.missing.length)}</b>
                  </span>
                  <span>
                    {t("مرات التكرار", "Missing instances")}{" "}
                    <b>{n(report.lost)}</b>
                  </span>
                </div>
              )}
            </div>
            {result && (
              <>
                {!!result.lost && (
                  <ul
                    className="missingGlyphs"
                    aria-label={t("المحارف غير المغطّاة", "Missing characters")}
                    tabIndex={result.missing.length > 6 ? 0 : undefined}
                  >
                    {result.missing.map(({ code, point, count, char }) => (
                      <li key={point}>
                        <span className="glyph" dir="ltr">
                          {/\p{M}/u.test(char)
                            ? "◌" + char
                            : /\p{Zs}/u.test(char)
                              ? "␣"
                              : char}
                        </span>
                        <code dir="ltr">{code}</code>
                        <bdi dir="ltr">× {n(count)}</bdi>
                      </li>
                    ))}
                  </ul>
                )}
                {pick ? (
                  <div className="fontChoice">
                    <div className="choiceTitle">
                      <strong>
                        {t("اقتراح من المكتبة", "Suggested font")}
                      </strong>
                      <select
                        value={faceKey(pick)}
                        aria-label={t("الخط المقترح", "Suggested font")}
                        onChange={(e) => preview(e.target.value)}
                      >
                        {suggestions.map((a) => (
                          <option key={faceKey(a)} value={faceKey(a)}>
                            {familyLabel(a)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="coverageProofs">
                      <section>
                        <small>
                          {t("الحالي", "Current")} ·{" "}
                          <bdi>{name(face.font)}</bdi>
                        </small>
                        {sample(face)}
                      </section>
                      <section>
                        <small>
                          {t("المقترح", "Suggested")} ·{" "}
                          <bdi>{name(pick.font)}</bdi>
                        </small>
                        {sample(pick)}
                      </section>
                    </div>
                    <div className="coverageAction">
                      <span>
                        {pick.remaining
                          ? t("محارف ستبقى غير مغطّاة", "Still missing") +
                            " · " +
                            n(pick.remaining)
                          : t(
                              "يغطي جميع محارف العيّنة",
                              "Covers the entire sample",
                            )}
                        {leftover?.kind === "ready" && leftover.lost > 0 && (
                          <code className="remainingCodes" dir="ltr">
                            {leftover.missing
                              .map((item) => item.code)
                              .join(" · ")}
                          </code>
                        )}
                      </span>
                      <button disabled={locked} className="red" onClick={apply}>
                        <ArrowLeftRight />
                        {t("تطبيق الخط", "Apply font")}
                      </button>
                    </div>
                  </div>
                ) : result.lost ? (
                  <p>
                    {t(
                      "لا يوجد ضمن الملفات المقروءة خط مدمج يحسّن التغطية دون فقد محارف أخرى.",
                      "No readable bundled font improves coverage without losing other characters.",
                    )}
                  </p>
                ) : (
                  sample(face)
                )}
                {source?.failures.length ? (
                  <div className="coverageError">
                    {t(
                      "لم تُقرأ بعض ملفات الاقتراحات.",
                      "Some candidate files were unavailable.",
                    )}
                    {retryButton}
                  </div>
                ) : null}
              </>
            )}
            <p className="coverageNote">
              {t(
                "يفحص التقرير خريطة محارف الملف، وقد يعرض المتصفّح خطًا بديلًا للرمز الناقص. لا تضمن التغطية صحة اتصال الحروف أو مواضع التشكيل.",
                "Coverage checks the font map. Your browser may show fallback glyphs. Coverage cannot confirm joining or mark placement.",
              )}
            </p>
          </div>
        </dialog>
      )}
    </>
  );
}
