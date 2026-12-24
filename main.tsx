import React, {
  useState as state,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Maximize,
  Upload,
  Heart,
  Download,
  Copy,
  RotateCcw,
  Columns2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowLeftRight,
  Scaling,
  Search,
  Plus,
  X,
  Pin,
  Trash2,
  Bookmark,
  SlidersHorizontal,
  Check,
  Grid2x2,
  ArrowUpRight,
  ChevronDown,
  PenLine,
  ZoomIn,
  Package,
} from "lucide-react";
import {
  fonts,
  initial,
  valid,
  variable,
  change,
  family,
  css,
  local,
  builtins,
  isolate,
  within,
  type Spec,
} from "./domain";
import { ready, draw, markColor } from "./draw";
import { kitFiles, needsFonts, webKit } from "./webKit";
import { observeSpecimen, retryFailedFonts } from "./fontLoading";
import "./style.css";
const BalanceLab = React.lazy(() => import("./BalanceLab"));
const TitleFit = React.lazy(() => import("./TitleFit"));
import { smallest, largest } from "./fitTitle";
import { WrapProof } from "./WrapProof";
import Coverage from "./CoveragePanel";
import { discardMessage, newPoster } from "./projects";
import { missing as missingFonts } from "./library";
// These stylesheets also contain the logo, navigation, editor and gallery rules.
import "./poster.css";
import "./lab.css";
import { systemDefault, switchFamily } from "./system";
const PosterStudio = React.lazy(() => import("./PosterStudio"));
const TypeLab = React.lazy(() => import("./TypeLab"));
const ProjectGuide = React.lazy(() => import("./ProjectGuide"));
const proofs = [
  "بَيَانٌ",
  "هَنْدَسَة",
  "قَصِيدَة",
  "القَاهِرَة",
  "مِعْمَار",
  "مَسْرَح",
  "رِقْعَة",
  "مَسَار",
  "تَوَازُن",
  "مَرَحٌ",
];
const traits = [
  ["نسخ مرن", "Fluid Naskh"],
  ["كوفي هندسي", "Geometric Kufi"],
  ["نسخ كتابي", "Book Naskh"],
  ["نص معاصر", "Modern text"],
  ["كوفي مبسّط", "Minimal Kufi"],
  ["عنوان كثيف", "Heavy display"],
  ["رقعة يدوية", "Handwritten Ruqaa"],
  ["أطراف ليّنة", "Soft terminals"],
  ["بناء عريض", "Wide forms"],
  ["منحنيات مرحة", "Playful curves"],
];
import { addFont, release } from "./local";
import { defaults } from "./recipes";
const RecipePanel = React.lazy(() => import("./RecipePanel"));
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) release();
});

