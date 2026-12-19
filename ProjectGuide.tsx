import { useState, useEffect } from "react";
import { family, fonts, variable } from "./domain";
import { ready } from "./draw";
import {
  defaults,
  readRecipes,
  resolveRecipe,
  parseRecipe,
  type Recipe,
} from "./recipes";
import { systemCSS, systemDefault, typeScale } from "./system";
import "./guide.css";

const key = "khatt-project-guide-v1";
const sample = "بَيْنَ السُّطُورِ حِكَايَةٌ — Design 2026";
function readGuide(): Recipe {
  try {
    const value = parseRecipe(JSON.parse(localStorage.getItem(key) || "null"));
    resolveRecipe(value);
    return value;
  } catch {
    return defaults;
  }
}

export default function ProjectGuide({
  en,
  copy,
}: {
  en: boolean;
  copy: (value: string) => void;
}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const [recipe, setRecipe] = useState(readGuide);
  const [previous, setPrevious] = useState<Recipe>();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const specs = resolveRecipe(recipe);
  const heading = specs[0];
  const body = specs[1];
  const available = readRecipes();
  const font = fonts[heading.font];
  const weights = variable(heading.font)
    ? [
        ...new Set([
          heading.w,
          ...font.range,
          ...Array.from({ length: 10 }, (_, i) => (i + 1) * 100).filter(
            (w) => w >= font.range[0] && w <= font.range[1],
          ),
        ]),
      ].sort((a, b) => a - b)
    : font.range;
  const update = (value: Recipe) => {
    setPrevious(recipe);
    setRecipe(value);
    setMessage("");
  };
  const config = { ...systemDefault, recipe };
  const styles = typeScale(config);
  const css =
    systemCSS(config) +
    "\n\n.khatt-button {\n  font-family: " +
    family(body.font) +
    ";\n  font-weight: " +
    body.w +
    ";\n  font-size: 16px;\n  line-height: " +
    body.line +
    ";\n  font-synthesis: none;\n}";
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    Promise.all(specs.map(ready)).then(
      () => {
        if (active) setLoading(false);
      },
      () => {
        if (active) {
          setLoading(false);
          setError(true);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [recipe]);
  return (
    <section className="projectGuide">
      <h1>{t("دليل خطوط المشروع", "Project type guide")}</h1>
      <div className="guideControls">
        <label>
          {t("توليفة محفوظة", "Saved pairing")}
          <select
            value=""
            onChange={(e) => {
              const next = available[Number(e.target.value)];
              try {
                resolveRecipe(next);
                update(next);
              } catch {
                setMessage(
                  t(
                    "الخط غير متاح. استورد الخط الأصلي.",
                    "Font unavailable. Import the original font.",
                  ),
                );
              }
            }}
          >
            <option value="" disabled>
              {recipe.title || t("اختيار توليفة", "Choose pairing")}
            </option>
            {available.map((r, i) => (
              <option key={i} value={i}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        {!available.length && (
          <p>
            {t(
              "احفظ توليفة في صفحة التوليف أولًا، أو استخدم النموذج الحالي.",
              "Save a pairing on the pairing page, or use the current sample.",
            )}
          </p>
        )}
        <label>
          {t("وزن العنوان", "Heading weight")}
          <select
            value={heading.w}
            onChange={(e) =>
              update({
                ...recipe,
                parts: recipe.parts.map((p, i) =>
                  i === 0 ? { ...p, w: +e.target.value } : p,
                ),
              })
            }
          >
            {weights.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <button
            disabled={!previous}
            onClick={() => {
              if (previous) {
                setRecipe(previous);
                setPrevious(undefined);
                setMessage("");
              }
            }}
          >
            {t("تراجع", "Undo")}
          </button>
          <button
            className="dark"
            onClick={() => {
              try {
                localStorage.setItem(key, JSON.stringify(recipe));
                setMessage(t("حُفظ الدليل", "Guide saved"));
              } catch {
                setMessage(t("تعذر الحفظ", "Could not save guide"));
              }
            }}
          >
            {t("حفظ الدليل", "Save guide")}
          </button>
          <button
            className="outline"
            disabled={loading || error}
            onClick={() => copy(css)}
          >
            {t("نسخ CSS", "Copy CSS")}
          </button>
        </div>
        <p role="status">{message}</p>
      </div>
      {loading && <p role="status">{t("تحميل الخطوط…", "Loading fonts…")}</p>}
      {error && (
        <p role="alert">{t("تعذر تحميل الخطوط", "Could not load fonts")}</p>
      )}
      {!loading && !error && (
        <div
          className="guidePreview"
          style={{ color: recipe.ink, background: recipe.paper }}
          dir="rtl"
        >
          <small>{t("العنوان", "Heading")}</small>
          <h2
            style={{
              fontFamily: family(heading.font),
              fontWeight: heading.w,
              fontSize: styles[0].fluid,
              lineHeight: heading.line,
            }}
          >
            {sample}
          </h2>
          <small>{t("المتن", "Body")}</small>
          <p
            style={{
              fontFamily: family(body.font),
              fontWeight: body.w,
              fontSize: styles[2].fluid,
              lineHeight: body.line,
            }}
          >
            {sample} · هٰذَا نَصٌّ لِلتَّجْرِبَةِ.
          </p>
          <small>{t("الأزرار", "Buttons")}</small>
          <span
            className="guideExample"
            style={{
              fontFamily: family(body.font),
              fontWeight: body.w,
              lineHeight: body.line,
            }}
          >
            اِبْدَأ الآن · Start
          </span>
        </div>
      )}
    </section>
  );
}
