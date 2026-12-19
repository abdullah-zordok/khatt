import { useRef, useState } from "react";
import { type Cue, webVTT, canDeliver } from "./captions";
import { family, local } from "./domain";
import { resolveRecipe, type Recipe } from "./recipes";

type Props = {
  en: boolean;
  recipe: Recipe;
  css: string;
  revision: number;
  changed: boolean;
  cues: Cue[];
  reports: string[];
  portrait: boolean;
  ready: boolean;
  nav: (page: number) => void;
};
export default function Handoff({
  en,
  recipe,
  css,
  revision,
  changed,
  cues,
  reports,
  portrait,
  ready,
  nav,
}: Props) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const specs = resolveRecipe(recipe),
    body = specs[1];
  const hasLocal = specs.some((s) => local(s.font));
  const rules =
    css
      .replace(/@font-face\s*\{\s*font-family: "khatt-[^}]+\}/g, "")
      .trimEnd() +
    "\n\nvideo::cue {\n  font-family: " +
    family(body.font) +
    ";\n  font-weight: " +
    body.w +
    ";\n  font-size: " +
    body.size +
    "px;\n  color: white;\n  background-color: black;\n}\n";
  const allowed = canDeliver(cues);
  const vtt = allowed ? webVTT(cues) : "";
  const resolution = portrait ? "360 × 640" : "640 × 360";
  const issue = t(
    "يحتاج WebVTT إلى نص بلا أسطر فارغة وأوقات صالحة مرتّبة حسب البداية.",
    "WebVTT requires non-empty lines and valid times in start order.",
  );
  const note = t(
    "التنسيق اقتراح. قد يغيّر المشغّل حجم الخط والتفاف السطور أو يتجاهل ‎::cue. لا تتضمّن الملفات أي خط. وفّر الخطوط ومساراتها بنفسك.",
    "Players may change size and wrapping or ignore ::cue. Supply your own font files and paths. No fonts embedded.",
  );
  const localNote = t(
    "اربط اسم الخط المحلي في CSS بخطك المرخّص.",
    "Map the local family in CSS to your licensed font.",
  );
  const warnings = reports
    .map((msg, i) => (msg ? "#" + (i + 1) + " · " + msg : ""))
    .filter(Boolean);
  const report = [
    "KHATT · " +
      (recipe.title || t("توليفة خَطّ", "KHATT pairing")) +
      " · v" +
      revision +
      (changed ? t(" · معدّل", " · modified") : ""),
    resolution + " · " + cues.length + " " + t("مقطع", "cues"),
    ...warnings,
    !allowed ? issue : "",
    !warnings.length && allowed ? t("لا تحذيرات", "No warnings") : "",
    note,
    hasLocal ? localNote : "",
  ]
    .filter(Boolean)
    .join("\n");
  const [feedback, setFeedback] = useState("");
  const last = useRef({ at: 0, name: "" });
  function send(content: string, name: string, mime: string) {
    if (name === last.current.name && Date.now() - last.current.at < 500)
      return;
    last.current = { at: Date.now(), name };
    try {
      const url = URL.createObjectURL(
        new Blob([content], { type: mime + ";charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "khatt-" + name;
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      a.click();
      setFeedback(t("بدأ تنزيل ", "Download started ") + a.download);
    } catch {
      setFeedback(
        t("تعذّر إنشاء الملف. أعد المحاولة.", "Could not create file. Retry."),
      );
    }
  }
  return (
    <section className="handoff">
      <h1>{t("ملفات التسليم", "Handoff")}</h1>
      <div className="capDesk">
        <div className="capEdit">
          <div className="caseTitle">
            <h2>{t("مراجعة المقاطع", "Cue review")}</h2>
            <bdi>{resolution}</bdi>
          </div>
          {!cues.length && <p>{t("لا توجد مقاطع", "No cues")}</p>}
          {cues.map((cue, i) => (
            <article key={i}>
              <bdi dir="ltr">
                #{i + 1} · {cue.start} → {cue.end}
              </bdi>
              <p
                dir="auto"
                style={{
                  fontFamily: family(body.font),
                  fontWeight: body.w,
                  lineHeight: body.line,
                }}
              >
                {cue.text}
              </p>
              <span className="labWarning">{reports[i]}</span>
            </article>
          ))}
          <button className="outline" onClick={() => nav(10)}>
            {t("تحرير المقاطع", "Edit cues")}
          </button>
        </div>
        <div className="capScreen">
          {!allowed && <p role="alert">{issue}</p>}
          {ready && warnings.length > 0 && (
            <p className="labWarning">
              {t("مقاطع تحتاج مراجعة", "Cues to review")} · {warnings.length}
            </p>
          )}
          <button
            className="dark vttFile"
            disabled={!allowed || !ready}
            onClick={() => send(vtt, "captions.vtt", "text/vtt")}
          >
            {t("تنزيل WebVTT", "Download WebVTT")}
          </button>
          <button
            className="outline cssFile"
            disabled={!ready}
            onClick={() => send(rules, "guide.css", "text/css")}
          >
            {t("تنزيل CSS", "Download CSS")}
          </button>
          <button
            className="outline reportFile"
            disabled={!ready}
            onClick={() => send(report, "review.txt", "text/plain")}
          >
            {t("تقرير التحذيرات", "Warning report")}
          </button>
          <span role="status">{feedback}</span>
          <small>{note}</small>
          {hasLocal && <small>{localNote}</small>}
          {ready && (
            <details>
              <summary>{t("مراجعة الملفات", "Inspect files")}</summary>
              <pre dir="ltr">{vtt}</pre>
              <pre dir="ltr">{rules}</pre>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
