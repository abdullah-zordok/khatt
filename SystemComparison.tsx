import { useEffect, useRef, useState, useLayoutEffect } from "react";
import { Download, Copy, Check, ArrowUpRight } from "lucide-react";
import { comparison, type Entry } from "./library";
import { typeScale, systemCSS, type SystemConfig } from "./system";
import { fonts, contrast, initial } from "./domain";
import { ready } from "./draw";
import { resolveRecipe } from "./recipes";
import { SystemPaper } from "./SystemPaper";
function Sheet({ config }: { config: SystemConfig }) {
  const frame = useRef<HTMLDivElement>(null),
    paper = useRef<HTMLDivElement>(null);
  const [dims, set] = useState([0, 0]);
  useLayoutEffect(() => {
    const f = frame.current!,
      p = paper.current!;
    const measure = () => set([f.clientWidth, p.offsetHeight]);
    const observer = new ResizeObserver(measure);
    observer.observe(f);
    observer.observe(p);
    measure();
    return () => observer.disconnect();
  }, [config.width]);
  const factor = Math.min(1, dims[0] / config.width);
  return (
    <div className="labFrame" ref={frame}>
      <div
        style={{
          height: factor * dims[1],
          width: factor * config.width,
          margin: "auto",
        }}
      >
        <SystemPaper c={config} page={paper} factor={factor} />
      </div>
    </div>
  );
}
type Props = {
  entries: Entry[];
  en: boolean;
  close: () => void;
  copy: (v: string) => void;
};
export function SystemComparison({ entries, en, close, copy }: Props) {
  const [pair, select] = useState(entries.slice(0, 2));
  const [width, resize] = useState(innerWidth <= 640 ? 360 : 768);
  const [template, choose] = useState(pair[0].config.template);
  const [numbers, toggleNumbers] = useState(false);
  const [picked, pick] = useState(0);
  const [loading, wait] = useState(true);
  const [failed, error] = useState("");
  const [retry, again] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const t = (a: string, b: string) => (en ? b : a);
  const n = (x: number) =>
    x.toLocaleString(en ? "en" : "ar-EG", {
      maximumFractionDigits: 2,
      useGrouping: false,
    });
  const letters = en ? ["A", "B"] : ["أ", "ب"];
  const labels = [
    t("العنوان الرئيسي", "Headline"),
    t("العنوان الفرعي", "Subheading"),
    t("المتن", "Body"),
    t("التعليق", "Caption"),
  ];
  const config = comparison(pair[0], pair[1], width, template);
  const scales = config.map(typeScale);
  const ratios = config.map((c) =>
    contrast({ ...initial, ink: c.recipe.ink, paper: c.recipe.paper }),
  );
  const css = systemCSS(config[picked]);
  const token = pair.map((e) => e.id).join();
  useEffect(() => {
    let live = true;
    wait(true);
    error("");
    Promise.all(
      config
        .flatMap((c) => resolveRecipe(c.recipe))
        .map((s) =>
          ready(s).catch(() => Promise.reject(fonts[s.font][en ? "en" : "ar"])),
        ),
    ).then(
      () => {
        if (live) wait(false);
      },
      (name) => {
        if (live) {
          error(name);
          wait(false);
        }
      },
    );
    return () => {
      live = false;
    };
  }, [token, retry, en]);
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([css], { type: "text/css" }));
    link.download =
      "khatt-" + pair[picked].name.replace(/[^\p{L}\p{N}-]/gu, "-") + ".css";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  return (
    <section className="compareSystems">
      <div className="shelfHead">
        <h1>{t("مقارنة الأنظمة", "Compare systems")}</h1>
        <div className="headTools">
          <button
            className="numbers"
            aria-pressed={numbers}
            onClick={() => toggleNumbers(!numbers)}
          >
            {numbers ? t("العينات", "Proofs") : t("الفروق", "Differences")}
          </button>
          <button onClick={close}>
            {t("المكتبة", "Library")}
            <ArrowUpRight />
          </button>
        </div>
      </div>
      <div className="compareTools4">
        <div className="row">
          {[
            t("مجلّة", "Magazine"),
            t("منتج", "Product"),
            t("ثنائي اللغة", "Bilingual"),
          ].map((l, i) => (
            <button
              key={i}
              aria-pressed={i === template}
              onClick={() => choose(i)}
            >
              {l}
            </button>
          ))}
        </div>
        <label>
          {t("العرض الموحّد", "Shared width")}
          <input
            type="range"
            dir="ltr"
            value={width}
            min={320}
            max={1280}
            onChange={(e) => resize(+e.target.value)}
          />
          <bdi dir="ltr">{n(width)} px</bdi>
        </label>
        <button
          className="red"
          disabled={loading || !!failed}
          onClick={() => modal.current?.showModal()}
        >
          <Download />
          {t("تصدير", "Export")} CSS · {letters[picked]}
        </button>
      </div>
      <div className="pairSelect">
        {pair.map((item, i) => (
          <div key={i}>
            <button
              aria-pressed={picked === i}
              onClick={() => pick(i)}
              aria-label={t("اختيار ", "Select ") + letters[i]}
            >
              {letters[i]}
              {picked === i ? <Check /> : null}
            </button>
            <select
              aria-label={t("نظام ", "System ") + letters[i]}
              value={item.id}
              onChange={(e) => {
                const next = entries.find((a) => a.id === e.target.value)!;
                select(
                  pair.map((p, j) =>
                    j === i ? next : p.id === next.id ? item : p,
                  ),
                );
              }}
            >
              {entries.map((o) => (
                <option value={o.id} key={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {failed ? (
        <p role="alert">
          {t("تعذّر تحميل الخط ", "Font unavailable ")}
          {failed}
          <button onClick={() => again(retry + 1)}>
            {t("إعادة المحاولة", "Retry")}
          </button>
        </p>
      ) : loading ? (
        <p>{t("تحميل الخطوط…", "Loading fonts…")}</p>
      ) : (
        <>
          {!numbers && (
            <div className="dualPaper">
              {config.map((c, i) => (
                <section key={i} className={picked === i ? "chosen" : ""}>
                  <div className="proofInfo">
                    <strong>
                      {letters[i]} · {pair[i].name}
                    </strong>
                    <span>
                      {t("التباين", "Contrast")}{" "}
                      <bdi dir="ltr" className={ratios[i] < 4.5 ? "low" : ""}>
                        {n(ratios[i])}:1
                      </bdi>
                    </span>
                  </div>
                  <Sheet config={c} />
                  <div className="proofInfo choice">
                    <span>
                      {c.recipe.parts.map((part, j) => (
                        <bdi key={j}>
                          {fonts[scales[i][j * 2].font][en ? "en" : "ar"]}{" "}
                          {n(part.w)}
                        </bdi>
                      ))}
                    </span>
                    <button aria-pressed={picked === i} onClick={() => pick(i)}>
                      {picked === i ? <Check /> : null}
                      {picked === i
                        ? t("محدّد للتصدير", "Selected")
                        : t("اعتماد للتصدير", "Select for CSS")}
                    </button>
                  </div>
                </section>
              ))}
            </div>
          )}
          <div className="metricsHead">
            <h2>{t("فروق الكتابة", "Type differences")}</h2>
            <small>{t("الفرق من أ إلى ب", "Change from A to B")}</small>
          </div>
          <div className="metrics">
            <div className="metricRow legend">
              <span>{t("المستوى", "Role")}</span>
              <span>
                {letters[0]} · {t("حجم ووزن", "Size & weight")}
              </span>
              <span>
                {letters[1]} · {t("حجم ووزن", "Size & weight")}
              </span>
              <span>{t("الفرق", "Change")}</span>
            </div>
            {labels.map((l, i) => {
              const a = scales[0][i],
                b = scales[1][i];
              const delta = (x: number) =>
                x === 0 ? "—" : (x > 0 ? "+" : "−") + n(Math.abs(x));
              return (
                <div className="metricRow" key={l}>
                  <strong>{l}</strong>
                  {[a, b].map((s, j) => (
                    <div key={j}>
                      <bdi dir="ltr">{n(s.px)} px</bdi>
                      <small>
                        {t("وزن", "Weight")} {n(s.w)}
                      </small>
                    </div>
                  ))}
                  <div className={a.px !== b.px || a.w !== b.w ? "diff" : ""}>
                    <bdi dir="ltr">
                      {delta(b.px - a.px)}
                      {a.px !== b.px ? " px" : ""}
                    </bdi>
                    <small>
                      {t("وزن", "Weight")}{" "}
                      <bdi dir="ltr">{delta(b.w - a.w)}</bdi>
                    </small>
                  </div>
                </div>
              );
            })}
            <div className="metricRow">
              <strong>{t("التباين", "Contrast")}</strong>
              {ratios.map((r, i) => (
                <div key={i} className={r < 4.5 ? "low" : ""}>
                  <bdi dir="ltr">{n(r)}:1</bdi>
                  <small>
                    {r < 4.5 ? t("منخفض", "Low") : t("مناسب", "Pass")}
                  </small>
                </div>
              ))}
              <bdi className="diff" dir="ltr">
                {ratios[1] > ratios[0] ? "+" : ""}
                {n(ratios[1] - ratios[0])}
              </bdi>
            </div>
          </div>
          <div className="metricFooter">
            <span>
              {t("النظام المحدّد", "Selected system")} ·{" "}
              <strong>{pair[picked].name}</strong>
            </span>
            <button className="red" onClick={() => modal.current?.showModal()}>
              {t("عرض CSS", "View CSS")}
            </button>
          </div>
        </>
      )}
      <dialog ref={modal} className="systemResult">
        <div className="spread">
          <h2>CSS · {pair[picked].name}</h2>
          <button onClick={() => modal.current?.close()}>
            {t("إغلاق", "Close")}
          </button>
        </div>
        <p>
          {t(
            "مقاسات مرنة بين ٣٢٠ و١٢٨٠ بكسل. ضع ملفات الخطوط المرخّصة في مجلد ‎/fonts‎.",
            "Fluid sizes from 320 to 1280 px. Place licensed font files in /fonts.",
          )}
        </p>
        <pre dir="ltr">{css}</pre>
        <div className="row">
          <button className="red" onClick={download}>
            <Download />
            {t("تنزيل CSS", "Download CSS")}
          </button>
          <button
            onClick={() => {
              modal.current?.close();
              copy(css);
            }}
          >
            <Copy />
            {t("نسخ CSS", "Copy CSS")}
          </button>
        </div>
      </dialog>
    </section>
  );
}
