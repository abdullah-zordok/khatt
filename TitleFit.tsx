import { useLayoutEffect, useRef, useState } from "react";
import { fonts, sampleRules, type Spec } from "./domain";
import { fitTitle, fits, largest, smallest } from "./fitTitle";
import { loadFaces } from "./WrapProof";
import { Scan, Undo2 } from "lucide-react";
import "./titleFit.css";

function Live({ s, width }: { s: Spec; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current!.style.cssText = sampleRules(s) + "width:" + width + "px;";
  }, [s, width]);
  return (
    <div className="fitPan" dir={s.dir} tabIndex={0}>
      <div
        className="wrapText fitText"
        dir={s.dir}
        lang={s.dir === "rtl" ? "ar" : "en"}
        ref={ref}
      >
        {s.text}
      </div>
    </div>
  );
}
type Plan = Awaited<ReturnType<typeof fitTitle>>;
type Props = {
  en: boolean;
  sync: boolean;
  width: number;
  limit: number;
  retry: number;
  samples: Spec[];
  commit: (sizes: number[]) => void;
};
export default function TitleFit({
  en,
  sync,
  width,
  limit,
  retry,
  samples,
  commit,
}: Props) {
  const t = (a: string, b: string) => (en ? b : a);
  const current = samples.map((s) => s.size);
  const stamp = (sizes: number[]) =>
    JSON.stringify([
      width,
      limit,
      sync,
      retry,
      samples.map((s, i) => ({ ...s, size: sizes[i] })),
    ]);
  const key = stamp(current);
  const job = useRef<AbortController | null>(null);
  const [plan, show] = useState<Plan>(),
    [working, progress] = useState(0),
    [error, fail] = useState(false);
  const [undo, save] = useState<{ key: string; sizes: number[] }>();
  const [include, select] = useState<boolean[]>([]);
  const [extra, test] = useState(false);
  const empty = !samples[0].text
    .replace(/[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/gu, "")
    .trim();
  function clear() {
    job.current?.abort();
    job.current = null;
    show(undefined);
    fail(false);
    progress(0);
    test(false);
  }
  useLayoutEffect(() => {
    clear();
    save((u) => (u?.key === key ? u : undefined));
    return () => job.current?.abort();
  }, [key]);
  async function measure() {
    if (empty || working) return;
    clear();
    const task = new AbortController();
    job.current = task;
    progress(largest);
    try {
      await Promise.all(samples.map(loadFaces));
      const result = await fitTitle(
        samples,
        width,
        limit,
        sync,
        task.signal,
        progress,
      );
      if (!task.signal.aborted) {
        select(result.answers.map(Boolean));
        show(result);
      }
    } catch {
      if (!task.signal.aborted) fail(true);
    } finally {
      if (!task.signal.aborted) progress(0);
    }
  }
  const next = current.map((n, i) =>
    include[i] ? (plan?.answers[i]?.size ?? n) : n,
  );
  const changed = next.some((n, i) => n !== current[i]);
  const possible = plan?.answers.some(Boolean);
  const title = sync
    ? t("أكبر حجم مشترك", "Largest shared size")
    : t("أكبر حجم لكل خط", "Largest size per font");
  return (
    <div className="titleFit">
      <div className="fitBar">
        {!plan && !working && (
          <button className="findSize dark" disabled={empty} onClick={measure}>
            <Scan />
            {title}
          </button>
        )}
        {working > 0 && (
          <>
            <span role="status">
              {t("جارٍ القياس", "Measuring")} <bdi dir="ltr">{working} px</bdi>
            </span>
            <progress value={largest - working} max={largest - smallest} />
          </>
        )}
        {plan && (
          <strong>
            {title}
            {possible && sync && (
              <bdi dir="ltr">{plan.answers[0]!.size} px</bdi>
            )}
          </strong>
        )}
        {!working && !plan && (
          <span dir="ltr">
            {smallest} – {largest} px
          </span>
        )}
        {(!!working || plan) && (
          <button className="fitCancel" onClick={clear}>
            {t("إلغاء", "Cancel")}
          </button>
        )}
        {undo && undo.key === key && !working && !plan && (
          <button
            className="fitUndo"
            onClick={() => {
              commit(undo.sizes);
              save(undefined);
            }}
          >
            <Undo2 />
            {t("تراجع", "Undo")}
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {t(
            "تعذّر القياس. تحقّق من تحميل الخطوط في البروفة.",
            "Measurement failed. Check font loading in the proof.",
          )}
        </p>
      )}
      {plan && !possible && (
        <p className="fitImpossible" role="status">
          {t(
            "لا حجم ملائم ضمن النطاق. زد العرض أو حدّ الأسطر.",
            "No size fits. Increase the width or line limit.",
          )}
        </p>
      )}
      {plan && possible && (
        <>
          <div className="fitContext">
            <span>
              {extra
                ? t("تجربة زيادة بكسل", "Testing one pixel larger")
                : t("معاينة قبل التطبيق", "Preview before applying")}
            </span>
            <span>
              <bdi dir="ltr">{width} px</bdi> · {t("حدّ الأسطر", "Line limit")}{" "}
              {limit}
            </span>
          </div>
          <div className="fitRows">
            {plan.answers.map((a, i) => {
              const s = samples[i],
                name = en ? fonts[s.font].en : fonts[s.font].ar;
              const constrained = !!(a?.larger && !fits(a.larger, limit));
              const box = extra && a?.larger ? a.larger : a?.after;
              const size = a && extra && a.larger ? a.size + 1 : a?.size;
              return (
                <div
                  className="fitCard"
                  key={i}
                  data-size={a?.size}
                  data-limit={constrained}
                  data-test={extra && constrained}
                >
                  <div className="fitName">
                    {!sync && a ? (
                      <label>
                        <input
                          type="checkbox"
                          checked={include[i]}
                          onChange={() =>
                            select(include.map((v, j) => (i === j ? !v : v)))
                          }
                        />
                        {name}
                      </label>
                    ) : (
                      <strong>{name}</strong>
                    )}
                    {sync && constrained && (
                      <small>{t("الخط المقيّد", "Limiting font")}</small>
                    )}
                  </div>
                  {a && box && size ? (
                    <>
                      <Live s={{ ...s, size }} width={width} />
                      <div className="fitData">
                        <bdi dir="ltr">
                          {s.size} → {size} px ({size > s.size ? "+" : ""}
                          {size - s.size})
                        </bdi>
                        <span>
                          {t("أسطر", "Lines")}{" "}
                          <bdi dir="ltr">
                            {plan.before[i].lines} → {box.lines}
                          </bdi>
                        </span>
                      </div>
                      {!!box.overflow && (
                        <span>
                          {t("تجاوز أفقي", "Overflow")}{" "}
                          <bdi dir="ltr">{box.overflow} px</bdi>
                        </span>
                      )}
                    </>
                  ) : (
                    <p>{t("لا حجم ملائم", "No size fits")}</p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="fitFoot">
            {plan.answers.some((a) => a?.larger) && (
              <button
                className="fitExtra"
                aria-pressed={extra}
                onClick={() => test(!extra)}
              >
                {extra
                  ? t("عرض الاقتراح", "Show suggestion")
                  : t("جرّب زيادة بكسل", "Try 1 px more")}
              </button>
            )}
            {!changed && (
              <span>{t("لا تغيير في الحجم", "No size change")}</span>
            )}
            <button
              className="red fitApply"
              disabled={!changed || extra}
              onClick={() => {
                if (!job.current || job.current.signal.aborted) return;
                save({ key: stamp(next), sizes: current });
                clear();
                commit(next);
              }}
            >
              {t("تطبيق", "Apply")}
            </button>
          </div>
          <div className="fitOriginal">
            {t("الأحجام الحالية", "Current sizes")}
          </div>
        </>
      )}
    </div>
  );
}
