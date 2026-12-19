import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { family, fonts, variable } from "./domain";
import { ready } from "./draw";
import { retryFailedFonts } from "./fontLoading";
import {
  defaults,
  readRecipes,
  resolveRecipe,
  parseRecipe,
  type Recipe,
} from "./recipes";
import { systemCSS, systemDefault, typeScale } from "./system";
import { addFont } from "./local";
import { missing } from "./library";
import SubtitleLab from "./SubtitleLab";
import UIProof from "./UIProof";
import "./guide.css";

const NumberProof = lazy(() => import("./NumberProof"));
const BatchProof = lazy(() => import("./BatchProof"));
const key = "khatt-project-guide-v1";
const sample = "بَيْنَ السُّطُورِ حِكَايَةٌ — Design 2026";
function readGuide() {
  try {
    const raw = localStorage.getItem(key);
    const data = raw === null ? null : JSON.parse(raw);
    return {
      raw,
      value: raw === null ? defaults : parseRecipe(data),
      revision: Number.isSafeInteger(data?.revision)
        ? data.revision
        : raw
          ? 1
          : 0,
    };
  } catch {
    return null;
  }
}

export default function ProjectGuide({
  en,
  copy,
  page,
  nav,
  labels,
  paths,
}: {
  page: number;
  nav: (index: number) => void;
  labels: string[];
  paths: string[];
  en: boolean;
  copy: (value: string) => void;
}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const [source, setSource] = useState(readGuide);
  const [recipe, setRecipe] = useState(source?.value ?? defaults);
  const [binding, setBinding] = useState(false);
  const [bindError, setBindError] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);
  const [previous, setPrevious] = useState<Recipe>();
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState<Recipe>();
  const [error, setError] = useState(false);
  const config = { ...systemDefault, recipe };
  const absent = missing(config);
  // A file loaded from another screen may exist but lack the saved weight.
  const specs = (() => {
    try {
      return resolveRecipe(recipe);
    } catch {
      return null;
    }
  })();
  const blocked = !specs;
  const loading = loaded !== recipe;
  useEffect(() => {
    let active = true;
    setError(false);
    setLoaded(undefined);
    if (specs && source)
      Promise.all(specs.map(ready)).then(
        () => {
          if (active) setLoaded(recipe);
        },
        () => {
          if (active) setError(true);
        },
      );
    return () => {
      active = false;
    };
  }, [recipe, blocked, retry, !!source]);
  async function reconnect(file: File) {
    if (lock.current) return;
    lock.current = true;
    setBinding(true);
    setBindError(false);
    try {
      await addFont(file, absent, recipe.parts);
    } catch {
      setBindError(true);
    } finally {
      lock.current = false;
      setBinding(false);
    }
  }
  const menu = (
    <div className="guideMenu" role="navigation" aria-label={labels[8]}>
      {paths.slice(8, 12).map((path, i) => (
        <a
          key={path}
          href={path}
          aria-current={
            page === 8 + i
              ? "page"
              : (page === 12 || page === 13) && i === 1
                ? "location"
                : undefined
          }
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              nav(8 + i);
            }
          }}
        >
          {labels[8 + i]}
        </a>
      ))}
    </div>
  );
  if (!source)
    return (
      <>
        {menu}
        <p role="alert">
          {t(
            "تعذرت قراءة الدليل. لم تُستبدل البيانات. تحقق من التخزين وأعد التحميل.",
            "Cannot read the guide. Data unchanged. Check storage and reload.",
          )}
        </p>
      </>
    );
  const sourceLine = (
    <div className="guideSource">
      <bdi>{recipe.title || t("توليفة خَطّ", "KHATT pairing")}</bdi> ·{" "}
      {source.revision
        ? t("إصدار ", "Version ") + source.revision
        : t("نموذج", "Sample")}
      {recipe !== source.value && t(" · غير محفوظ", " · Unsaved")}
    </div>
  );
  // Keep the same editor mounted while a new guide is waiting for its file.
  const lab = (css: string, active: boolean) => (
    <SubtitleLab
      key="cues"
      recipe={specs ? recipe : null}
      en={en}
      ready={active && !loading && !error}
      page={active ? page : -1}
      nav={nav}
      css={css}
      revision={source.revision}
      changed={recipe !== source.value}
    />
  );
  if (!specs)
    return (
      <div className="guideLab">
        {menu}
        {sourceLine}
        {lab("", false)}
        {!absent.length ? (
          <p className="invalidGuide" role="alert">
            {t(
              "الخط لا يدعم وزن الدليل المحفوظ. لم نغيّر البيانات. افتح الدليل من مصدره الصحيح ثم أعد التحميل.",
              "The font cannot provide the saved weight. Data unchanged. Restore a compatible guide and reload.",
            )}
          </p>
        ) : (
          <section className="relinkGuide">
            <h1>{t("أعد ربط خط الدليل", "Reconnect guide font")}</h1>
            <p>
              {t(
                "اختر الملف الأصلي المرخّص. تبقى الأوزان محفوظة، والملف لهذه الجلسة فقط.",
                "Select the licensed original. Weights are retained. File stays in this session.",
              )}
            </p>
            {recipe.parts
              .filter((p) => absent.includes(p.id))
              .map((p, i) => (
                <p dir="ltr" key={i}>
                  {p.id} · {p.w}
                </p>
              ))}
            <label>
              {t("اختيار الخط", "Choose font")}
              <input
                type="file"
                disabled={binding}
                accept=".ttf,.otf,.woff,.woff2"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void reconnect(file);
                }}
              />
            </label>
            {bindError && (
              <p role="alert">
                {t(
                  "ملف غير مطابق أو تعذرت قراءته. تحقق من الملف والوزن.",
                  "File unreadable or mismatched. Check file and weight.",
                )}
              </p>
            )}
            {binding && <p role="status">{t("جارٍ الفحص…", "Checking…")}</p>}
          </section>
        )}
      </div>
    );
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
  const status = error ? (
    <div role="alert">
      {t("تعذر تحميل الخطوط", "Could not load fonts")}
      <button
        onClick={() => {
          retryFailedFonts();
          setRetry((n) => n + 1);
        }}
      >
        {t("إعادة المحاولة", "Retry")}
      </button>
    </div>
  ) : loading ? (
    <p role="status">{t("تحميل الخطوط…", "Loading fonts…")}</p>
  ) : null;
  return (
    <div className="guideLab">
      {menu}
      {sourceLine}
      {status}
      {lab(css, true)}
      {[8, 9, 12, 13].includes(page) && (
        <div className="proofModes" role="navigation" aria-label={labels[9]}>
          {[9, 12, 13].map((id) => (
            <a
              key={id}
              href={paths[id]}
              aria-current={page === id ? "page" : undefined}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  nav(id);
                }
              }}
            >
              {id === 9
                ? t("عبارة واحدة", "Single phrase")
                : id === 12
                  ? t("مجموعة أزرار", "Button matrix")
                  : labels[13]}
            </a>
          ))}
        </div>
      )}
      {page === 13 && (
        <Suspense
          fallback={<p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
        >
          <NumberProof
            key={body.font + "-" + body.w}
            body={body}
            en={en}
            ready={!loading && !error}
            failed={error}
            revision={source.revision}
            modified={recipe !== source.value}
          />
        </Suspense>
      )}
      {page === 12 && (
        <Suspense
          fallback={<p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
        >
          <BatchProof
            key={body.font + "-" + body.w}
            body={body}
            en={en}
            ready={!loading && !error}
            failed={error}
            revision={source.revision}
            modified={recipe !== source.value}
          />
        </Suspense>
      )}
      {page === 9 && (
        <UIProof recipe={recipe} ready={!loading && !error} en={en} />
      )}
      {page === 8 && (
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
                disabled={loading || error || conflict}
                onClick={() => {
                  try {
                    const saved = readGuide();
                    if (!saved) throw Error();
                    if (saved.raw !== source.raw) {
                      setConflict(true);
                      return;
                    }
                    if (recipe !== source.value || source.raw === null) {
                      const revision = source.revision + 1;
                      const raw = JSON.stringify({ ...recipe, revision });
                      localStorage.setItem(key, raw);
                      setSource({ value: recipe, revision, raw });
                    }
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
            {conflict && (
              <div role="alert">
                {t(
                  "تغيّر الدليل في تبويب آخر.",
                  "Guide changed in another tab.",
                )}
                <button
                  onClick={() => {
                    const s = readGuide();
                    if (s) {
                      setSource(s);
                      update(s.value);
                      setConflict(false);
                    }
                  }}
                >
                  {t("فتح النسخة الأحدث", "Open latest version")}
                </button>
              </div>
            )}
          </div>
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
      )}
    </div>
  );
}
