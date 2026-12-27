import { useId } from "react";
import type { trophies } from "@/lib/study-progress";

type Medal = typeof trophies[number];
export function Cup({ metal }: Pick<Medal, "metal">) {
  const id = useId();
  const fill = "url(#" + id + ")";
  return (
    <svg viewBox="0 0 120 112" className="study-cup h-full w-full" data-metal={metal} aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="var(--shade)" />
          <stop offset=".18" stopColor="var(--metal)" />
          <stop offset=".32" stopColor="var(--shine)" />
          <stop offset=".55" stopColor="var(--metal)" />
          <stop offset=".86" stopColor="var(--shade)" />
          <stop offset="1" stopColor="var(--metal)" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="103" rx="37" ry="5" fill="var(--base)" opacity=".09" />
      <path d="M32 24H15Q16 54 42 54M88 24H105Q104 54 78 54" stroke="var(--shade)" strokeWidth="7" fill="none" strokeLinejoin="round"/>
      <path d="M32 23H15Q16 53 42 53M88 23H105Q104 53 78 53" stroke="var(--metal)" strokeWidth="4" fill="none" strokeLinejoin="round"/>
      <path d="M52 62H68Q63 79 79 82H41Q57 79 52 62" fill={fill}/>
      <path d="M31 17H89C89 52 77 68 60 68S31 52 31 17" fill={fill}/>
      <rect x="27" y="13" width="66" height="8" rx="4" fill={fill} stroke="var(--shade)" />
      <circle cx="60" cy="41" r="16" fill="var(--shade)" stroke="var(--shine)" strokeWidth="2"/>
      <path d="M60 29L64 37L73 39L66 45L68 54L60 49L52 54L54 45L47 39L56 37Z" fill="var(--shine)" />
      <rect x="39" y="80" width="42" height="7" rx="3" fill={fill}/>
      <path d="M38 86H82L87 99Q88 103 83 103H37Q32 103 33 99Z" fill="var(--base)"/>
      <rect x="46" y="90" width="28" height="9" rx="2" fill="var(--plate)"/>
      <path d="M99 1L102 10L110 13L102 16L99 25L96 16L88 13L96 10ZM19 58L22 66L30 69L22 72L19 80L16 72L8 69L16 66Z" fill="var(--plate)"/>
    </svg>
  );
}
