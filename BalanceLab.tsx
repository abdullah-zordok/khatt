import { useLayoutEffect, useRef, useState } from "react";
import { WrapText, Copy, Check, ArrowLeft, ArrowRight } from "lucide-react";
import { css, fonts, sampleRules, type Spec, type WrapMethod } from "./domain";
import { readLines, sameWidths } from "./balanceMetrics";
import { loadFaces } from "./WrapProof";
import "./balance.css";

export type BalanceSelection = { open: boolean; slot: number; choice: number };
type Props = {
  selection: BalanceSelection;
  select: (next: BalanceSelection) => void;
  samples: Spec[];
  width: number;
  retry: number;
  en: boolean;
  copy: (value: string) => void;
};
const methods: WrapMethod[] = ["wrap", "balance"];
export default function BalanceLab({
  samples,
  width,
  retry,
  en,
  copy,
  selection,
  select,
}: Props) {
  const { open, slot, choice } = selection;
  const i = Math.min(slot, samples.length - 1),
    s = samples[i];
  const supported =
    typeof CSS !== "undefined" && CSS.supports("text-wrap", "balance");
  const active = supported ? choice : 0;
  const t = (a: string, b: string) => (en ? b : a);
  const name = (v: Spec) => (en ? fonts[v.font].en : fonts[v.font].ar);
  const labels = [t("عادي", "Normal"), t("متوازن", "Balanced")];
  const key = JSON.stringify([s, width, retry, supported, open]);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [result, report] = useState<{
    key: string;
    data?: ReturnType<typeof readLines>[];
  }>();
  const empty = !s.text
    .replace(/[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/gu, "")
    .trim();
  useLayoutEffect(() => {
    let live = true;
    report(undefined);
    if (!open || empty) return;
    const nodes = refs.current.slice(0, supported ? 2 : 1);
    nodes.forEach((node, j) => {
      node!.style.cssText =
        sampleRules(s, methods[j]) + "width:" + width + "px;";
      node!.parentElement?.scrollTo(0, 0);
    });
    loadFaces(s)
      .then(() => {
        if (!live) return;
        const data = nodes.map((node) => readLines(node!));
        report({ key, data });
      })
      .catch(() => {
        if (live) report({ key });
      });
    return () => {
      live = false;
    };
  }, [key]);
  const [wide, resize] = useState(false);
  useLayoutEffect(() => {
    const pan = refs.current[0]?.parentElement;
    if (!open || !pan) return;
    const ro = new ResizeObserver(() => resize(pan.clientWidth < width));
    ro.observe(pan);
    return () => ro.disconnect();
  }, [open, width]);
  function panBy(sign: number) {
    const el = refs.current[active]?.parentElement;
    if (el) el.scrollBy({ left: sign * el.clientWidth * 0.72 });
  }
  const current = result?.key === key ? result : null;
  const data = current?.data,
    a = data?.[0].stats,
    b = data?.[1]?.stats;
  const equal = a && b && sameWidths(a.widths, b.widths);
  const message = empty
    ? t("اكتب عنوانًا للمقارنة", "Enter a title to compare")
    : !current
      ? t("تحميل الخط…", "Loading font…")
      : !data
        ? t(
            "تعذّر تحميل الخط أو قياسه. أعد المحاولة من البروفة.",
            "Font or measurement unavailable. Retry from the proof.",
          )
        : !supported
          ? t(
              "المتصفح لا يدعم الموازنة. الالتفاف العادي متاح.",
              "Balance is unsupported. Normal wrapping is available.",
            )
          : !a || !b
            ? t(
                "تعذّر تحديد عرض السطور بدقة.",
                "Line widths could not be measured reliably.",
              )
            : equal
              ? t(
                  "لا فرق في عروض الأسطر بعد التقريب.",
                  "No difference in rounded line widths.",
                )
              : t("تغيّر عرض السطر الأخير", "Last line change");
  const delta = a && b ? Math.round(b.last) - Math.round(a.last) : 0;
  return (
    <div className="balanceLab">
      <button
        className="balanceToggle"
        aria-expanded={open}
        onClick={() => select({ ...selection, open: !open })}
      >
        <WrapText />
        {t("مقارنة التفاف العنوان", "Compare line wrapping")}
      </button>
      {open && (
        <div className="balancePanel">
          <div className="balanceTools">
            <select
              aria-label={t("خط التجربة", "Test font")}
              value={i}
              onChange={(e) => select({ ...selection, slot: +e.target.value })}
            >
              {samples.map((v, k) => (
                <option key={k} value={k}>
                  {k + 1} · {name(v)}
                </option>
              ))}
            </select>
            <bdi dir="ltr">
              {width}px · {s.size}px / {s.line} · {s.w}
            </bdi>
          </div>
          <div className="balanceOptions">
            {labels.map((label, j) => (
              <button
                key={j}
                disabled={j === 1 && !supported}
                aria-pressed={active === j}
                onClick={() => select({ ...selection, choice: j })}
              >
                {active === j && <Check />}
                {label}
              </button>
            ))}
          </div>
          <div className="balanceGrid" data-supported={supported}>
            {methods.slice(0, supported ? 2 : 1).map((method, j) => {
              const metric = data?.[j],
                stats = metric?.stats;
              return (
                <div
                  key={method}
                  className="balanceCard"
                  data-active={j === active}
                >
                  <div className="balanceName">
                    <strong>{labels[j]}</strong>
                    <bdi dir="ltr">text-wrap: {method}</bdi>
                  </div>
                  <div
                    className="balancePan"
                    dir={s.dir}
                    role="region"
                    aria-label={labels[j]}
                    tabIndex={0}
                    onScroll={(e) => {
                      const other = refs.current[1 - j]?.parentElement;
                      if (
                        other &&
                        Math.abs(
                          other.scrollLeft - e.currentTarget.scrollLeft,
                        ) > 1
                      )
                        other.scrollLeft = e.currentTarget.scrollLeft;
                    }}
                    style={{
                      visibility: metric ? undefined : "hidden",
                      maxHeight: metric ? undefined : 0,
                    }}
                  >
                    <div
                      className="balanceText"
                      ref={(el) => {
                        refs.current[j] = el;
                      }}
                      dir={s.dir}
                      lang={s.dir === "rtl" ? "ar" : "en"}
                    >
                      {s.text}
                    </div>
                  </div>
                  {metric && (
                    <div className="balanceMetrics">
                      <span>
                        {t("الأسطر", "Lines")}
                        <b>{metric.lines}</b>
                      </span>
                      <span>
                        {t("آخر سطر", "Last line")}
                        <bdi dir="ltr">
                          {stats ? Math.round(stats.last) + " px" : "—"}
                        </bdi>
                      </span>
                      <span>
                        {t("التفاوت", "Spread")}
                        <bdi dir="ltr">
                          {stats ? Math.round(stats.spread) + " px" : "—"}
                        </bdi>
                      </span>
                    </div>
                  )}
                  {!!metric?.overflow && (
                    <span className="balanceWarning">
                      {t("تجاوز أفقي", "Overflow")}{" "}
                      <bdi dir="ltr">{metric.overflow} px</bdi>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {wide && data && (
            <div className="balanceNav" dir="ltr">
              <button
                aria-label={t("حرّك لليسار", "Scroll left")}
                onClick={() => panBy(-1)}
              >
                <ArrowLeft />
              </button>
              <span dir={en ? "ltr" : "rtl"}>
                {t("تمرير البروفة", "Scroll proof")} ·{" "}
                <bdi dir="ltr">{width} px</bdi>
              </span>
              <button
                aria-label={t("حرّك لليمين", "Scroll right")}
                onClick={() => panBy(1)}
              >
                <ArrowRight />
              </button>
            </div>
          )}
          <div className="balanceFoot">
            <span role="status">
              {a && b && !equal && !delta
                ? t("اختلاف في الأسطر السابقة فقط", "Only earlier lines differ")
                : message}{" "}
              {a && b && !equal && !!delta && (
                <bdi dir="ltr">
                  {delta > 0 ? "+" : ""}
                  {delta} px
                </bdi>
              )}
            </span>
            <button
              className="balanceCopy dark"
              disabled={!data}
              onClick={() => copy(css(s, methods[active]))}
            >
              <Copy />
              {t("نسخ CSS", "Copy CSS")} · {labels[active]}
            </button>
          </div>
          <p>
            {t(
              "التفاوت هو الفرق بين أطول سطر وأقصره. العروض تقريبية وتستثني مسافات الأطراف. قد يبقي المتصفح بعض الأسطر كما هي.",
              "Spread is the longest minus the shortest line. Widths are approximate and exclude edge spaces. The browser may leave lines unchanged.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
