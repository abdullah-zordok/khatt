import { useRef, useState } from "react";
import { FolderOpen, Copy, Trash2, Undo2, X } from "lucide-react";
import {
  readProjects,
  readVersions,
  restoreVersion,
  writeProjects,
  openProject,
  saved,
  discardMessage,
  type Project,
  type Work,
} from "./projects";
import { exportTransfer, readTransfer } from "./transfer";
import ProjectReview from "./ProjectReview";
import { FileUp, FileDown } from "lucide-react";
import { missing } from "./library";
export default function PosterProjects({
  en,
  d,
  set,
}: {
  en: boolean;
  d: Work;
  set: (d: Work) => void;
}) {
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const dialog = useRef<HTMLDialogElement>(null);
  const [versions, history] = useState<Project[]>([]);
  const [items, list] = useState<Project[]>([]),
    [name, rename] = useState(""),
    [error, warn] = useState(""),
    [notice, announce] = useState(""),
    [removed, trash] = useState<{
      versions: Project[];
      index: number;
      p: Project;
      detached?: Work;
      original: Work;
    } | null>(null);
  const failed = t(
    "تعذّر الوصول إلى التخزين. لم يُحفظ التغيير وبقيت المسودة.",
    "Storage failed. Changes were not saved. Your draft is intact.",
  );
  const conflict = t(
    "تغيّرت المشاريع. أعد فتح القائمة واحفظ نسخة جديدة.",
    "Projects changed. Reopen the list and save a new copy.",
  );
  const title = t("مشاريع الملصقات", "Poster projects");
  const picker = useRef<HTMLInputElement>(null),
    pending = useRef(0);
  const [incoming, review] = useState<Project>(),
    [busy, loading] = useState(false);
  async function inspect(file?: File) {
    if (!file) return;
    const request = ++pending.current;
    warn("");
    announce("");
    loading(true);
    try {
      const project = await readTransfer(file);
      if (request === pending.current && dialog.current?.open) review(project);
    } catch (e) {
      if (request !== pending.current) return;
      const messages: Record<string, string> = {
        size: t(
          "اختر ملفًا غير فارغ حتى 32 كيلوبايت.",
          "Choose a nonempty file up to 32 KB.",
        ),
        kind: t(
          "اختر ملف مشروع ملصق بصيغة JSON.",
          "Choose a poster project JSON file.",
        ),
        version: t(
          "إصدار غير مدعوم. يتطلب الاستيراد الإصدار 1.",
          "Unsupported version. Import requires version 1.",
        ),
      };
      warn(
        messages[(e as Error).message] ||
          t(
            "ملف تالف أو إعدادات غير صالحة.",
            "Invalid project file or settings.",
          ),
      );
    } finally {
      if (request === pending.current) loading(false);
    }
  }
  function accept(copyName: string, keep = false, candidate?: Project) {
    if (!incoming || (!keep && d.dirty && !confirm(discardMessage(en)))) return;
    const fresh = saved(
      { ...openProject(candidate ?? incoming), id: "" },
      copyName,
    );
    if (
      !commit(
        [fresh, ...items],
        candidate
          ? t(
              "حُفظت التعديلات في نسخة مستقلة وبقيت المسودة مفتوحة",
              "Changes saved as a new copy. Your draft is still open.",
            )
          : keep
            ? t(
                "حُفظت النسخة وبقيت المسودة مفتوحة",
                "Copy saved. Your draft is still open.",
              )
            : "",
      )
    )
      return;
    review(undefined);
    if (keep) {
      dialog.current?.scrollTo(0, 0);
      return;
    }
    set(openProject(fresh));
    dialog.current!.close();
  }
  function show() {
    rename(d.name);
    announce("");
    warn("");
    try {
      list(readProjects(localStorage));
      history(readVersions(localStorage));
    } catch {
      list([]);
      warn(failed);
    }
    dialog.current!.showModal();
  }
  function commit(next: Project[], message: string, recovered: Project[] = []) {
    try {
      list(writeProjects(localStorage, items, next, recovered));
      history(readVersions(localStorage));
      warn("");
      announce(message);
      return true;
    } catch (e) {
      announce("");
      warn((e as Error).message === "conflict" ? conflict : failed);
      return false;
    }
  }
  function save(copy: boolean) {
    if (!name.trim()) {
      warn(t("أدخل اسم المشروع", "Enter a project name"));
      return;
    }
    const old = items.find((p) => p.id === d.id);
    if (!copy && d.id && old?.revision !== d.revision) {
      warn(conflict);
      return;
    }
    const p = saved(copy ? { ...d, id: "" } : d, name);
    if (
      commit(
        [p, ...items.filter((i) => i.id !== p.id)],
        t("حُفظ محليًا", "Saved locally"),
      )
    ) {
      set(openProject(p));
      rename(p.name);
    }
  }
  function open(p: Project) {
    if (d.dirty && !confirm(discardMessage(en))) return;
    set(openProject(p));
    dialog.current!.close();
  }
  function remove(p: Project, index: number) {
    if (
      !commit(
        items.filter((i) => i.id !== p.id),
        t("حُذف المشروع", "Project deleted"),
      )
    )
      return;
    const detached =
      p.id === d.id
        ? { ...d, id: "", revision: "", name: "", dirty: true }
        : undefined;
    trash({
      index,
      p,
      detached,
      original: d,
      versions: versions.filter((v) => v.id === p.id),
    });
    if (detached) set(detached);
  }
  function undo() {
    if (!removed) return;
    const next = [...items];
    next.splice(removed.index, 0, removed.p);
    if (
      commit(next, t("استُعيد المشروع", "Project restored"), removed.versions)
    ) {
      if (d === removed.detached) set(removed.original);
      trash(null);
    }
  }
  return (
    <>
      <button className="projectTrigger" onClick={show}>
        <FolderOpen />
        {title}
      </button>
      <input
        type="file"
        className="transferFile"
        hidden
        ref={picker}
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void inspect(file);
        }}
      />
      {incoming && (
        <ProjectReview
          en={en}
          p={incoming}
          d={d}
          names={items.map((item) => item.name)}
          error={error}
          cancel={() => {
            review(undefined);
            warn("");
          }}
          accept={accept}
        />
      )}
      <dialog
        onClose={() => {
          pending.current++;
          loading(false);
        }}
        className="projectsDialog"
        ref={dialog}
        aria-labelledby="projectsHeading"
      >
        <div className="spread">
          <h2 id="projectsHeading">{title}</h2>
          <button
            className="icon"
            aria-label={t("إغلاق", "Close")}
            onClick={() => dialog.current!.close()}
          >
            <X />
          </button>
        </div>
        <p>
          {t(
            "احفظ النص والمقاسات في هذا المتصفح فقط. ملفات الخطوط لا تُحفظ.",
            "Save text and sizes in this browser only. Font files stay out of storage.",
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
        >
          <label>
            {t("اسم المشروع", "Project name")}
            <input
              dir="auto"
              maxLength={64}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <div className="projectActions">
            <button className="red" type="submit">
              {d.id
                ? t("حفظ التعديلات", "Save changes")
                : t("حفظ المشروع", "Save project")}
            </button>
            {d.id && (
              <button
                type="button"
                className="outline saveCopy"
                onClick={() => save(true)}
              >
                {t("حفظ كنسخة", "Save as copy")}
              </button>
            )}
          </div>
        </form>
        <section className="transferEntry">
          <button
            className="importProject"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <FileUp />
            {busy
              ? t("جارٍ الفحص…", "Reading…")
              : t("فتح مشروع JSON", "Open project JSON")}
          </button>
          <small>
            {t(
              "صدّر مشروعًا محفوظًا من زر JSON بجوار اسمه. يشمل النصوص والإعدادات وبصمة الخط المحلي، دون ملفات الخطوط أو الصور.",
              "Export a saved project with its JSON button. Includes text, settings and local font fingerprints. No font files or images.",
            )}
          </small>
        </section>
        {error ? <p role="alert">{error}</p> : <p role="status">{notice}</p>}
        {removed && (
          <button className="restoreProject" onClick={undo}>
            <Undo2 />
            {t("تراجع عن الحذف", "Undo deletion")} · <bdi>{removed.p.name}</bdi>
          </button>
        )}
        {!items.length && !error && (
          <p>{t("لا توجد مشاريع محفوظة بعد", "No saved projects yet")}</p>
        )}
        {items.map((p, index) => (
          <div key={p.id}>
            <div className="projectRow" data-active={p.id === d.id}>
              <button
                className="openProject"
                aria-label={t("فتح", "Open") + " " + p.name}
                onClick={() => open(p)}
              >
                <bdi>{p.name}</bdi>
                <small>
                  {missing(p.system).length
                    ? t("ينقصه خط", "Missing font")
                    : p.title || "—"}{" "}
                  · <bdi dir="ltr">{p.scales.join("% / ")}%</bdi>
                </small>
              </button>
              <button
                className="exportProject"
                aria-label={t("تصدير JSON", "Export JSON") + " " + p.name}
                onClick={() => exportTransfer(p)}
              >
                <FileDown /> JSON
              </button>
              <button
                className="copyProject"
                aria-label={t("نسخ", "Duplicate") + " " + p.name}
                onClick={() => {
                  const clone = saved(
                    { ...openProject(p), id: "" },
                    p.name.slice(0, 52) + t(" · نسخة", " · Copy"),
                  );
                  commit(
                    [clone, ...items],
                    t("نُسخ المشروع", "Project duplicated"),
                  );
                }}
              >
                <Copy />
              </button>
              <button
                className="deleteProject"
                aria-label={t("حذف", "Delete") + " " + p.name}
                onClick={() => remove(p, index)}
              >
                <Trash2 />
              </button>
            </div>
            {versions.some((v) => v.id === p.id) && (
              <details className="posterHistory">
                <summary>
                  {t("نسخ سابقة", "Previous versions")} · {p.name}
                </summary>
                {versions
                  .filter((v) => v.id === p.id)
                  .map((v, i) => (
                    <button
                      key={v.revision}
                      onClick={() => {
                        if (d.dirty && !confirm(discardMessage(en))) return;
                        set(restoreVersion(p, v));
                        dialog.current?.close();
                      }}
                    >
                      {t("استعادة للتحرير", "Restore for editing")} {i + 1} ·{" "}
                      <bdi>{v.title.slice(0, 35) || v.name}</bdi> ·{" "}
                      {v.scales.join("/")}%
                    </button>
                  ))}
              </details>
            )}
          </div>
        ))}
      </dialog>
    </>
  );
}
