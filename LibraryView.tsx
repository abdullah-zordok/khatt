import { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  Copy,
  Trash2,
  PenLine,
  Undo2,
  Plus,
  Columns2,
  ArrowUpRight,
} from "lucide-react";
import {
  commit,
  missing,
  loadShelf,
  revise,
  type Shelf,
  type Entry,
} from "./library";
import { type SystemConfig } from "./system";
import { fonts, family, contrast, initial } from "./domain";
import { SystemComparison } from "./SystemComparison";
import "./library.css";

function read() {
  try {
    return { shelf: loadShelf(localStorage), blocked: false };
  } catch {
    return { shelf: { v: 2, items: [] } as Shelf, blocked: true };
  }
}
export function useShelf(en: boolean) {
  const [state, set] = useState(read);
  const [failed, fail] = useState(false);
  const value = state.shelf;
  const error =
    state.blocked || failed
      ? en
        ? "Cannot safely write changes. Reload or check device storage."
        : "تعذّر حفظ التغييرات بأمان. أعد التحميل أو افحص التخزين."
      : "";
  function run(action: Parameters<typeof revise>[1]) {
    if (state.blocked) return false;
    try {
      const next = revise(value, action);
      commit(localStorage, value, next);
      set({ shelf: next, blocked: false });
      fail(false);
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  return { value, error, run };
}
type Props = {
  shelf: ReturnType<typeof useShelf>;
  c: SystemConfig;
  en: boolean;
  close: () => void;
  open: (c: SystemConfig, id: string) => void;
  copy: (v: string) => void;
  openFont: () => void;
};
export function LibraryView({
  shelf,
  c,
  en,
  close,
  open,
  copy,
  openFont,
}: Props) {
  const t = (a: string, b: string) => (en ? b : a);
  const n = (x: number) =>
    x.toLocaleString(en ? "en" : "ar-EG", {
      maximumFractionDigits: 1,
      useGrouping: false,
    });
  const {
    value: { items, deleted },
    error,
    run,
  } = shelf;
  const [mode, view] = useState(false);
  const [editing, edit] = useState<Entry | null>();
  const [name, type] = useState("");
  const [status, say] = useState("");
  const dlg = useRef<HTMLDialogElement>(null);
  const available = items.filter((item) => !missing(item.config).length);
  useLayoutEffect(() => {
    if (editing !== undefined) {
      dlg.current?.showModal();
      dlg.current?.querySelector("input")?.select();
    } else dlg.current?.close();
  }, [editing]);
  function start(item: Entry | null) {
    edit(item);
    type(item?.name || "");
  }
  const compare = available.length >= 2;
  if (mode && compare)
    return (
      <SystemComparison
        entries={available}
        en={en}
        close={() => {
          view(false);
          window.scrollTo(0, 0);
        }}
        copy={copy}
      />
    );
  return (
    <section className="systemShelf">
      <div className="shelfHead">
        <h1>{t("مكتبة الأنظمة", "System library")}</h1>
        <button onClick={close}>
          {t("العودة للمختبر", "Back to lab")}
          <ArrowUpRight />
        </button>
      </div>
      <div className="shelfActions">
        <button className="dark" onClick={() => start(null)}>
          <Plus />
          {t("حفظ الحالي باسم", "Save current as")}
        </button>
        <button
          disabled={!compare}
          className="red"
          onClick={() => {
            view(true);
            window.scrollTo(0, 0);
          }}
        >
          <Columns2 />
          {t("مقارنة نظامين", "Compare systems")}
        </button>
        {deleted && (
          <button
            onClick={() => {
              if (run({ type: "undo" }))
                say(t("استُعيد النظام المحذوف", "Deleted system restored"));
            }}
          >
            <Undo2 />
            {t("تراجع عن الحذف", "Undo delete")}
          </button>
        )}
      </div>
      {!compare && (
        <p>
          {t(
            "تحتاج المقارنة إلى نظامين بخطوط متاحة. احفظ إعداد المختبر أو انسخ نظامًا لتعديله.",
            "Comparison needs two systems with available fonts. Save your settings or duplicate a system to edit it.",
          )}
        </p>
      )}
      <div role="status">{status}</div>
      {error && <p role="alert">{error}</p>}
      {items.map((item, i) => {
        const { id, name, config } = item;
        const absent = missing(config);
        const ratio = contrast({ ...initial, ...config.recipe });
        const part = config.recipe.parts[0];
        const index = fonts.findIndex((f) => f.id === part.id);
        return (
          <article key={id} className="shelfRow">
            <div className="shelfText">
              <small>
                {n(i + 1).padStart(2, n(0))} / {n(items.length)}
              </small>
              <h2>
                <bdi>{name}</bdi>
              </h2>
              {absent.length ? (
                <div role="alert">
                  {t("ملف خط مفقود", "Missing font file")}{" "}
                  <bdi>{absent.join(", ")}</bdi>
                  <button onClick={openFont}>
                    {t("استيراد الملف الأصلي", "Load original file")}
                  </button>
                </div>
              ) : (
                <div className="fontNames">
                  {config.recipe.parts.map((p, j) => (
                    <span key={j}>
                      {fonts.find((f) => f.id === p.id)![en ? "en" : "ar"]}{" "}
                      <bdi>{n(p.w)}</bdi>
                    </span>
                  ))}
                </div>
              )}
            </div>
            {!absent.length ? (
              <div
                className="shelfPrint"
                dir="rtl"
                style={{
                  background: config.recipe.paper,
                  color: config.recipe.ink,
                  fontFamily: family(index),
                  fontWeight: part.w,
                }}
              >
                مَدِينَةُ الحُرُوفِ
              </div>
            ) : (
              <div className="unavailable">
                {t("المعاينة غير متاحة", "Preview unavailable")}
              </div>
            )}
            <div className="shelfMeta">
              <div className="statLine">
                <span>
                  {t("المقياس", "Scale")}{" "}
                  <bdi dir="ltr">{n(config.scale)}%</bdi>
                </span>
                <span>
                  {t("التباين", "Contrast")} <bdi dir="ltr">{n(ratio)}:1</bdi>
                </span>
              </div>
              <button
                disabled={!!absent.length}
                className="outline"
                onClick={() => open(config, id)}
              >
                {t("فتح وتعديل", "Open & edit")}
              </button>
            </div>
            <div className="row">
              <button onClick={() => start(item)}>
                <PenLine />
                {t("تسمية", "Rename")}
              </button>
              <button
                onClick={() => {
                  const entry = {
                    ...item,
                    id: crypto.randomUUID(),
                    name: t("نسخة من ", "Copy of ") + name.slice(0, 60),
                  };
                  if (run({ type: "add", entry }))
                    say(t("حُفظت نسخة مستقلة", "Independent copy saved"));
                }}
              >
                <Copy />
                {t("نسخ", "Duplicate")}
              </button>
              <button
                onClick={() => {
                  if (run({ type: "remove", id }))
                    say(
                      t(
                        "حُذف النظام. يمكنك التراجع.",
                        "System removed. You can undo this.",
                      ),
                    );
                }}
              >
                <Trash2 />
                {t("حذف", "Delete")}
              </button>
            </div>
          </article>
        );
      })}
      <dialog ref={dlg} onCancel={() => edit(undefined)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = name.trim();
            if (!title) return;
            if (
              run(
                editing
                  ? { type: "edit", id: editing.id, name: title }
                  : {
                      type: "add",
                      entry: {
                        id: crypto.randomUUID(),
                        name: title,
                        config: c,
                      },
                    },
              )
            ) {
              edit(undefined);
              say(t("حُفظت التغييرات", "Changes saved"));
            }
          }}
        >
          <h2>
            {editing
              ? t("تسمية النظام", "Rename system")
              : t("حفظ النظام الحالي", "Save current system")}
          </h2>
          <label>
            {t("اسم النظام", "System name")}
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button className="red" disabled={!name.trim()}>
              {t("حفظ", "Save")}
            </button>
            <button type="button" onClick={() => edit(undefined)}>
              {t("إلغاء", "Cancel")}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