// The interface language outlives the visit. Samples keep their own direction.
const languageKey = "khatt-lang";
let en = false;
try {
  en = localStorage.getItem(languageKey) === "en";
} catch {}
const t = (a: string, b: string) => (en ? b : a);
// Begin both font requests before React lays out the canvas. Avoid competing
// with the critical script on a cold connection. Preview handles retry.
if (location.pathname === "/") void ready(initial).catch(() => {});
const formatters = new Map<string, Intl.NumberFormat>();
function num(n: number) {
  const locale = en ? "en-US" : "ar-EG";
  if (!formatters.has(locale))
    formatters.set(
      locale,
      new Intl.NumberFormat(locale, {
        useGrouping: false,
        maximumFractionDigits: 2,
      }),
    );
  return formatters.get(locale)!.format(n);
}
const name = (i: number) => (en ? fonts[i].en : fonts[i].ar);
const presets = [
  "خَطّ",
  "لُغَةٌ حَيَّةٌ · گ ڭ ڭ · 2026 / Font",
  "لُغَةٌ حيّة 2026 / Font",
  "بَيْنَ السُّطُورِ حِكَايَةٌ",
  "مــدّ الحــروف",
  "١٢٣ / 456 — khatt.test",
];
const paths = [
  "/",
  "/fonts",
  "/compare",
  "/pairing",
  "/collection",
  "/export",
  "/system",
  "/posters",
  "/guide",
  "/proofs",
  "/subtitles",
  "/handoff",
  "/proofs/batch",
  "/proofs/numbers",
];
const current = () => Math.max(0, paths.indexOf(location.pathname));
// A sample sent to export with the box it was seen in, and the columns that
// shared its size.
type Source = { s: Spec; box?: number[]; others?: Spec[] };
function enlarged([w, h]: number[]) {
  const longest = Math.max(w, h);
  const times = Math.max(
    1,
    Math.min(Math.round(2160 / longest), Math.floor(4096 / longest)),
  );
  return [w * times, h * times];
}
type Saved = { title: string; s: Spec; group?: string };
type Library = { v: 1; favs: number[]; items: Saved[] };
function read(): Library {
  try {
    const data = JSON.parse(localStorage.getItem("khatt-v1") || "null");
    if (
      data?.v === 1 &&
      Array.isArray(data.favs) &&
      data.favs.every((i: number) => within(i, 0, builtins - 1)) &&
      Array.isArray(data.items) &&
      data.items.every(
        (a: Saved) =>
          valid(a.s) &&
          typeof a.title === "string" &&
          (a.group === undefined || typeof a.group === "string"),
      )
    )
      return data;
  } catch {}
  return { v: 1, favs: [], items: [] };
}
function Icon({
  title,
  children,
  click,
  active,
}: {
  title: string;
  children: React.ReactNode;
  click: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={title}
      title={title}
      aria-pressed={active}
      onClick={click}
    >
      {children}
    </button>
  );
}
const zooms = { min: 1, max: 4 };
function Preview({
  s,
  guides = false,
  dims,
  reference,
  transparent = false,
  others = [],
  setImage,
  sized,
  inspect = false,
  zoom = 1,
}: {
  s: Spec;
  guides?: boolean;
  dims?: number[];
  reference?: number[];
  transparent?: boolean;
  others?: Spec[];
  setImage?: (c: HTMLCanvasElement | null) => void;
  sized?: (box: number[]) => void;
  inspect?: boolean;
  zoom?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const paint = useRef<() => ReturnType<typeof draw>>(undefined);
  const drawnZoom = useRef(zoom);
  const frame = useRef(0);
  const [info, set] = state<ReturnType<typeof draw>>();
  const [error, fail] = state("");
  const [retry, again] = state(0);
  const [box, resize] = state([0, 0]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize([
        Math.round(e.contentRect.width),
        Math.round(e.contentRect.height),
      ]),
    );
    observer.observe(stage.current!);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);
  const [w, h] = dims || box;
  useLayoutEffect(() => {
    if (!dims && w && h) sized?.([w, h]);
  }, [w, h]);
  // Zooming keeps the point in the middle of the view where it is.
  useLayoutEffect(() => {
    const l = lens.current!,
      from = drawnZoom.current;
    drawnZoom.current = zoom;
    if (from === zoom) return;
    l.scrollLeft = ((l.scrollLeft + w / 2) / from) * zoom - w / 2;
    l.scrollTop = ((l.scrollTop + h / 2) / from) * zoom - h / 2;
  }, [zoom]);
  useLayoutEffect(() => {
    let live = true;
    paint.current = undefined;
    setImage?.(null);
    set(undefined);
    fail("");
    if (!w || !h || !s.text.trim()) return;
    if (dims && (!within(w, 128, 4096) || !within(h, 128, 4096))) {
      fail("bounds");
      return;
    }
    Promise.all(
      [s, ...others].map((o) =>
        ready(o).catch(() => Promise.reject(name(o.font))),
      ),
    ).then(
      () => {
        if (!live) return;
        try {
          const c = ref.current!,
            l = lens.current!;
          paint.current = () =>
            draw(
              c,
              s,
              w,
              h,
              transparent,
              dims ? 1 : Math.min(2, devicePixelRatio),
              others,
              {
                reference,
                marks: inspect,
                zoom,
                x: l.scrollLeft,
                y: l.scrollTop,
              },
            );
          set(paint.current());
          setImage?.(c);
        } catch {
          paint.current = undefined;
          fail("size");
        }
      },
      (f) => {
        if (live) fail(f);
      },
    );
    return () => {
      live = false;
    };
  }, [
    JSON.stringify([s, others, reference]),
    w,
    h,
    transparent,
    retry,
    en,
    inspect,
    zoom,
  ]);
  const lines = !info
    ? []
    : info.lines > 1
      ? Array.from({ length: info.lines }, (_, i) => ({
          kind: "base",
          at: i * info.step,
          label: i ? "" : t("خط الأساس", "Baseline"),
        }))
      : [
          {
            kind: "limit",
            at: -info.ascent,
            label: t("أعلى حدّ الخط", "Font ascent"),
          },
          {
            kind: "alef",
            at: -info.alef,
            label: t("ارتفاع الألف", "Alef height"),
          },
          { kind: "base", at: 0, label: t("خط الأساس", "Baseline") },
          {
            kind: "limit",
            at: info.descent,
            label: t("أسفل حدّ الخط", "Font descent"),
          },
        ];
  return (
    <div
      ref={stage}
      className={"stage " + (transparent ? "checks" : "")}
      style={{
        backgroundColor: transparent ? "" : s.paper,
        color: transparent ? "#111" : s.ink,
        aspectRatio: dims ? w + "/" + h : undefined,
        width: dims && w && h ? "min(100%, " + (65 * w) / h + "vh)" : undefined,
      }}
    >
      <div
        ref={lens}
        className={"lens " + (zoom > 1 ? "zoomed" : "")}
        dir="ltr"
        {...(zoom > 1 && {
          tabIndex: 0,
          role: "group",
          "aria-label": t(
            "معاينة مكبّرة. حرّكها بالأسهم أو بالسحب.",
            "Zoomed preview. Drag it or use the arrow keys to move.",
          ),
        })}
        onScroll={() => {
          cancelAnimationFrame(frame.current);
          frame.current = requestAnimationFrame(() => paint.current?.());
        }}
        onPointerDown={(e) => {
          // Touch already scrolls. Leave the mouse its scrollbars.
          if (zoom === 1 || e.pointerType !== "mouse" || e.button) return;
          if (!(e.target instanceof HTMLCanvasElement)) return;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const l = e.currentTarget;
          if (!l.hasPointerCapture(e.pointerId)) return;
          l.scrollLeft -= e.movementX;
          l.scrollTop -= e.movementY;
        }}
      >
        <div
          className="field"
          style={zoom > 1 ? { width: w * zoom, height: h * zoom } : undefined}
        >
          <canvas
            ref={ref}
            role="img"
            aria-label={s.text}
            style={{
              visibility: info ? "visible" : "hidden",
              ...(zoom > 1 && { width: w, height: h }),
            }}
          />
          {info &&
            guides &&
            lines.map(({ kind, at, label }, i) => {
              const top = info.baseline + at;
              return (
                top > 0 &&
                top < h && (
                  <div
                    key={i}
                    className={"guide " + kind}
                    style={{ top: top * zoom }}
                  >
                    {(info.size >= 90 || kind === "base") && label && (
                      <span dir={en ? "ltr" : "rtl"}>{label}</span>
                    )}
                  </div>
                )
              );
            })}
        </div>
      </div>
      {!info && (
        <div className="notice">
          {!s.text.trim() ? (
            t("اكتب نصًا للمعاينة", "Enter sample text")
          ) : error === "bounds" ? (
            t("الأبعاد من ١٢٨ إلى ٤٠٩٦", "Dimensions must be 128–4096")
          ) : error === "size" ? (
            t(
              "كبّر مساحة العينة أو اختصر النص",
              "Increase dimensions or shorten text",
            )
          ) : error ? (
            <button
              onClick={() => {
                retryFailedFonts();
                again(retry + 1);
              }}
            >
              {t("تعذّر تحميل ", "Failed to load ")}
              {error} · {t("إعادة المحاولة", "Retry")}
            </button>
          ) : (
            t("جارٍ التحميل…", "Loading…")
          )}
        </div>
      )}
      {info && inspect && (
        <p className="markNote" dir={en ? "ltr" : "rtl"}>
          {info.marks === "split" ? (
            <>
              <i style={{ background: markColor(s) }} />
              {t("التشكيل", "Vowel marks")}
            </>
          ) : info.marks === "none" ? (
            t("النص بلا تشكيل", "No vowel marks in this text")
          ) : (
            t(
              "هذا الخط يدمج التشكيل بالحروف، فلا نلوّنه. التكبير متاح.",
              "This font merges marks with letters, so they stay uncoloured. Zoom still works.",
            )
          )}
        </p>
      )}
      {info && !dims && zoom === 1 && (
        <small className="actual" dir="ltr">
          {num(info.size)} px
        </small>
      )}
    </div>
  );
}
function Slider({
  title,
  min,
  max,
  value,
  step = 1,
  set,
  unit = "",
}: {
  title: string;
  min: number;
  max: number;
  value: number;
  step?: number;
  set: (n: number) => void;
  unit?: string;
}) {
  return (
    <label className="slider">
      <span>
        {title}
        <bdi dir="ltr">
          {num(value)} {unit}
        </bdi>
      </span>
      <input
        dir="ltr"
        type="range"
        aria-label={title}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
type Patch = (p: Partial<Spec>) => void;
function Controls({ s, patch }: { s: Spec; patch: Patch }) {
  const f = fonts[s.font],
    label = t("الوزن", "Weight");
  return (
    <div className="controls">
      <Slider
        title={t("الحجم", "Size")}
        min={smallest}
        max={largest}
        value={s.size}
        set={(size) => patch({ size })}
        unit="px"
      />
      {variable(s.font) ? (
        <Slider
          title={label}
          min={f.range[0]}
          max={f.range[1]}
          value={s.w}
          set={(w) => patch({ w, wish: w })}
        />
      ) : (
        <label>
          {label}
          <select
            disabled={f.range.length === 1}
            value={s.w}
            onChange={(e) =>
              patch({ w: +e.target.value, wish: +e.target.value })
            }
          >
            {f.range.map((w) => (
              <option key={w} value={w}>
                {num(w)}
              </option>
            ))}
          </select>
        </label>
      )}
      <Slider
        title={t("ارتفاع السطر", "Line height")}
        min={1.2}
        max={3}
        step={0.05}
        value={s.line}
        set={(line) => patch({ line })}
      />
    </div>
  );
}
function SelectFont({
  value,
  set,
}: {
  value: number;
  set: (n: number) => void;
}) {
  return (
    <select
      aria-label={t("الخط", "Font")}
      value={value}
      onChange={(e) => set(+e.target.value)}
    >
      {fonts.map((f, i) => (
        <option key={i} value={i}>
          {name(i)}
        </option>
      ))}
    </select>
  );
}
const stackedBar = window.matchMedia("(max-width: 880px)");
function watchBar(update: () => void) {
  stackedBar.addEventListener("change", update);
  return () => stackedBar.removeEventListener("change", update);
}
function App() {
  const stacked = React.useSyncExternalStore(
    watchBar,
    () => stackedBar.matches,
  );
  const [english, setEnglish] = state(en);
  en = english;
  function language(next: boolean) {
    setEnglish(next);
    try {
      localStorage.setItem(languageKey, next ? "en" : "ar");
    } catch {}
  }
  const [page, show] = state(current);
  const visitedGuide = useRef(false);
  useEffect(() => {
    if (page >= 8) visitedGuide.current = true;
  }, [page]);
  const [s, set] = state<Spec>(initial);
  const [draft, setDraft] = state<ReturnType<typeof newPoster> | null>(null);
  const poster = React.useMemo(() => draft ?? newPoster(s, en), [draft, s, en]);
  useEffect(() => {
    if (!draft?.dirty) return;
    function warnExit(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warnExit);
    return () => window.removeEventListener("beforeunload", warnExit);
  }, [draft?.dirty]);
  const [lib, library] = state(read);
  const [warning, warn] = state(false);
  const [guides, guide] = state(true);
  const [expanded, expand] = state(false);
  const [query, search] = state("");
  const [tag, filter] = state(0);
  const [axis, axes] = state(false);
  const [license, lic] = state(false);
  const [cols, columns] = state<Spec[]>([initial, change(initial, 1)]);
  const [adjust, toggle] = state(-1);
  const [balanceSelection, setBalanceSelection] = state({
    open: false,
    slot: 0,
    choice: 0,
  });
  const [wrapIndex, indexProof] = state<HTMLDivElement | null>(null);
  const [wrapping, wrapMode] = state(false),
    [containerWidth, resizeProof] = state(480),
    [lineLimit, limitProof] = state(2),
    [proofRetry, refreshProof] = state(0);
  const [sync, link] = state(true);
  const [pinned, pin] = state(false);
  const [recipe, setRecipe] = state(defaults);
  const [system, setSystem] = state(() => ({
    ...systemDefault,
    width: innerWidth < 620 ? 360 : innerWidth < 940 ? 680 : 820,
  }));
  const importRef = useRef<HTMLDialogElement>(null),
    proof = useRef<HTMLDialogElement>(null);
  const [fontError, fontFail] = state("");
  const [present, presenting] = state(false);
  const [busy, loading] = state(false);
  const recovering = useRef(false);
  const focusImported = useRef(false);
  useLayoutEffect(() => {
    if (!focusImported.current) return;
    focusImported.current = false;
    const target = document.querySelector<HTMLElement>(
      ".editor h1, .studio .previewSizes [aria-pressed=true]",
    );
    target?.focus({ preventScroll: true });
  });
  function openFont(library: unknown = false) {
    recovering.current = library === true;
    fontFail("");
    importRef.current?.showModal();
  }
  const localButton = (
    <button className="importFont" onClick={openFont}>
      <Upload />
      {t("استيراد خط", "Import font")}
    </button>
  );
  async function loadFile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = new FormData(form).get("font") as File;
    fontFail("");
    loading(true);
    try {
      const required = page === 7 ? missingFonts(poster.system) : [];
      const i = await addFont(
        file,
        required,
        page === 7 ? poster.system.recipe.parts : [],
      );
      if (page === 3)
        setRecipe({
          ...recipe,
          parts: recipe.parts.map((a, j) =>
            j ? a : { ...a, id: fonts[i].id, w: change(s, i).w },
          ),
        });
      else if (page === 6) {
        if (!recovering.current) setSystem(switchFamily(system, 0, i));
      } else if (page === 7) setDraft({ ...poster });
      else if (page === 2)
        columns(cols.map((c, j) => (j === 1 ? change(c, i) : c)));
      else select(i);
      focusImported.current = true;
      importRef.current?.close();
      form.reset();
      flash(t("تم تحميل الخط محليًا", "Font loaded locally"));
    } catch (error) {
      const errors: Record<string, string> = {
        unsupportedWeight: t(
          "لا يدعم الملف الوزن المطلوب. اختر مصدر خطوط آخر.",
          "The requested weight is unavailable. Choose another type source.",
        ),
        mismatch: t(
          "الملف لا يطابق بصمة الخط المفقود",
          "This file does not match the missing font",
        ),
        size: t("حجم الملف غير صالح. الحد 5 MB", "Invalid size. Limit 5 MB"),
        extension: t("امتداد غير مدعوم", "Unsupported extension"),
        arabic: t(
          "لا يحتوي الملف على الحروف العربية الأساسية",
          "Basic Arabic glyphs missing",
        ),
        limit: t(
          "الحد أربعة ملفات. أعِد تحميل الصفحة لتحريرها.",
          "Four files maximum. Reload to release them.",
        ),
      };
      fontFail(
        errors[(error as Error).message] ||
          t("ملف خط تالف أو غير صالح", "Invalid or corrupt font"),
      );
    } finally {
      loading(false);
    }
  }
  // Null follows the proportions of the preview the sample came from.
  const [format, dimensions] = state<number[] | null>(null);
  const [transparent, alpha] = state(false);
  const [output, target] = state<Source | null>(null);
  const out = output?.s || s;
  const editorBox = useRef(
    innerWidth > 620 ? [1040, 420] : [innerWidth - 32, 300],
  );
  const columnBoxes = useRef<number[][]>([]);
  const reference = output?.box ?? editorBox.current;
  const dims = format ?? enlarged(reference);
  const [inspect, inspecting] = state(false);
  const [zoom, zooming] = state(1);
  const [kit, offerKit] = state<{ css: string; s: Spec } | null>(null);
  const [packing, packingKit] = state(false);
  const [image, setImage] = state<HTMLCanvasElement | null>(null);
  const [modal, dialog] = state("");
  const [input, type] = state("");
  const [group, setGroup] = state("");
  const [filterGroup, groupBy] = state("");
  const groups = Array.from(
    new Set(lib.items.map((a) => a.group || "").filter(Boolean)),
  );
  const [bad, invalid] = state(false);
  const [msg, notify] = state("");
  const modalRef = useRef<HTMLDialogElement>(null);
  const timer = useRef(0);
  const labels = [
    t("المحرّر", "Editor"),
    t("فهرس الخطوط", "Fonts"),
    t("المقارنة", "Compare"),
    t("التوليف", "Pairing"),
    t("مجموعتي", "Collection"),
    t("تصدير", "Export"),
    t("النظام", "System"),
    t("ملصقات", "Posters"),
    t("دليل الخطوط", "Type guide"),
    t("اختبار الواجهة", "UI proof"),
    t("النصوص الزمنية", "Subtitles"),
    t("التسليم", "Handoff"),
    t("فحص الأزرار", "Button matrix"),
    t("محاذاة الأرقام", "Number alignment"),
  ];
  useEffect(() => {
    const back = () => show(current());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dir = en ? "ltr" : "rtl";
    document.documentElement.lang = en ? "en" : "ar";
    document.title = "KHATT — " + labels[page];
  }, [en, page]);
  useEffect(() => {
    if (modal) modalRef.current?.showModal();
    else modalRef.current?.close();
  }, [modal]);
  function open(kind: string, value = "") {
    setGroup(
      kind.startsWith("edit") ? lib.items[+kind.slice(4)].group || "" : "",
    );
    dialog(kind);
    type(value);
    invalid(false);
  }
  function flash(m: string) {
    notify(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 2400);
  }
  function save(next: Library) {
    library(next);
    try {
      localStorage.setItem("khatt-v1", JSON.stringify(next));
      warn(false);
    } catch {
      warn(true);
    }
  }
  function nav(p: number, source: Source | null = null) {
    if (p === 5) target(source);
    offerKit(null);
    if (page === p) return;
    history.pushState(null, "", paths[p]);
    show(p);
    window.scrollTo(0, 0);
  }
  function apply(next: Spec) {
    set(next);
    columns((old) =>
      old.map((c, i) =>
        i === 0 ? next : sync ? { ...c, size: next.size, line: next.line } : c,
      ),
    );
  }
  const patch: Patch = (p) => apply({ ...s, ...p });
  function select(i: number) {
    apply(change(s, i));
    nav(0);
  }
  function fav(i: number) {
    if (local(i)) return <small>{t("محلي", "Local")}</small>;
    const active = lib.favs.includes(i);
    return (
      <Icon
        title={t("المفضلة", "Favorite") + " " + name(i)}
        active={active}
        click={() =>
          save({
            ...lib,
            favs: active ? lib.favs.filter((j) => j !== i) : [...lib.favs, i],
          })
        }
      >
        <Heart fill={active ? "currentColor" : "none"} />
      </Icon>
    );
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(needsFonts(value) ? noted(value) : value);
      if (!needsFonts(value)) flash(t("تم النسخ", "Copied"));
    } catch {
      open("manual", needsFonts(value) ? noted(value) : value);
    }
    if (needsFonts(value)) offerKit({ css: value, s: page === 5 ? out : s });
  }
  function noted(value: string) {
    return (
      t(
        "/* يحتاج هذا الكود ملفات الخط داخل /fonts على موقعك. نزّلها مع الرخصة من خَطّ. */",
        "/* This CSS needs its font files in /fonts on your site. Download them with the licence from KHATT. */",
      ) +
      "\n" +
      value
    );
  }
  async function downloadKit(value: string, sample: Spec) {
    packingKit(true);
    try {
      const zip = await webKit(value, sample.text, sample.dir);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip);
      a.download = "khatt-web-font.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      offerKit(null);
      flash(t("نزلت الحزمة", "Package downloaded"));
    } catch {
      flash(
        t(
          "تعذّر تجهيز الحزمة. تحقّق من الاتصال وأعد المحاولة.",
          "Could not build the package. Check your connection and retry.",
        ),
      );
    } finally {
      packingKit(false);
    }
  }
  const inspectBar = inspect && (
    <div className="inspectBar">
      <Slider
        title={t("التكبير", "Zoom")}
        min={zooms.min}
        max={zooms.max}
        step={0.5}
        value={zoom}
        set={zooming}
        unit="×"
      />
      <p>
        {t(
          "نلوّن بكسلات التشكيل بعد رسم النص، فيبقى شكل الحروف ومكان الحركات كما يظهران عادةً.",
          "Marks are coloured after the text is drawn, so letter shapes and mark positions stay exactly as they normally appear.",
        )}
      </p>
    </div>
  );
  function toggleInspect() {
    inspecting(!inspect);
    zooming(1);
  }
  const copyCSS = (
    <button className="outline" onClick={() => copy(css(page === 5 ? out : s))}>
      <Copy />
      {t("نسخ CSS", "Copy CSS")}
    </button>
  );
  const compare = () => {
    setBalanceSelection({ open: false, slot: 0, choice: 0 });
    columns([s, change(s, s.font === 1 ? 0 : 1)]);
    pin(false);
    link(true);
    nav(2);
  };
  const sampleInput = (
    <textarea
      id="sampleInput"
      rows={1}
      maxLength={300}
      aria-label={t("نص العينة", "Sample text")}
      placeholder={t("اكتب هنا…", "Type here…")}
      dir={s.dir}
      value={s.text}
      onChange={(e) => patch({ text: e.target.value })}
    />
  );
  const textBox = (
    <div className="textBox">
      {page === 0 ? (
        <label className="sampleLabel" htmlFor="sampleInput">
          <PenLine />
          {t("نص العينة", "Sample text")}
        </label>
      ) : (
        <>
          <PenLine />
          {sampleInput}
        </>
      )}
      {(page === 0 || page === 2) && (
        <Coverage
          key={page}
          en={en}
          s={s}
          slots={page === 2 ? cols : [s]}
          pinned={page === 2 && pinned}
          write={(text) => patch({ text })}
          replace={(i, next) => {
            if (i === 0) patch(next);
            else
              columns((old) =>
                old.map((item, j) => (i === j ? { ...item, ...next } : item)),
              );
          }}
        />
      )}
      <label className="preset">
        {t("عبارات جاهزة", "Presets")}
        <ChevronDown />
        <select
          aria-label={t("عبارات جاهزة", "Presets")}
          value=""
          onChange={(e) => patch({ text: e.target.value })}
        >
          <option value="" disabled>
            —
          </option>
          {presets.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {page === 0 && sampleInput}
    </div>
  );
  const actions = (
    <div className="row">
      {copyCSS}
      <button className="dark" onClick={compare}>
        <Columns2 />
        {t("قارن الخطوط", "Compare fonts")}
      </button>
    </div>
  );
  const titleSave = t("حفظ نسخة", "Save copy");
  const match = fonts
    .map((f, i) => i)
    .filter(
      (i) =>
        (!tag || fonts[i].tags.includes(tag)) &&
        (!license || fonts[i].license === "OFL 1.1") &&
        (!axis || variable(i)) &&
        (fonts[i].ar + fonts[i].en)
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    );
  const searchBox = (
    <label className="search">
      <Search />
      <input
        type="search"
        placeholder={t("ابحث عن خطّ", "Search fonts")}
        aria-label={t("البحث", "Search")}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  const empty = (
    <button
      onClick={() => {
        search("");
        filter(0);
        axes(false);
        lic(false);
      }}
    >
      {t("لا نتائج · مسح الفلاتر", "No results · Clear filters")}
    </button>
  );
  const reset = () => {
    apply(initial);
    guide(true);
    search("");
    filter(0);
    axes(false);
    lic(false);
  };
  const navigation = (
    <nav key="primary" aria-label={t("التنقل الرئيسي", "Main navigation")}>
      {[0, 7, 1, 2, 3, 6, 8, 4].map((i) => (
        <a
          href={paths[i]}
          key={i}
          aria-current={i === page || (i === 8 && page > 8) ? "page" : undefined}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              nav(i);
            }
          }}
        >
          {i === 1 && !en ? (
            <span>
              <span className="indexPrefix">فهرس </span>الخطوط
            </span>
          ) : (
            labels[i]
          )}
        </a>
      ))}
    </nav>
  );
  return (
    <>
      <header>
        <div className="bar">
          <button
            className="logo"
            aria-label={t("خَطّ", "KHATT")}
            onClick={() => nav(0)}
          >
            <img src="/brand/mark.svg" width="44" height="44" alt="" />
            <img
              className="inverse"
              src="/brand/inverse.svg"
              width="44"
              height="44"
              alt=""
            />
            <b>KHATT</b>
          </button>
          {!stacked && navigation}
          <div className="headerTools">
            <button className="lang" onClick={() => language(!en)}>
              {en ? "عربي" : "EN"}
            </button>
            <button
              className="red"
              onClick={() => {
                if (page >= 8) return nav(11);
                if (page !== 7) return nav(5);
                const download =
                  document.querySelector<HTMLButtonElement>(".getPoster");
                if (download?.disabled)
                  document
                    .querySelector<HTMLElement>(".posterFoot [role=status]")
                    ?.focus();
                else download?.click();
              }}
            >
              <Download />
              {page >= 8 ? labels[11] : labels[5]}
            </button>
          </div>
          {stacked && navigation}
        </div>
      </header>
      {warning && (
        <p role="alert">
          {t(
            "التخزين غير متاح. الحفظ لهذه الجلسة فقط.",
            "Storage unavailable. Changes are temporary.",
          )}
        </p>
      )}
      <main>
        {(page >= 8 || visitedGuide.current) && (
          <div hidden={page < 8}>
            <React.Suspense
              fallback={<p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
            >
              <ProjectGuide
                en={en}
                copy={copy}
                page={page}
                nav={nav}
                labels={labels}
                paths={paths}
              />
            </React.Suspense>
          </div>
        )}
        <React.Suspense
          fallback={<p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
        >
          {page === 6 && (
            <TypeLab
              value={system}
              set={setSystem}
              en={en}
              recipe={recipe}
              copy={copy}
              openFont={openFont}
            />
          )}
          {page === 7 && (
            <PosterStudio
              recover={() => openFont(true)}
              s={s}
              en={en}
              d={poster}
              set={setDraft}
              go={nav}
            />
          )}
        </React.Suspense>
        {page > 0 && page < 6 && (
          <div className="heading">
            <h1>{labels[page]}</h1>
            <button onClick={() => nav(0)}>
              {t("العودة للمحرّر", "Back to editor")} <ArrowUpRight />
            </button>
          </div>
        )}
        {page === 0 && (
          <div className="workspace">
            <aside>
              <div className="spread">
                <h2>{labels[1]}</h2>
                <span className="count">{num(fonts.length)}</span>
              </div>
              {searchBox}
              {fonts.map(
                (f, i) =>
                  (f.ar + f.en)
                    .toLowerCase()
                    .includes(query.toLowerCase().trim()) && (
                    <div
                      key={i}
                      className={"entry " + (s.font === i ? "selected" : "")}
                      ref={observeSpecimen}
                      style={{ "--specimen": family(i) } as React.CSSProperties}
                    >
                      <button
                        aria-current={s.font === i ? "true" : undefined}
                        onClick={() => select(i)}
                      >
                        <small>
                          {i < 9 ? num(0) : null}
                          {num(i + 1)}
                        </small>
                        <span>{name(i)}</span>
                      </button>
                      {fav(i)}
                    </div>
                  ),
              )}
              {!fonts.some((f) =>
                (f.ar + f.en)
                  .toLowerCase()
                  .includes(query.toLowerCase().trim()),
              ) && empty}
              <button className="all" onClick={() => nav(1)}>
                {t("عرض الفهرس", "Browse fonts")}
                <ArrowUpRight />
              </button>
              {localButton}
            </aside>
            <section className={"editor " + (expanded ? "editing" : "")}>
              <div className="editorHead">
                <div className="spread top">
                  <div className="row">
                    <h1 tabIndex={-1}>{name(s.font)}</h1>
                    <span className="latin">
                      {local(s.font)
                        ? t("محلي", "Local")
                        : en
                          ? fonts[s.font].ar
                          : fonts[s.font].en}
                    </span>
                  </div>
                  <div className="row">
                    <button
                      className="proofBtn"
                      onClick={() => {
                        const d = proof.current!;
                        presenting(true);
                        d.showModal();
                      }}
                    >
                      <Maximize />
                      {t("عرض", "Proof")}
                    </button>
                    {!local(s.font) && (
                      <Icon title={titleSave} click={() => open("save")}>
                        <Bookmark />
                      </Icon>
                    )}
                    <Icon title={t("استعادة الأصل", "Reset")} click={reset}>
                      <RotateCcw />
                    </Icon>
                  </div>
                </div>
                <div className="quickOut">
                  <button
                    onClick={() => {
                      if (draft?.dirty && !confirm(discardMessage(en))) return;
                      setDraft({ ...newPoster(s, en), dirty: true });
                      nav(7);
                    }}
                  >
                    {t("إنشاء ملصق", "Make poster")}
                  </button>
                  <button className="sampleExport" onClick={() => nav(5)}>
                    <Download />
                    {t("تصدير PNG", "Export PNG")}
                  </button>
                </div>
              </div>
              <div className="board">
                <Preview
                  s={s}
                  guides={guides}
                  inspect={inspect}
                  zoom={inspect ? zoom : 1}
                  sized={(box) => {
                    editorBox.current = box;
                  }}
                />
                <div className="toolbar">
                  <div
                    className="row"
                    dir="ltr"
                    role="group"
                    aria-label={t("محاذاة النص", "Text alignment")}
                  >
                    {[AlignLeft, AlignCenter, AlignRight].map((A, i) => {
                      const align = ["left", "center", "right"][i];
                      return (
                        <Icon
                          key={i}
                          title={t(["يسار", "وسط", "يمين"][i], align)}
                          active={s.align === align}
                          click={() => patch({ align })}
                        >
                          <A />
                        </Icon>
                      );
                    })}
                  </div>
                  <button
                    onClick={() =>
                      patch({ dir: s.dir === "rtl" ? "ltr" : "rtl" })
                    }
                  >
                    {s.dir.toUpperCase()}
                  </button>
                  <Icon
                    title={t("خطوط القياس", "Guides")}
                    active={guides}
                    click={() => guide(!guides)}
                  >
                    <Grid2x2 />
                  </Icon>
                  <Icon
                    title={t("فحص التشكيل", "Inspect marks")}
                    active={inspect}
                    click={toggleInspect}
                  >
                    <ZoomIn />
                  </Icon>
                  <div className="row colors">
                    {(["ink", "paper"] as const).map((k) => (
                      <input
                        key={k}
                        type="color"
                        aria-label={
                          k === "ink"
                            ? t("لون الخط", "Ink")
                            : t("الخلفية", "Background")
                        }
                        value={s[k]}
                        onChange={(e) => patch({ [k]: e.target.value })}
                      />
                    ))}
                    <Icon
                      title={t("عكس الألوان", "Swap colors")}
                      click={() => patch({ ink: s.paper, paper: s.ink })}
                    >
                      <ArrowLeftRight />
                    </Icon>
                  </div>
                </div>
              </div>
              {inspectBar}
              {textBox}
              <div className={"drawer " + (expanded ? "expanded" : "")}>
                <div className="mobile">
                  <SelectFont value={s.font} set={select} />
                  <button
                    aria-expanded={expanded}
                    onClick={() => {
                      expand(!expanded);
                      if (!expanded)
                        requestAnimationFrame(() =>
                          document
                            .querySelector(".editor")
                            ?.scrollIntoView({ block: "start" }),
                        );
                    }}
                  >
                    <SlidersHorizontal />
                    {t("ضبط الخط", "Adjust font")}
                  </button>
                </div>
                <Controls s={s} patch={patch} />
                {local(s.font) && (
                  <div className="localNote">
                    {t("خط محلي مؤقت", "Session font")} ·{" "}
                    <bdi dir="ltr">
                      {fonts[s.font].range.map(num).join("–")}
                    </bdi>{" "}
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            t(
                              "ستفقد التعديلات غير المحفوظة. إنهاء الجلسة؟",
                              "Discard unsaved edits and end the session?",
                            ),
                          )
                        )
                          location.reload();
                      }}
                    >
                      {t(
                        "إنهاء الجلسة وتحرير الخطوط",
                        "End session and clear fonts",
                      )}
                    </button>
                  </div>
                )}
                {actions}
              </div>
            </section>
          </div>
        )}
        {page === 1 && (
          <>
            {textBox}
            <div className="filters fontFilters">
              {localButton}
              {searchBox}
              <select
                aria-label={t("الفئة", "Category")}
                value={tag}
                onChange={(e) => filter(+e.target.value)}
              >
                {[
                  t("كل الفئات", "All categories"),
                  t("نسخ", "Naskh"),
                  t("كوفي", "Kufi"),
                  t("عناوين", "Headings"),
                  t("نصوص", "Body"),
                  t("رقعة", "Ruqaa"),
                ].map((c, i) => (
                  <option key={i} value={i}>
                    {c}
                  </option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={axis}
                  onChange={() => axes(!axis)}
                />
                {t("متغيّر", "Variable")}
              </label>
              <select
                aria-label={t("الترخيص", "License")}
                value={+license}
                onChange={(e) => lic(!!+e.target.value)}
              >
                <option value="0">{t("كل الرخص", "All licenses")}</option>
                <option value="1">OFL 1.1</option>
              </select>
            </div>
            {!match.length && empty}
            <div className="gallery">
              {match.map((i) => (
                <article
                  key={i}
                  className="fontStrip"
                  ref={observeSpecimen}
                  style={{ "--specimen": family(i) } as React.CSSProperties}
                >
                  <div
                    className="glyphPrint"
                    dir="rtl"
                    style={{
                      fontWeight: change(s, i).w,
                    }}
                  >
                    {proofs[i] || "حُرُوف"}
                  </div>
                  <div className="fontInfo">
                    <div className="spread">
                      <div className="row">
                        <h2>{name(i)}</h2>
                        {fav(i)}
                      </div>
                      <button className="outline" onClick={() => select(i)}>
                        {t("تجربة", "Try")}
                      </button>
                    </div>
                    <div className="trait">
                      {traits[i]?.[en ? 1 : 0] || t("خط محلي", "Local font")} ·{" "}
                      <bdi dir="ltr">
                        {variable(i) ? "wght " : ""}
                        {fonts[i].range
                          .map(num)
                          .join(variable(i) ? "–" : " / ")}
                      </bdi>
                    </div>
                    <p
                      className="example"
                      dir={s.dir}
                      style={{
                        fontWeight: change(s, i).w,
                      }}
                    >
                      {s.text
                        ? s.text
                            .split(
                              /([A-Za-z0-9]+(?:[ \t]+\/[ \t]+[A-Za-z0-9]+)+)/g,
                            )
                            .map((part, j) =>
                              j % 2 ? (
                                <bdi
                                  dir="ltr"
                                  style={{
                                    display: "inline-block",
                                    maxWidth: "100%",
                                  }}
                                  key={j}
                                >
                                  {part}
                                </bdi>
                              ) : (
                                part
                              ),
                            )
                        : "—"}
                    </p>
                    <details>
                      <summary>{t("تفاصيل الخط", "Font details")}</summary>
                      <bdi>{fonts[i].by}</bdi> ·{" "}
                      {local(i)
                        ? t(
                            "ملف محلي · تحقق من رخصتك",
                            "Local file · Check your license",
                          )
                        : t("عربي ولاتيني", "Arabic and Latin")}{" "}
                      ·{" "}
                      <bdi dir="ltr">
                        {variable(i) ? "wght " : ""}
                        {fonts[i].range
                          .map(num)
                          .join(variable(i) ? "–" : " / ")}
                      </bdi>{" "}
                      ·{" "}
                      {!local(i) && (
                        <a
                          href={"/fonts/" + fonts[i].id + ".txt"}
                          target="_blank"
                        >
                          OFL 1.1
                        </a>
                      )}
                    </details>
                  </div>
                  <div
                    className="digits"
                    dir="ltr"
                    style={{
                      fontWeight: change(s, i).w,
                    }}
                  >
                    ٠١٢٣٤٥٦٧٨٩
                    <br />
                    0123456789
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {page === 2 && (
          <>
            {textBox}
            <div className="filters compareTools">
              <button
                className="wrapToggle"
                aria-pressed={wrapping}
                onClick={() => wrapMode(!wrapping)}
              >
                <Scaling />
                {t("بروفة الالتفاف بالحجم الفعلي", "Actual-size wrap proof")}
              </button>
              <button
                aria-pressed={sync}
                onClick={() => {
                  if (!sync)
                    columns(
                      cols.map((c) => ({ ...c, size: s.size, line: s.line })),
                    );
                  link(!sync);
                }}
              >
                {sync ? <Check /> : <Scaling />}
                {t("مزامنة المقاسات", "Sync sizes")}
              </button>
              {!wrapping && (
                <button aria-pressed={inspect} onClick={toggleInspect}>
                  <ZoomIn />
                  {t("فحص التشكيل", "Inspect marks")}
                </button>
              )}
              <button aria-pressed={pinned} onClick={() => pin(!pinned)}>
                <Pin />
                {t("تثبيت الأول", "Pin first")}
              </button>
              <button
                disabled={cols.length >= 4}
                onClick={() =>
                  columns([
                    ...cols,
                    change(
                      s,
                      fonts.findIndex(
                        (_, i) => !cols.some((c) => c.font === i),
                      ),
                    ),
                  ])
                }
              >
                <Plus />
                {t("إضافة خط", "Add font")}
              </button>
            </div>
            {!wrapping && inspectBar}
            {wrapping && (
              <>
                <div className="wrapSettings">
                  <label>
                    {t("عرض الحاوية", "Container width")}{" "}
                    <span dir="ltr">
                      <input
                        type="number"
                        min={64}
                        max={1920}
                        value={containerWidth || ""}
                        onChange={(e) => resizeProof(+e.target.value)}
                      />
                      px
                    </span>
                  </label>
                  <input
                    aria-label={t("تغيير عرض الحاوية", "Resize container")}
                    type="range"
                    dir="ltr"
                    min={64}
                    max={1920}
                    value={containerWidth}
                    onChange={(e) => resizeProof(+e.target.value)}
                  />
                  <label>
                    {t("حدّ الأسطر", "Line limit")}
                    <select
                      value={lineLimit}
                      onChange={(e) => limitProof(+e.target.value)}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                  {!within(containerWidth, 64, 1920) && (
                    <span role="alert">
                      {t(
                        "اختر عددًا صحيحًا بين 64 و1920",
                        "Enter a whole number from 64 to 1920",
                      )}
                    </span>
                  )}
                </div>
                {within(containerWidth, 64, 1920) && (
                  <React.Suspense
                    fallback={
                      <p role="status">{t("جارٍ التحميل…", "Loading…")}</p>
                    }
                  >
                    <TitleFit
                      en={en}
                      sync={sync}
                      width={containerWidth}
                      limit={lineLimit}
                      retry={proofRetry}
                      samples={cols.map((c) => ({
                        ...s,
                        font: c.font,
                        w: c.w,
                        wish: c.wish,
                        size: c.size,
                        line: c.line,
                      }))}
                      commit={(sizes) => {
                        columns(cols.map((c, i) => ({ ...c, size: sizes[i] })));
                        set({ ...s, size: sizes[0] });
                      }}
                    />
                  </React.Suspense>
                )}
                {within(containerWidth, 64, 1920) && (
                  <React.Suspense
                    fallback={
                      <p role="status">{t("جارٍ التحميل…", "Loading…")}</p>
                    }
                  >
                    <BalanceLab
                      selection={balanceSelection}
                      select={setBalanceSelection}
                      samples={cols.map((c) => ({
                        ...s,
                        font: c.font,
                        w: c.w,
                        wish: c.wish,
                        size: c.size,
                        line: c.line,
                      }))}
                      width={containerWidth}
                      retry={proofRetry}
                      en={en}
                      copy={copy}
                    />
                  </React.Suspense>
                )}
                <div className="wrapIndex" ref={indexProof} />
              </>
            )}
            <div
              className={
                "columns " +
                (wrapping ? "wrapping " : "") +
                (cols.length === 2 ? "two" : "many")
              }
              style={{
                gridTemplateColumns:
                  "repeat(" + cols.length + ",minmax(0,1fr))",
              }}
            >
              {cols.map((c, i) => {
                const sample = {
                  ...s,
                  font: c.font,
                  w: c.w,
                  wish: c.wish,
                  size: c.size,
                  line: c.line,
                };
                const others = sync
                  ? cols.map((o) => ({ ...sample, font: o.font, w: o.w }))
                  : [];
                function update(p: Partial<Spec>) {
                  const next = { ...sample, ...p };
                  if (i === 0) apply(next);
                  else {
                    const sizes = { size: next.size, line: next.line };
                    columns(
                      cols.map((x, j) =>
                        i === j ? next : sync ? { ...x, ...sizes } : x,
                      ),
                    );
                    if (sync) set({ ...s, ...sizes });
                  }
                }
                return (
                  <section key={i} className={adjust === i ? "adjust" : ""}>
                    <div className="spread">
                      <div className="mobile">
                        <button
                          aria-expanded={adjust === i}
                          onClick={() => toggle(adjust === i ? -1 : i)}
                        >
                          <SlidersHorizontal />
                          {t("ضبط الخط", "Adjust font")}
                        </button>
                      </div>
                      {pinned && !i ? (
                        <strong>{name(c.font)}</strong>
                      ) : (
                        <SelectFont
                          value={c.font}
                          set={(f) => update(change(sample, f))}
                        />
                      )}
                      {cols.length > 2 && !(pinned && !i) && (
                        <Icon
                          title={t("إزالة", "Remove")}
                          click={() => {
                            const next = cols.filter((_, j) => j !== i);
                            columns(next);
                            if (!i)
                              set({
                                ...s,
                                font: next[0].font,
                                w: next[0].w,
                                wish: next[0].wish,
                                size: next[0].size,
                                line: next[0].line,
                              });
                          }}
                        >
                          <X />
                        </Icon>
                      )}
                    </div>
                    {wrapping ? (
                      within(containerWidth, 64, 1920) && (
                        <WrapProof
                          index={wrapIndex}
                          sample={sample}
                          en={en}
                          width={containerWidth}
                          limit={lineLimit}
                          retry={proofRetry}
                          reload={() => {
                            retryFailedFonts();
                            refreshProof(proofRetry + 1);
                          }}
                        />
                      )
                    ) : (
                      <Preview
                        s={sample}
                        others={others}
                        inspect={inspect}
                        zoom={inspect ? zoom : 1}
                        sized={(box) => {
                          columnBoxes.current[i] = box;
                        }}
                      />
                    )}
                    <Controls s={sample} patch={update} />
                    <div className="row">
                      <button onClick={() => copy(css(sample))}>
                        <Copy /> CSS
                      </button>
                      <button
                        className="dark"
                        onClick={() => {
                          nav(5, {
                            s: sample,
                            others,
                            box: columnBoxes.current[i],
                          });
                        }}
                      >
                        {labels[5]}
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
        {page === 3 && (
          <>
            {textBox}
            <button
              className="toSystem"
              onClick={() => {
                setSystem({
                  ...system,
                  recipe,
                  template: recipe.layout === 1 ? 1 : 0,
                });
                nav(6);
              }}
            >
              {t(
                "بناء نظام متجاوب من الوصفة",
                "Build responsive system from recipe",
              )}
              <ArrowUpRight />
            </button>
            <React.Suspense
              fallback={<p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
            >
              <RecipePanel
                r={recipe}
                set={setRecipe}
                en={en}
                copy={copy}
                text={s.text}
                importFont={openFont}
              />
            </React.Suspense>
          </>
        )}
        {page === 4 && (
          <>
            <button
              className="dark"
              disabled={local(s.font)}
              onClick={() => open("save")}
            >
              <Plus />
              {titleSave}
            </button>
            {groups.length > 0 && (
              <div className="filters">
                <button aria-pressed={!filterGroup} onClick={() => groupBy("")}>
                  {t("كل المجموعات", "All groups")}
                </button>
                {groups.map((g) => (
                  <button
                    key={g}
                    aria-pressed={g === filterGroup}
                    onClick={() => groupBy(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
            {!lib.items.length && (
              <p>{t("لا توجد نسخ محفوظة بعد.", "No saved copies yet.")}</p>
            )}
            {lib.items.map(
              ({ title, s: a, group: g }, i) =>
                (!filterGroup || g === filterGroup) && (
                  <article key={i}>
                    <div className="spread">
                      <h2>
                        {title} <small>{g}</small>
                      </h2>
                      <div className="row">
                        <Icon
                          title={t("تعديل الاسم", "Rename")}
                          click={() => open("edit" + i, title)}
                        >
                          <PenLine />
                        </Icon>
                        <Icon
                          title={t("حذف", "Delete")}
                          click={() => open("delete" + i)}
                        >
                          <Trash2 />
                        </Icon>
                      </div>
                    </div>
                    <p
                      className="example"
                      style={{ fontFamily: family(a.font), fontWeight: a.w }}
                      dir={a.dir}
                    >
                      {a.text}
                    </p>
                    <button
                      className="outline"
                      onClick={() => {
                        apply(a);
                        nav(0);
                      }}
                    >
                      {t("استعادة", "Restore")}
                    </button>
                  </article>
                ),
            )}
            <h2>{t("المفضّلة", "Favorites")}</h2>
            {!lib.favs.length && (
              <button onClick={() => nav(1)}>
                {labels[1]} <ArrowUpRight />
              </button>
            )}
            {lib.favs.map((i) => (
              <div className="entry" key={i}>
                <button onClick={() => select(i)}>{name(i)}</button>
                {fav(i)}
              </div>
            ))}
          </>
        )}
        {page === 5 && (
          <div className="export">
            <section>
              <div className="spread">
                <h2>{name(out.font)}</h2>
                <bdi dir="ltr">{dims.map(num).join(" × ")} px</bdi>
              </div>
              <Preview
                s={out}
                dims={dims}
                reference={reference}
                others={output?.others}
                transparent={transparent}
                setImage={setImage}
              />
              <p>
                {t(
                  "هذه هي الصورة التي ستنزّلها. الأسطر مقسّمة كما في المعاينة، ويصغر النص إن ضاق المقاس.",
                  "This is the exact image you download. Lines break as in the preview. Text shrinks only if the format is too shallow.",
                )}
              </p>
            </section>
            <section>
              <div
                className="row exportSizes"
                role="group"
                aria-label={t("مقاس الصورة", "Image size")}
              >
                <button
                  aria-pressed={!format}
                  onClick={() => dimensions(null)}
                >
                  {output?.box
                    ? t("كما في المقارنة", "As in Compare")
                    : t("كما في المحرّر", "As in the editor")}
                </button>
                {[
                  [1080, 1080],
                  [1080, 1920],
                  [1200, 630],
                ].map((d) => (
                  <button
                    dir="ltr"
                    key={d.join()}
                    aria-pressed={format?.join() === d.join()}
                    onClick={() => dimensions(d)}
                  >
                    {d.map(num).join(" × ")}
                  </button>
                ))}
              </div>
              <div className="row">
                {dims.map((v, i) => (
                  <label key={i}>
                    {i ? t("الارتفاع", "Height") : t("العرض", "Width")}
                    <input
                      type="number"
                      min="128"
                      max="4096"
                      value={v || ""}
                      onChange={(e) =>
                        dimensions(
                          dims.map((n, j) => (j === i ? +e.target.value : n)),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={() => alpha(!transparent)}
                />
                {t("خلفية شفافة", "Transparent background")}
              </label>
              <div className="row">
                <button
                  className="red"
                  disabled={!image}
                  onClick={() =>
                    image?.toBlob((blob) => {
                      if (!blob)
                        return flash(t("فشل التصدير", "Export failed"));
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = "khatt.png";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                    })
                  }
                >
                  <Download />
                  {t("تنزيل PNG", "Download PNG")}
                </button>
                {copyCSS}
              </div>
              <details open>
                <summary>CSS</summary>
                <pre dir="ltr">{css(out)}</pre>
              </details>
              <p>
                {local(out.font)
                  ? t(
                      "يحتاج الكود ملف خطك في هذا المجلد على موقعك",
                      "The CSS needs your font file in this folder on your site",
                    )
                  : t(
                      "لا يعمل الكود وحده على موقع آخر. يحتاج ملفات الخط في مجلد",
                      "The CSS does not work alone on another site. It needs the font files in",
                    )}{" "}
                <bdi>/fonts</bdi>
              </p>
              {!local(out.font) && (
                <button
                  className="dark getKit"
                  disabled={packing}
                  onClick={() => downloadKit(css(out), out)}
                >
                  <Package />
                  {t(
                    "تنزيل CSS مع الخطوط والرخصة ZIP",
                    "Download CSS, fonts and licence (ZIP)",
                  )}
                </button>
              )}
              {local(out.font) ? (
                <p>
                  {t(
                    "سمِّ ملفك حسب المسار في CSS",
                    "Rename your local file to match CSS",
                  )}{" "}
                  <bdi>{fonts[out.font].id}</bdi>
                </p>
              ) : (
                <div className="row">
                  {[...css(out).matchAll(/url\("([^"]+)"/g)].map(
                    ([_, url], i) => (
                      <a key={i} href={url} download>
                        {i ? "Latin" : "Arabic"} WOFF2
                      </a>
                    ),
                  )}
                  <a href={"/fonts/" + fonts[out.font].id + ".txt"} download>
                    OFL
                  </a>
                </div>
              )}
              <div className="row">
                <button
                  className="outline"
                  onClick={() =>
                    copy(
                      JSON.stringify(
                        local(out.font)
                          ? { ...out, fontId: fonts[out.font].id }
                          : out,
                      ),
                    )
                  }
                >
                  {t("نسخ إعداد العينة", "Copy settings")}
                </button>
                <button onClick={() => open("import")}>
                  {t("استيراد", "Import")}
                </button>
              </div>
            </section>
          </div>
        )}
        {page === 2 && (
          <div className="row">
            {localButton}
            <button
              className="outline"
              onClick={() => {
                setRecipe({
                  ...recipe,
                  ink: s.ink,
                  paper: s.paper,
                  dir: s.dir,
                  parts: recipe.parts.map((a, i) => ({
                    ...a,
                    id: fonts[cols[i].font].id,
                    w: cols[i].w,
                  })),
                });
                nav(3);
              }}
            >
              {t("توليف الخطين الأولين", "Pair first two fonts")}
            </button>
          </div>
        )}
      </main>
      <dialog
        className="fontDialog"
        aria-labelledby="fontHeading"
        ref={importRef}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => importRef.current?.querySelector("form")?.reset()}
      >
        <form onSubmit={loadFile}>
          <div className="spread">
            <h2 id="fontHeading">
              {t("استيراد خط محلي", "Import local font")}
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => importRef.current?.close()}
              aria-label={t("إغلاق", "Close")}
            >
              <X />
            </button>
          </div>
          <p>
            {t(
              "يُقرأ الملف على جهازك فقط ويُحذف من الذاكرة عند إعادة تحميل الصفحة أو إغلاقها. حتى أربعة ملفات.",
              "Files stay in memory only until reload or close. Up to four files.",
            )}
          </p>
          <bdi dir="ltr">TTF · OTF · WOFF · WOFF2 · 5 MB</bdi>
          <input
            name="font"
            type="file"
            aria-label={t("ملف الخط", "Font file")}
            aria-invalid={!!fontError}
            aria-describedby={fontError ? "fontError" : undefined}
            disabled={busy}
            onChange={() => fontFail("")}
            accept=".ttf,.otf,.woff,.woff2"
            required
          />
          <label>
            <input type="checkbox" required />
            {t(
              "لديّ إذن باستخدام هذا الخط",
              "I have permission to use this font",
            )}
          </label>
          {fontError && (
            <p id="fontError" role="alert">
              {fontError}
            </p>
          )}
          <button className="red" disabled={busy}>
            {busy ? t("جارٍ الفحص…", "Checking…") : t("تحميل الخط", "Load font")}
          </button>
        </form>
      </dialog>
      <dialog
        className="proof"
        ref={proof}
        onClose={() => presenting(false)}
        style={{ background: s.paper, color: s.ink }}
      >
        {present && <Preview s={s} />}
        <button
          aria-label={t("إنهاء العرض", "Exit proof")}
          onClick={() => proof.current?.close()}
        >
          <X />
        </button>
      </dialog>
      <dialog
        className="sampleDialog"
        aria-labelledby="sampleHeading"
        ref={modalRef}
        onCancel={() => dialog("")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (modal === "import") {
              try {
                const a = JSON.parse(input);
                if (a.fontId)
                  a.font = fonts.findIndex((f) => f.id === a.fontId);
                else if (local(a.font)) throw Error();
                if (!valid(a)) throw Error();
                target(null);
                apply(
                  Object.fromEntries(
                    Object.keys(initial).map((k) => [k, a[k as keyof Spec]]),
                  ) as Spec,
                );
              } catch {
                invalid(true);
                e.currentTarget.querySelector("textarea")?.focus();
                return;
              }
            } else if (modal !== "manual") {
              const items = [...lib.items];
              if (modal.startsWith("delete")) items.splice(+modal.slice(6), 1);
              else if (!input.trim()) {
                invalid(true);
                e.currentTarget.querySelector("input")?.focus();
                return;
              } else if (modal === "save")
                items.push({ title: input.trim(), s, group: group.trim() });
              else
                items[+modal.slice(4)] = {
                  ...items[+modal.slice(4)],
                  title: input.trim(),
                  group: group.trim(),
                };
              groupBy("");
              save({ ...lib, items });
            }
            dialog("");
          }}
        >
          <div className="spread">
            <h2 id="sampleHeading">
              {modal === "import"
                ? t("استيراد الإعداد", "Import settings")
                : modal === "manual"
                  ? t("انسخ النص يدويًا", "Copy manually")
                  : modal.startsWith("delete")
                    ? t("حذف النسخة؟", "Delete copy?")
                    : t("اسم النسخة", "Copy name")}
            </h2>
            <Icon title={t("إغلاق", "Close")} click={() => dialog("")}>
              <X />
            </Icon>
          </div>
          {modal === "import" || modal === "manual" ? (
            <textarea
              dir="ltr"
              aria-label="JSON / CSS"
              aria-invalid={bad}
              aria-describedby={bad ? "sampleIssue" : undefined}
              readOnly={modal === "manual"}
              onFocus={(e) => e.target.select()}
              value={input}
              onChange={(e) => {
                type(e.target.value);
                invalid(false);
              }}
            />
          ) : (
            !modal.startsWith("delete") && (
              <input
                aria-label={t("اسم النسخة", "Copy name")}
                aria-invalid={bad}
                aria-describedby={bad ? "sampleIssue" : undefined}
                maxLength={60}
                value={input}
                onChange={(e) => {
                  type(e.target.value);
                  if (e.target.value.trim()) invalid(false);
                }}
              />
            )
          )}
          {(modal === "save" || modal.startsWith("edit")) && (
            <label>
              {t("المجموعة (اختياري)", "Group (optional)")}
              <input
                maxLength={40}
                list="groups"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
              />
              <datalist id="groups">
                {groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </datalist>
            </label>
          )}
          {bad && (
            <p id="sampleIssue" role="alert">
              {modal === "import"
                ? t(
                    "تحقّق من إعداد العينة بصيغة JSON. لم تتغيّر العينة.",
                    "Check the sample JSON. Your sample is unchanged.",
                  )
                : t("أدخل اسم النسخة للحفظ.", "Enter a copy name to save.")}
            </p>
          )}
          <button className="red">{t("تأكيد", "Confirm")}</button>
        </form>
      </dialog>
      {kit && (
        <div className="kitNote" role="status">
          <p>
            <strong>{t("نُسخ الكود.", "CSS copied.")}</strong>{" "}
            {kitFiles(kit.css).files.length
              ? t(
                  "يحتاج ملفات الخط في موقعك ليعمل.",
                  "It needs the font files on your site to work.",
                )
              : t(
                  "ضع ملف خطك في موقعك بالاسم المكتوب في الكود.",
                  "Put your own font file on your site under the name in the CSS.",
                )}
          </p>
          {kitFiles(kit.css).files.length > 0 && (
            <button
              className="red"
              disabled={packing}
              onClick={() => downloadKit(kit.css, kit.s)}
            >
              <Package />
              {t("نزّلها مع الرخصة", "Download with licence")}
            </button>
          )}
          <Icon title={t("إغلاق", "Close")} click={() => offerKit(null)}>
            <X />
          </Icon>
        </div>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
