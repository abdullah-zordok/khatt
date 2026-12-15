// Original two-ink illustrations for the editorial proofs.
import { useId } from "react";
export function PrintArt({ product = false }: { product?: boolean }) {
  const uid = useId();
  if (product)
    return (
      <svg aria-hidden="true" viewBox="0 0 340 298" className="printArt">
        <path d="M20 238 166 268 318 210 164 170Z" fill="#111" />
        <g transform="translate(65 45) rotate(-12 106 96) skewY(8)">
          <rect x="18" y="9" width="185" height="224" fill="#111" />
          <path
            d="M24 214H204V228H24Z"
            fill="white"
            stroke="#111"
            strokeWidth="3"
          />
          <rect x="6" y="0" width="188" height="216" fill="#c32618" />
          <path d="M24 0V215" stroke="#111" strokeWidth="4" />
          <circle cx="108" cy="89" r="60" fill="white" />
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d={
                "M" +
                (43 + i * 6) +
                " 178V106 A" +
                (66 - i * 6) +
                " " +
                (66 - i * 6) +
                " 0 0 1 " +
                (175 - i * 6) +
                " 106 V178"
              }
              fill="none"
              stroke="#111"
              strokeWidth="3"
            />
          ))}
          <path d="M38 194H123M38 200H94" stroke="white" strokeWidth="2" />
        </g>
      </svg>
    );
  return (
    <svg aria-hidden="true" className="printArt" viewBox="0 0 348 286">
      <defs>
        <pattern
          id={uid + "etch"}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path d="M1 0V4" stroke="#111" strokeWidth="1.4" />
        </pattern>
        <clipPath id={uid + "sky"}>
          <circle cx="184" cy="119" r="109" />
        </clipPath>
      </defs>
      <circle cx="184" cy="119" r="109" fill="#c32618" />
      <g clipPath={"url(#" + uid + "sky)"} stroke="#fff">
        {Array.from({ length: 26 }, (_, i) => (
          <path
            key={i}
            d={"M60 " + (105 + i * 5) + "H303"}
            strokeWidth={i * 0.135}
          />
        ))}
      </g>
      <path d="M29 259V90H101V259ZM111 259V146H273V259Z" fill="white" />
      <path d="M29 259V90L79 59V259ZM79 59L113 81V259H79Z" fill="#111" />
      <path d="M79 59L113 81V259H79Z" fill="white" />
      <path d="M79 59L113 81V259H79Z" fill={"url(#" + uid + "etch)"} />
      <path d="M47 174V130Q47 117 60 113V165Z" fill="white" />
      <path
        d="M15 260V206H33V187H51V168H69V149H87V130H105V111H125V261Z"
        fill="#fff"
        stroke="#111"
        strokeWidth="2"
      />
      <path
        d="M109 261V150A89 89 0 0 1 287 150V261H242V157A44 44 0 0 0 154 157V261Z"
        fill="white"
        stroke="#111"
        strokeWidth="2"
      />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            (113 + i * 4.5) +
            " 261V151A" +
            (85 - i * 4.5) +
            " " +
            (85 - i * 4.5) +
            " 0 0 1 " +
            (283 - i * 4.5) +
            " 151V261"
          }
          stroke="#111"
          strokeWidth="2.4"
          fill="none"
        />
      ))}
      <path d="M154 260V157A44 44 0 0 1 242 157V260Z" fill="#111" />
      <path d="M179 260V166A32 32 0 0 1 242 158V260Z" fill="white" />
      <path
        d="M179 258V238H191V222H203V206H215V190H227V174H242V260Z"
        fill="#c32618"
      />
      <path d="M264 260V210H284V192H304V174H324V260Z" fill="#111" />
      <path
        d="M5 261H342M22 267H274M90 273H317"
        stroke="#111"
        strokeWidth="1.6"
      />
    </svg>
  );
}
