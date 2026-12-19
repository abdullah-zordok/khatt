import { useState, useLayoutEffect, useRef } from "react";
import { family, fonts } from "./domain";
import { type Recipe } from "./recipes";
import { systemDefault, typeScale } from "./system";
import { measureBlock } from "./wrapMetrics";

export default function UIProof({
  recipe,
  en,
  ready,
}: {
  recipe: Recipe;
  en: boolean;
  ready: boolean;
}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const [text, setText] = useState("مَوَاعِيدُ الرِّحْلَاتِ · 24h / ١٢٣");
  const [role, setRole] = useState(2),
    [width, setWidth] = useState(320);
  const s = typeScale({ ...systemDefault, recipe, width })[role];
  const style = {
    fontFamily: family(s.font),
    fontWeight: s.w,
    fontSize: s.px,
    lineHeight: s.line,
  };
  const view = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<
    { lines: number; overflow: number; ink: boolean }[]
  >([]);
  useLayoutEffect(() => {
    if (!ready || !view.current || !text.trim()) {
      setResults([]);
      return;
    }
    const ctx = document.createElement("canvas").getContext("2d")!;
    setResults(
      Array.from(
        view.current.querySelectorAll<HTMLElement>(".proofText"),
        (el, i) => {
          const css = getComputedStyle(el);
          ctx.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
          const box = ctx.measureText(el.textContent || "");
          const baseline =
            el.querySelector("i")!.getBoundingClientRect().top -
            el.parentElement!.getBoundingClientRect().top;
          const height = el.parentElement!.clientHeight;
          return {
            ...measureBlock(el),
            ink:
              i < 2 &&
              (baseline < box.actualBoundingBoxAscent ||
                baseline + box.actualBoundingBoxDescent > height ||
                el.getBoundingClientRect().height > height),
          };
        },
      ),
    );
  }, [recipe, text, width, role, ready]);
  const roles = [
    t("رئيسي", "Headline"),
    t("فرعي", "Subheading"),
    t("متن", "Body"),
    t("تعليق", "Caption"),
  ];
  return (
    <section className="proofLayout">
      <div className="labTools">
        <h1>{t("اختبار الواجهة", "UI proof")}</h1>
        <label>
          {t("عينة النص", "Sample")}
          <input
            dir="auto"
            value={text}
            maxLength={300}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label>
          {t("الدور الطباعي", "Type role")}
          <select value={role} onChange={(e) => setRole(+e.target.value)}>
            {roles.map((r, i) => (
              <option key={r} value={i}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("عرض العنصر", "Element width")} <bdi>{width} px</bdi>
          <input
            type="range"
            min={160}
            max={720}
            step={10}
            value={width}
            onChange={(e) => setWidth(+e.target.value)}
          />
        </label>
        <p>
          <bdi>
            {en ? fonts[s.font].en : fonts[s.font].ar} · {s.w} ·{" "}
            {s.px.toFixed(1)} px
          </bdi>
        </p>
        <small>
          {t(
            "الزر والحقل بسطر واحد. نفحص حدود الحبر تقديريًا، وراجع مواضع التشكيل بصريًا. مرّر العينة العريضة لرؤيتها كاملة.",
            "Button and field use one line. Ink bounds are estimates. Inspect marks visually. Scroll wide samples to see the full width.",
          )}
        </small>
      </div>
      <div ref={view} className="proofCases" aria-live="polite">
        {!text.trim() ? (
          <p>{t("اكتب نصًا للاختبار", "Enter a sample")}</p>
        ) : (
          ready &&
          [t("زر", "Button"), t("حقل", "Field"), t("عنوان", "Heading")].map(
            (label, i) => {
              const m = results[i],
                bad = m && (m.ink || m.overflow > 0);
              return (
                <article key={i}>
                  <div className="caseTitle">
                    <b>{label}</b>
                    {m && (
                      <span className={bad ? "labWarning" : ""}>
                        {i === 2
                          ? t("الأسطر ", "Lines ") + m.lines + " · "
                          : ""}
                        {m.overflow
                          ? t("تجاوز أفقي ", "Overflow ") + m.overflow + " px"
                          : !m.ink
                            ? t("يتّسع", "Fits")
                            : ""}
                        {m.ink && t(" قص رأسي محتمل", " Vertical clip risk")}
                      </span>
                    )}
                  </div>
                  <div
                    className="proofScroll"
                    tabIndex={0}
                    aria-label={label}
                    dir={recipe.dir}
                  >
                    <div className={"example" + i} style={{ width }}>
                      <div className="proofText" style={style}>
                        <i />
                        {text}
                      </div>
                    </div>
                  </div>
                </article>
              );
            },
          )
        )}
      </div>
    </section>
  );
}
