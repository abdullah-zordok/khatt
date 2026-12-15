import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, AlertTriangle } from "lucide-react";
import { sampleRules, fonts, local, family, type Spec } from "./domain";
import { faceMatches, measureBlock } from "./wrapMetrics";
import "./wrapProof.css";

export function loadFaces(s: Spec) {
  return Promise.all(
    family(s.font)
      .split(", ")
      .slice(0, local(s.font) ? 1 : 2)
      .map(async (face) => {
        const loaded = await document.fonts.load(
          s.w + " " + s.size + "px " + face,
          "خَطّ Font",
        );
        if (
          !loaded.some(
            (f) =>
              f.status === "loaded" &&
              faceMatches(f.family, f.weight, face, s.w),
          )
        )
          throw Error("face");
      }),
  );
}
export function WrapProof({
  index,
  sample: s,
  en,
  width,
  limit,
  retry,
  reload,
}: {
  index: HTMLDivElement | null;
  sample: Spec;
  en: boolean;
  width: number;
  limit: number;
  retry: number;
  reload: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    pan = useRef<HTMLDivElement>(null);
  const [result, report] = useState<{
    key: string;
    value?: ReturnType<typeof measureBlock>;
  }>();
  const [wide, resize] = useState(false);
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const name = en ? fonts[s.font].en : fonts[s.font].ar;
  const rules = sampleRules(s),
    empty = !s.text.trim();
  const key = JSON.stringify([rules, s.text, width, retry]);
  useLayoutEffect(() => {
    const node = ref.current!,
      container = pan.current!;
    node.style.cssText = rules + "width:" + width + "px;";
    container.scrollTo(0, 0);
    const ro = new ResizeObserver(() => resize(container.clientWidth < width));
    ro.observe(container);
    let live = true;
    if (!empty)
      loadFaces(s)
        .then(() => {
          if (live) report({ key, value: measureBlock(node) });
        })
        .catch(() => {
          if (live) report({ key });
        });
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [key]);
  const current = result?.key === key ? result : null;
  const value = current?.value;
  const ok = value && value.lines <= limit && !value.overflow;
  const state = empty
    ? "empty"
    : !current
      ? "waiting"
      : !value
        ? "error"
        : ok
          ? "fit"
          : "over";
  const move = (dir: number) =>
    pan.current?.scrollBy({ left: dir * pan.current.clientWidth * 0.72 });
  return (
    <div className="wrapProof">
      {index &&
        createPortal(
          <button
            data-state={state}
            onClick={() => {
              const target = pan.current!;
              target.focus({ preventScroll: true });
              target.closest("section")?.scrollIntoView({ block: "start" });
            }}
          >
            <span>{name}</span>
            <bdi>
              {empty ? (
                "—"
              ) : !current ? (
                "…"
              ) : !value ? (
                t("تعذّر القياس", "Unavailable")
              ) : (
                <>
                  {ok ? t("يتّسع", "Fits") : t("لا يتّسع", "Doesn’t fit")} ·{" "}
                  <bdi dir="ltr">
                    {value.lines} / {limit}
                  </bdi>
                </>
              )}
            </bdi>
          </button>,
          index,
        )}
      <div className="wrapSummary" role="status" data-state={state}>
        {empty ? (
          t("اكتب عنوانًا للقياس", "Enter a title")
        ) : !current ? (
          t("تحميل الخط…", "Loading font…")
        ) : !value ? (
          <button className="wrapRetry" onClick={reload}>
            {t("تعذّر تحميل الخط · أعد المحاولة", "Font unavailable · Retry")}
          </button>
        ) : (
          <>
            <strong>
              {ok ? <Check /> : <AlertTriangle />}
              {ok ? t("يتّسع", "Fits") : t("لا يتّسع", "Doesn’t fit")}
            </strong>
            <span>
              {t("الأسطر", "Lines")}{" "}
              <bdi dir="ltr" className="wrapLines">
                {value.lines} / {limit}
              </bdi>
            </span>
            <span className="wrapOverflow" data-px={value.overflow}>
              {value.overflow ? (
                <>
                  {t("تجاوز أفقي", "Overflow")}{" "}
                  <bdi dir="ltr">{value.overflow} px</bdi>
                </>
              ) : (
                t("دون تجاوز أفقي", "No horizontal overflow")
              )}
            </span>
          </>
        )}
      </div>
      <div
        className="wrapPan"
        ref={pan}
        tabIndex={0}
        role="region"
        aria-label={name + " · " + width + " px"}
        dir={s.dir}
      >
        <div
          className="wrapPage"
          style={{
            background: s.paper,
            visibility: value ? "visible" : "hidden",
            height: value ? "auto" : 0,
            overflow: value ? "visible" : "hidden",
          }}
        >
          <div
            className="wrapText"
            ref={ref}
            dir={s.dir}
            lang={s.dir === "rtl" ? "ar" : "en"}
          >
            {s.text}
          </div>
        </div>
      </div>
      <div className="wrapCaption" dir="ltr">
        {wide && value && (
          <button
            aria-label={t("تحريك لليسار", "Pan left")}
            onClick={() => move(-1)}
          >
            <ArrowLeft />
          </button>
        )}
        <bdi>
          {width} px · {s.size}px / {s.line} · {s.w}
        </bdi>
        {wide && value && (
          <button
            aria-label={t("تحريك لليمين", "Pan right")}
            onClick={() => move(1)}
          >
            <ArrowRight />
          </button>
        )}
      </div>
    </div>
  );
}
