import { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type Recipe, resolveRecipe } from "./recipes";
import { family } from "./domain";
import {
  clock,
  demo,
  maxBytes,
  maxCues,
  maxChars,
  parseSRT,
  timing,
  splitAtWord,
  type Cue,
} from "./captions";
import { measureBlock } from "./wrapMetrics";
import Handoff from "./Handoff";
import "./subtitles.css";

const key = "khatt-caption-draft-v1";
function initial() {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return { raw, cues: demo };
    const rows = JSON.parse(raw);
    if (
      !Array.isArray(rows) ||
      rows.length > maxCues ||
      !rows.every(
        (c) =>
          typeof c?.text === "string" &&
          c.text.length <= maxChars &&
          [c.start, c.end].every(
            (v) => typeof v === "string" && v.length <= 12,
          ),
      )
    )
      throw Error();
    return { raw, cues: rows as Cue[] };
  } catch {
    return { raw: undefined, cues: demo };
  }
}

type Snapshot = { cues: Cue[]; index: number };
export default function SubtitleLab({
  recipe,
  en,
  ready,
  page,
  css,
  revision,
  changed,
  nav,
}: {
  recipe: Recipe | null;
  en: boolean;
  ready: boolean;
  page: number;
  css: string;
  revision: number;
  changed: boolean;
  nav: (page: number) => void;
}) {
  const visible = page === 10 || page === 11;
  const t = (ar: string, english: string) => (en ? english : ar);
  const [saved, setSaved] = useState(initial);
  const [{ cues, index }, setDraft] = useState<Snapshot>(() => ({
    cues: saved.cues,
    index: 0,
  }));
  const history = useRef<Snapshot[]>([]);
  const editing = useRef("");
  const [notice, notify] = useState<
    "file" | "saved" | "conflict" | "failed" | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [portrait, orient] = useState(false),
    [frame, showFrame] = useState(false);
  const [playing, play] = useState(false),
    [now, tick] = useState<number | null>(null);
  const [split, setSplit] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef([0, 0]);
  const cue = cues[index],
    halves = cue && splitAtWord(cue.text);
  const rows = useMemo(() => timing(cues), [cues]);
  const valid = rows.length > 0 && rows.every((r) => !r.invalid && !r.empty);
  const dirty = saved.cues !== cues;
  const body = recipe && resolveRecipe(recipe)[1];
  const style = body
    ? {
        fontFamily: family(body.font),
        fontSize: body.size,
        fontWeight: body.w,
        lineHeight: body.line,
      }
    : undefined;
  const [measurements, setMeasurements] = useState<
    { lines: number; overflow: number }[]
  >([]);
  const ruler = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const width = portrait ? 360 : 640,
    height = portrait ? 640 : 360;
  useLayoutEffect(() => {
    if (!visible || !ready || !ruler.current) {
      setMeasurements([]);
      return;
    }
    setMeasurements(
      Array.from(ruler.current.children, (n) => measureBlock(n as HTMLElement)),
    );
  }, [ready, visible, recipe, cues, portrait]);
  useLayoutEffect(() => {
    if (!visible || !stage.current) return;
    const el = stage.current;
    const fit = () => setZoom(Math.min(1, el.clientWidth / width));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page, width, frame]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (page !== 10 || !ready) {
      play(false);
      tick(null);
    }
  }, [page, ready]);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - (now ?? rows[index].start);
    const end = Math.max(...rows.map((r) => r.end));
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      if (elapsed >= end) {
        play(false);
        tick(null);
      } else tick(elapsed);
    }, 50);
    return () => clearInterval(timer);
  }, [playing]);
  function stop() {
    play(false);
    tick(null);
    setSplit(false);
    notify(null);
  }
  function select(i: number) {
    stop();
    editing.current = "";
    cursor.current = [0, 0];
    setDraft({ cues, index: i });
    showFrame(false);
  }
  function change(next: Cue[], i = index, field = "") {
    if (!field || field !== editing.current) {
      history.current.push({ cues, index });
      if (history.current.length > 30) history.current.shift();
    }
    editing.current = field;
    stop();
    setDraft({ cues: next, index: i });
  }
  function edit(field: keyof Cue, value: string) {
    change(
      cues.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
      index,
      field,
    );
  }
  function undo() {
    const prev = history.current.pop();
    if (prev) {
      stop();
      editing.current = "";
      setDraft(prev);
      showFrame(false);
    }
  }
  const importing = useRef(false);
  async function load(file: File) {
    if (importing.current) return;
    importing.current = true;
    setBusy(true);
    stop();
    try {
      if (file.size > maxBytes) throw Error();
      const next = parseSRT(await file.arrayBuffer());
      change(next, 0);
      showFrame(false);
    } catch {
      notify("file");
    } finally {
      setBusy(false);
      importing.current = false;
    }
  }
  function save() {
    try {
      if (saved.raw === undefined) throw Error();
      if (sessionStorage.getItem(key) !== saved.raw) {
        notify("conflict");
        return;
      }
      const raw = JSON.stringify(cues);
      sessionStorage.setItem(key, raw);
      setSaved({ raw, cues });
      notify("saved");
    } catch {
      notify("failed");
    }
  }
  const messages = {
    file: t(
      "تعذرت قراءة SRT. تحقق من التوقيت والترميز والحدود. بقيت المسودة كما هي.",
      "Cannot read SRT. Check timestamps, encoding and limits. Draft unchanged.",
    ),
    conflict: t(
      "تغيّرت نسخة التبويب. لم نكتب فوقها.",
      "Tab copy changed. Nothing overwritten.",
    ),
    failed: t(
      "تعذّر حفظ المسودة. احتفظ بالصفحة مفتوحة.",
      "Draft could not be saved. Keep this page open.",
    ),
    saved: t("حُفظت المقاطع في هذا التبويب.", "Cues saved in this tab."),
  };
  const report = (i: number) => {
    const r = rows[i],
      m = measurements[i];
    return [
      r.invalid && t("توقيت غير صالح", "Invalid time"),
      i > 0 &&
        r.start < rows[i - 1].start &&
        t("البداية تسبق المقطع السابق", "Starts before previous cue"),
      r.empty && t("سطر فارغ", "Empty line"),
      r.overlap > 0 &&
        t("تداخل ", "Overlap ") + r.overlap / 1000 + t(" ث", " s"),
      m?.lines > 2 && t("الأسطر ", "Lines ") + m.lines,
      m?.overflow > 0 && t("تجاوز أفقي", "Overflow"),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const active =
    now === null
      ? [cue]
      : cues.filter((_, i) => rows[i].start <= now && now < rows[i].end);
  return (
    <>
      {page === 11 && recipe && (
        <Handoff
          {...{ recipe, en, css, revision, changed, cues, portrait, nav }}
          reports={cues.map((_, i) => report(i))}
          ready={ready && !busy && measurements.length === cues.length}
        />
      )}
      <section className="captions" hidden={page !== 10}>
        <div className="capHeading">
          <h1>{t("النصوص الزمنية", "Subtitles")}</h1>
          <div className="row">
            <label className="fileCue">
              {t("فتح SRT", "Open SRT")}
              <input
                type="file"
                aria-label={t("استيراد SRT", "Import SRT")}
                accept=".srt"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void load(file);
                }}
              />
            </label>
            <button
              disabled={busy || !history.current.length}
              onClick={undo}
              className="undoCue"
            >
              {t("تراجع", "Undo")}
            </button>
            <button
              className="outline saveCues"
              disabled={
                busy ||
                (!dirty && saved.raw !== null && saved.raw !== undefined)
              }
              onClick={save}
            >
              {t("حفظ بالتبويب", "Save in tab")}
            </button>
          </div>
        </div>
        <small>
          {saved.raw === null && !dirty
            ? t("مثال قابل للتعديل. ", "Editable example. ")
            : dirty
              ? t("تعديلات غير محفوظة. ", "Unsaved edits. ")
              : ""}
          {t(
            "ملف محلي حتى 256 كيلوبايت، 150 مقطعًا، 500 حرف لكل مقطع. ",
            "Local only · 256 KB · 150 cues · 500 characters each. ",
          )}
          UTF-8 / UTF-16 BOM
        </small>
        {saved.raw === undefined && <p role="alert">{messages.failed}</p>}
        {(notice || busy) && (
          <p role={notice === "saved" || busy ? "status" : "alert"}>
            {busy ? t("جارٍ الفحص…", "Reading…") : notice && messages[notice]}
          </p>
        )}
        <div className="capSwitch">
          <button
            aria-pressed={!frame}
            onClick={() => {
              showFrame(false);
              requestAnimationFrame(() => {
                const el = textarea.current;
                if (el) {
                  el.focus();
                  el.setSelectionRange(cursor.current[0], cursor.current[1]);
                }
              });
            }}
          >
            {t("النص", "Text")}
          </button>
          <button aria-pressed={frame} onClick={() => showFrame(true)}>
            {t("الإطار", "Frame")}
          </button>
        </div>
        <div className={"capDesk " + (frame ? "seeFrame" : "seeText")}>
          <div className="capScreen">
            <div className="row">
              <button aria-pressed={!portrait} onClick={() => orient(false)}>
                {t("أفقي", "Landscape")}
              </button>
              <button aria-pressed={portrait} onClick={() => orient(true)}>
                {t("رأسي", "Portrait")}
              </button>
              <bdi>
                {width} × {height}
              </bdi>
            </div>
            <div
              ref={stage}
              className="film"
              style={{
                maxWidth: portrait ? "min(360px, 31svh)" : width,
                height: height * zoom,
              }}
            >
              <div
                className="filmInner"
                style={{ width, height, transform: "scale(" + zoom + ")" }}
              >
                {ready &&
                  active.map(
                    (c, i) =>
                      c && (
                        <p
                          className="subtitleText"
                          dir="auto"
                          style={style}
                          key={i}
                        >
                          {c.text}
                        </p>
                      ),
                  )}
              </div>
            </div>
            <div className="row">
              <button
                className="dark playCues"
                disabled={!valid || !ready || busy}
                onClick={() => {
                  if (now === null) tick(rows[index].start);
                  play(!playing);
                }}
              >
                {playing ? t("إيقاف مؤقت", "Pause") : t("تشغيل", "Play")}
              </button>
              <button disabled={now === null} onClick={stop}>
                {t("إيقاف", "Stop")}
              </button>
              <bdi dir="ltr">{now === null ? cue?.start : clock(now)}</bdi>
            </div>
            {!valid && (
              <small>
                {t(
                  "أكمل النصوص وصحّح التوقيت للتشغيل.",
                  "Complete text and times to play.",
                )}
              </small>
            )}
            <small>
              {t(
                "معاينة نصية بمقاس مرجعي. تُقاس الأسطر قبل تصغير الإطار.",
                "Text-only preview. Lines measured before frame scaling.",
              )}
            </small>
          </div>
          <div className="capEdit">
            <div className="caseTitle">
              <b>
                {t("المقطع ", "Cue ")}
                <bdi>
                  {cue ? index + 1 : 0} / {cues.length}
                </bdi>
              </b>
              <button
                className="outline addCue"
                disabled={busy || cues.length >= maxCues}
                onClick={() => {
                  change(
                    [...cues, { start: "", end: "", text: "" }],
                    cues.length,
                  );
                  requestAnimationFrame(() => textarea.current?.focus());
                }}
              >
                {t("+ إضافة", "+ Add")}
              </button>
            </div>
            {!cue ? (
              <p>{t("أضف مقطعًا أو افتح SRT.", "Add a cue or open SRT.")}</p>
            ) : (
              <>
                <div className="timePair">
                  {(["start", "end"] as const).map((field) => (
                    <label key={field}>
                      {field === "start" ? t("من", "From") : t("إلى", "To")}
                      <input
                        dir="ltr"
                        maxLength={12}
                        disabled={busy}
                        placeholder="00:00:00.000"
                        value={cue[field]}
                        aria-invalid={rows[index].invalid}
                        onBlur={() => (editing.current = "")}
                        onChange={(e) => edit(field, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
                <textarea
                  className="cueText"
                  key={index}
                  ref={textarea}
                  disabled={busy}
                  dir="auto"
                  rows={3}
                  maxLength={maxChars}
                  value={cue.text}
                  aria-label={t("نص المقطع", "Cue text")}
                  onChange={(e) => edit("text", e.target.value)}
                  onBlur={(e) => {
                    editing.current = "";
                    cursor.current = [
                      e.target.selectionStart,
                      e.target.selectionEnd,
                    ];
                  }}
                />
                <div className="caseTitle">
                  <span role="status" className="labWarning">
                    {report(index)}
                  </span>
                  <bdi>
                    {measurements[index] && (
                      <>
                        {measurements[index].lines}{" "}
                        {t(
                          "سطر",
                          measurements[index].lines === 1 ? "line" : "lines",
                        )}
                      </>
                    )}
                  </bdi>
                </div>
                <div className="row">
                  <button
                    className="outline splitCue"
                    disabled={busy || !halves || cues.length >= maxCues}
                    onClick={() => setSplit(!split)}
                    aria-expanded={split}
                  >
                    {t("اقتراح تقسيم", "Suggest split")}
                  </button>
                  <button
                    disabled={busy}
                    className="removeCue"
                    onClick={() =>
                      change(
                        cues.filter((_, i) => i !== index),
                        Math.max(0, index - 1),
                      )
                    }
                  >
                    {t("حذف", "Remove")}
                  </button>
                </div>
                {split && halves && (
                  <div className="splitPreview">
                    {halves.map((h, i) => (
                      <p key={i} dir="auto">
                        {h}
                      </p>
                    ))}
                    <small>
                      {t(
                        "تبقى البداية والنهاية. أدخل وقت الفصل يدويًا في المقطعين.",
                        "Original start and end retained. Enter the cut time in both cues.",
                      )}
                    </small>
                    <button
                      className="dark"
                      onClick={() =>
                        change([
                          ...cues.slice(0, index),
                          { ...cue, text: halves[0], end: "" },
                          { ...cue, text: halves[1], start: "" },
                          ...cues.slice(index + 1),
                        ])
                      }
                    >
                      {t("تطبيق التقسيم", "Apply split")}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <div className="cueList">
          {cues.map((c, i) => (
            <button
              key={i}
              aria-pressed={index === i}
              disabled={busy}
              onClick={() => select(i)}
            >
              <bdi dir="ltr">
                {i + 1} · {c.start} → {c.end}
              </bdi>
              <bdi dir="auto">{c.text}</bdi>
              <span className="labWarning">{report(i)}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="capRuler" aria-hidden="true" ref={ruler}>
        {ready &&
          visible &&
          cues.map((c, i) => (
            <p
              className="subtitleText"
              key={i}
              style={{ ...style, width: width * 0.86 }}
              dir="auto"
            >
              {c.text || " "}
            </p>
          ))}
      </div>
    </>
  );
}
