import { useRef, useState } from "react";
import {
  fonts,
  family,
  weightMemory,
  variable,
  contrast,
  initial,
  local,
} from "./domain";
import {
  pairCSS,
  parseRecipe,
  resolveRecipe,
  readRecipes,
  type Recipe,
  type Part,
} from "./recipes";
import { Download, Copy, Bookmark, Trash2 } from "lucide-react";
type Props = {
  en: boolean;
  r: Recipe;
  set: (r: Recipe) => void;
  copy: (v: string) => void;
  text: string;
  importFont: () => void;
};
export default function RecipePanel({
  en,
  r,
  set,
  copy,
  text,
  importFont,
}: Props) {
  const t = (a: string, b: string) => (en ? b : a);
  const num = (n: number) =>
    n.toLocaleString(en ? "en" : "ar-EG", {
      useGrouping: false,
      maximumFractionDigits: 2,
    });
  const recall = useRef(weightMemory());
  const [saved, list] = useState(readRecipes);
  const [message, say] = useState("");
  const [deleting, confirm] = useState(-1);
  function persist(next: Recipe[]) {
    try {
      localStorage.setItem("khatt-recipes-v1", JSON.stringify(next));
      list(next);
      say(t("حُفظت التغييرات على الجهاز", "Saved on this device"));
    } catch {
      say(t("تعذّر الحفظ المحلي", "Local storage unavailable"));
    }
  }
  function restore(raw: unknown) {
    try {
      const value = parseRecipe(raw);
      resolveRecipe(value);
      set(value);
      say(t("استُعيدت الوصفة", "Recipe restored"));
    } catch (e) {
      const id = (e as Error).message;
      say(
        id && /^[a-z0-9.-]{1,80}$/.test(id)
          ? t(
              "الخط غير متاح. استورد الملف الأصلي ثم أعد المحاولة ",
              "Missing font. Import the original file and try again ",
            ) + id
          : t(
              "وصفة غير صالحة. بقيت الإعدادات السابقة.",
              "Invalid recipe. Settings unchanged.",
            ),
      );
    }
  }
  const samples = resolveRecipe(r);
  const ratio = contrast({ ...initial, ink: r.ink, paper: r.paper });
  const layout = r.layout;
  function update(i: number, p: Partial<Part>) {
    set({ ...r, parts: r.parts.map((a, j) => (i === j ? { ...a, ...p } : a)) });
  }
  const style = (i: number) => ({
    fontFamily: family(samples[i].font),
    fontSize: samples[i].size,
    fontWeight: samples[i].w,
    lineHeight: samples[i].line,
  });
  return (
    <section className="recipes">
      <div>
        <div className="row">
          {[t("خبر", "News"), t("منتج", "Product"), t("هاتف", "Mobile")].map(
            (l, i) => (
              <button
                key={i}
                aria-pressed={layout === i}
                onClick={() => set({ ...r, layout: i })}
              >
                {l}
              </button>
            ),
          )}
        </div>
        <article
          className={"pair p" + layout}
          dir={r.dir}
          style={{ color: r.ink, background: r.paper }}
        >
          <small>{t("نموذج تجريبي", "Demo sample")}</small>
          <h2 style={style(0)}>
            {text
              ? text
                  .split(/([A-Za-z0-9]+(?:[ \t]+\/[ \t]+[A-Za-z0-9]+)+)/g)
                  .map((part, i) =>
                    i % 2 ? (
                      <bdi
                        dir="ltr"
                        key={i}
                        style={{ display: "inline-block", maxWidth: "100%" }}
                      >
                        {part}
                      </bdi>
                    ) : (
                      part
                    ),
                  )
              : "—"}
          </h2>
          <div
            dir="auto"
            style={{
              ...style(1),
              textAlign: r.dir === "rtl" ? "right" : "left",
            }}
          >
            {layout === 1
              ? t(
                  "دفتر ورقي بغلاف أحمر وصفحات مسطّرة لتجارب الخطّ اليومية.",
                  "A red notebook with ruled pages for daily practice.",
                )
              : layout === 2
                ? t(
                    "حُفظت العيّنة. يمكنك العودة إليها من مجموعتك.",
                    "Sample saved. Revisit it in your collection.",
                  )
                : t(
                    "تفتح ورشة الطباعة أبوابها يوم السبت. يجرّب المشاركون صفّ الحروف يدويًّا، ثم يطبع كلٌّ منهم صفحته الأولى.",
                    "The print workshop opens Saturday. Visitors will set type by hand and print their first page.",
                  )}
          </div>
        </article>
        <p>
          {t("تباين النص", "Text contrast")} <bdi dir="ltr">{num(ratio)}:1</bdi>{" "}
          ·{" "}
          {ratio >= 4.5
            ? t("مناسب للنص العادي", "Passes normal text contrast")
            : t("ارفع التباين", "Increase contrast")}
        </p>
        <div className="row">
          <button className="dark" onClick={() => copy(pairCSS(r))}>
            <Copy />
            {t("نسخ CSS للزوج", "Copy pair CSS")}
          </button>
          <button
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(r, null, 2)], {
                  type: "application/json",
                }),
              );
              a.download = "khatt-recipe.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }}
          >
            <Download />
            {t("تصدير الوصفة", "Export recipe")}
          </button>
        </div>
        {samples.some((s) => local(s.font)) && (
          <p>
            {t(
              "سمِّ ملفك حسب مسار CSS عند استخدامه. الوصفة لا تحتوي ملف الخط.",
              "Rename your file to match its CSS path. Recipes exclude font files.",
            )}
          </p>
        )}
      </div>
      <div className="recipeTools">
        {samples.map((s, i) => {
          const label = i ? t("المتن", "Body") : t("العنوان", "Heading");
          return (
            <details key={i} open={!i}>
              <summary>
                {label} · {en ? fonts[s.font].en : fonts[s.font].ar} ·{" "}
                {num(s.size)} px
              </summary>
              <select
                aria-label={label}
                value={s.font}
                onChange={(e) => {
                  const j = +e.target.value;
                  update(i, { id: fonts[j].id, w: recall.current(i, j, s.w) });
                }}
              >
                {fonts.map((f, j) => (
                  <option key={f.id} value={j}>
                    {en ? f.en : f.ar}
                  </option>
                ))}
              </select>
              {(["size", "w", "line"] as const).map((k, j) => {
                const range = fonts[s.font].range;
                const l = [
                  t("الحجم", "Size"),
                  t("الوزن", "Weight"),
                  t("ارتفاع السطر", "Line height"),
                ][j];
                return (
                  <label className="recipeRange" key={k}>
                    {l}{" "}
                    {k === "w" && !variable(s.font) ? (
                      <select
                        disabled={range.length === 1}
                        value={s.w}
                        onChange={(e) => update(i, { w: +e.target.value })}
                      >
                        {range.map((n) => (
                          <option key={n} value={n}>
                            {num(n)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <>
                        <input
                          type="range"
                          dir="ltr"
                          min={[16, range[0], 1.2][j]}
                          max={[96, range[1], 3][j]}
                          step={k === "line" ? 0.05 : 1}
                          value={s[k]}
                          onChange={(e) => update(i, { [k]: +e.target.value })}
                        />
                        <bdi>{num(s[k])}</bdi>
                      </>
                    )}
                  </label>
                );
              })}
            </details>
          );
        })}
        <div className="row">
          <button onClick={importFont}>{t("استيراد خط", "Import font")}</button>
          <button
            onClick={() => set({ ...r, dir: r.dir === "rtl" ? "ltr" : "rtl" })}
          >
            {r.dir.toUpperCase()}
          </button>
          {(["ink", "paper"] as const).map((k) => (
            <input
              type="color"
              key={k}
              aria-label={k === "ink" ? t("الحبر", "Ink") : t("الورق", "Paper")}
              value={r[k]}
              onChange={(e) => set({ ...r, [k]: e.target.value })}
            />
          ))}
        </div>
        <h2>{t("وصفات التصميم", "Design recipes")}</h2>
        <div className="row">
          <input
            maxLength={60}
            placeholder={t("اسم الوصفة", "Recipe name")}
            aria-label={t("اسم الوصفة", "Recipe name")}
            value={r.title}
            onChange={(e) => set({ ...r, title: e.target.value })}
          />
          <button
            className="red"
            disabled={!r.title.trim()}
            onClick={() => persist([r, ...saved])}
          >
            <Bookmark />
            {t("حفظ", "Save")}
          </button>
        </div>
        <label className="fileLabel">
          {t("استيراد وصفة JSON", "Import recipe JSON")}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              try {
                if (
                  file.size > 16384 ||
                  !file.name.toLowerCase().endsWith(".json")
                )
                  throw Error();
                restore(JSON.parse(await file.text()));
              } catch {
                restore(null);
              }
            }}
          />
        </label>
        <div role="status">{message}</div>
        {saved.map((a, i) => (
          <div key={i} className="spread">
            <button onClick={() => restore(a)}>{a.title}</button>
            {deleting === i ? (
              <>
                <button
                  className="red"
                  onClick={() => {
                    persist(saved.filter((_, j) => i !== j));
                    confirm(-1);
                  }}
                >
                  {t("تأكيد الحذف", "Confirm delete")}
                </button>
                <button onClick={() => confirm(-1)}>
                  {t("إلغاء", "Cancel")}
                </button>
              </>
            ) : (
              <button
                aria-label={t("حذف الوصفة", "Delete recipe")}
                onClick={() => confirm(i)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
