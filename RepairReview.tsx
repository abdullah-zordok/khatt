import { useState, useEffect, useRef } from "react";
import { paint, repairPlan, sizes } from "./poster";
import type { Work } from "./projects";
import type { Spec } from "./domain";
import { ready } from "./draw";

type Props = {
  draft: Work;
  pair: Spec[] | null;
  selected: boolean[];
  clipped: boolean[];
  lost: string[];
  en: boolean;
  apply: (changes: Map<number, number>, excluded: number[]) => void;
  cancel: () => void;
};

function Proof({
  draft,
  pair,
  format,
  scale,
}: {
  draft: Work;
  pair: Spec[];
  format: number;
  scale: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    paint(canvas.current!, { ...draft, format, scale }, pair);
  }, [draft, format, scale, pair]);
  return <canvas aria-hidden ref={canvas} />;
}
export default function RepairReview({
  draft,
  pair,
  selected,
  clipped,
  lost,
  en: initial,
  apply,
  cancel,
}: Props) {
  const [en, language] = useState(initial),
    [exclude, toggle] = useState(false);
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const [rows, show] = useState<ReturnType<typeof repairPlan>>();
  const [failed, fail] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    if (!pair) return;
    let stopped = false;
    Promise.all(pair.map(ready))
      .then(() => {
        if (stopped) return;
        const scratch = document.createElement("canvas");
        show(
          repairPlan(
            draft.scales,
            selected,
            clipped,
            (format, scale) =>
              !paint(scratch, { ...draft, format, scale }, pair, true),
          ),
        );
      })
      .catch(() => {
        if (!stopped) fail(true);
      });
    return () => {
      stopped = true;
    };
  }, [draft, pair, selected, clipped]);
  const changes = new Map<number, number>(),
    impossible: number[] = [];
  rows?.forEach(({ i, after }) =>
    after === null ? impossible.push(i) : changes.set(i, after),
  );
  const formats = en ? ["Square", "Story", "Wide"] : ["مربّع", "قصّة", "أفقي"];
  const locale = { lang: en ? "en" : "ar", dir: en ? "ltr" : "rtl" };
  return (
    <>
      <div className="packHead" {...locale}>
        <h2 ref={heading} tabIndex={-1} id="repairHeading">
          {t("إصلاح القص", "Fix clipping")}
        </h2>
        <button className="repairLang" onClick={() => language(!en)}>
          {en ? "العربية" : "EN"}
        </button>
      </div>
      <div className="packBody repairBody" {...locale}>
        <p>
          {t(
            "يتغيّر مقياس النص في المسودة فقط. يبقى المشروع المحفوظ كما هو.",
            "Only the draft’s text scale changes. Your saved project stays intact.",
          )}
        </p>
        {lost.length > 0 && (
          <p className="packProblem">
            {t("محارف ناقصة", "Missing glyphs")}{" "}
            <bdi dir="ltr">
              {lost.slice(0, 5).join(" · ")}
              {lost.length > 5 ? " …" : ""}
            </bdi>
          </p>
        )}
        {!pair || failed ? (
          <p role="alert">
            {t(
              "تعذّر القياس. تحقّق من الخط.",
              "Measurement failed. Check the font.",
            )}
          </p>
        ) : !rows ? (
          <p role="status">{t("جارٍ القياس…", "Measuring…")}</p>
        ) : (
          <>
            <div className="repairGrid">
              {rows.map(({ i, before, after }) => (
                <article key={i} data-format={i}>
                  <h3>
                    {formats[i]} <bdi dir="ltr">{sizes[i].join(" × ")}</bdi>
                  </h3>
                  <div>
                    {[before, after ?? 30].map((scale, j) => (
                      <figure key={j}>
                        <Proof
                          draft={draft}
                          pair={pair}
                          format={i}
                          scale={scale}
                        />
                        <figcaption data-ok={!!j && after !== null}>
                          {j
                            ? after === null
                              ? t("الحد الأدنى", "Minimum")
                              : t("بعد", "After")
                            : t("قبل", "Before")}{" "}
                          <bdi dir="ltr">{scale}%</bdi>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                  {after === null && (
                    <p className="packProblem">
                      {t(
                        "يستمر القص عند 30%. لن يتغير هذا المقاس.",
                        "Still clipped at 30%. This size will stay unchanged.",
                      )}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </div>
      {pair && !failed && impossible.length > 0 && (
        <label {...locale} className="repairExclude">
          <input
            type="checkbox"
            checked={exclude}
            onChange={(e) => toggle(e.target.checked)}
          />
          {t(
            "استبعد من الحزمة ما تعذّر إصلاحه",
            "Exclude unfixable sizes from the pack",
          )}{" "}
          ({impossible.length})
        </label>
      )}
      <div className="packBottom" {...locale}>
        <button className="repairCancel" onClick={cancel}>
          {t("إلغاء", "Cancel")}
        </button>
        <button
          className="red repairApply"
          disabled={!pair || failed || (!changes.size && !exclude)}
          onClick={() => apply(changes, exclude ? impossible : [])}
        >
          {exclude
            ? changes.size
              ? t("تطبيق واستبعاد", "Apply & exclude")
              : t("استبعاد فقط", "Exclude only")
            : t("تطبيق الضبط", "Apply fit") + " (" + changes.size + ")"}
        </button>
      </div>
    </>
  );
}
