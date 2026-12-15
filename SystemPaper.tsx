import type { Ref } from "react";
import { PrintArt } from "./SpecimenArt";
import { family } from "./domain";
import { typeScale, type SystemConfig } from "./system";
export function SystemPaper({
  c,
  page,
  factor,
  stress = false,
  labels = [],
  n = String,
}: {
  c: SystemConfig;
  page: Ref<HTMLDivElement>;
  factor: number;
  stress?: boolean;
  labels?: string[];
  n?: (value: number) => string;
}) {
  const styles = typeScale(c),
    layout = c.template;
  const { ink, paper } = c.recipe;
  function data(i: number) {
    const s = styles[i];
    return {
      "data-level": i,
      style: {
        fontSize: s.px,
        fontFamily: family(s.font),
        fontWeight: s.w,
        lineHeight: s.line,
      },
    };
  }
  const narrow = c.width < 620;

  return (
    <div
      className={"proofPaper " + (narrow ? "slim " : "") + "template" + layout}
      ref={page}
      dir="rtl"
      lang="ar"
      style={{
        width: c.width,
        transform: "scale(" + factor + ")",
        color: ink,
        backgroundColor: paper,
        padding: Math.round(c.width * 0.045),
      }}
    >
      {stress ? (
        <div className="stress">
          {labels.map((l, i) => (
            <div key={l}>
              <small>
                {l} · <bdi dir="ltr">{n(styles[i].px)} px</bdi>
              </small>
              <div {...data(i)}>
                إِلَى بَيْتِي أَمْشِي · لُغَةٌ حيّة{" "}
                <bdi
                  style={{
                    display: "inline-block",
                    maxWidth: "100%",
                  }}
                  dir="ltr"
                >
                  2026 / Font
                </bdi>{" "}
                · ١٢٣
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="issueLine">
            <div {...data(3)}>
              {["دَوْرِيَّةُ المَدِينَة", "أدوات الكتابة", "دَفْتَرُ التَّرْجَمَة"][layout]}
            </div>
            <div {...data(3)} dir="ltr">
              {["VOL. 01   /   ٢٠٢٦", "№ 03   /   A5", "AR   /   EN"][layout]}
            </div>
          </div>
          <div className="lead">
            <div>
              <h2 {...data(0)}>
                {["مَدِينَةُ الحُرُوفِ", "دَفْتَرُ القَوْسِ", "بَيْنَ لُغَتَيْنِ"][layout]}
              </h2>
              <h3 {...data(1)}>
                {layout === 0 ? (
                  "كيف نقرأ الشَّارع؟"
                ) : layout === 1 ? (
                  "ورقٌ ناعم وخطوط خفيفة"
                ) : (
                  <bdi dir="ltr" lang="en">
                    Between two scripts
                  </bdi>
                )}
              </h3>
            </div>
            <PrintArt product={layout === 1} />
          </div>
          <div className="story">
            <div {...data(2)}>
              {
                [
                  "في الصَّباحِ، تَفتحُ المدينةُ كتابَها. نقرأُ أسماءَ الشَّوارعِ على اللَّافتات، ونَتتبّعُ انحناءةَ النُّونِ فوقَ بابِ المخبز.",
                  "صُمِّمَ هذا الدَّفترُ لتجاربِ الحُروف. تَتركُ الهوامشُ الواسعةُ مكانًا للتَّشكيلِ وملاحظاتِ القَلَم.",
                  "لكلِّ لغةٍ إيقاعُها. حين نقرأُ سطرينِ متقابلين، نبحثُ عن توازنِ الحروفِ والفراغ.",
                ][layout]
              }
            </div>
            {layout === 2 ? (
              <div {...data(2)} dir="ltr" lang="en">
                Every language has a rhythm. On facing lines, we look for
                balance between letters and space.
              </div>
            ) : (
              <div {...data(3)}>
                {layout === 0
                  ? "رسم ٠١ — قوسٌ في الحيّ القديم"
                  : "المقاس ١٤٨ × ٢١٠ مم"}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
