/** @aiPurpose Preserve existing locale markers as managed, identity-preserving SVG sources. */
import { useId } from "react";
import type { SVGProps } from "react";
import { semanticVector } from "../../vectors/index";

// Emoji flags don't render on Windows, and the full flag-icons set is too large.
// Add one SVG per LOCALES entry; Spain uses the small civil ensign because the
// full crest is unreadable here and its SVG is about 80KB.
function EnglishLocaleMarkSource(props: SVGProps<SVGSVGElement>) {
  const starId = `locale-us-${useId()}`;
  return (
    <svg viewBox="0 0 640 480" {...props}>
      <path fill="#bd3d44" d="M0 0h640v480H0" />
      <path
        stroke="#fff"
        strokeWidth="37"
        d="M0 55.3h640M0 129h640M0 203h640M0 277h640M0 351h640M0 425h640"
      />
      <path fill="#192f5d" d="M0 0h364.8v258.5H0" />
      <marker id={starId} markerHeight="30" markerWidth="30">
        <path fill="#fff" d="m14 0 9 27L0 10h28L5 27z" />
      </marker>
      <path
        fill="none"
        markerMid={`url(#${starId})`}
        d="m0 0 16 11h61 61 61 61 60L47 37h61 61 60 61L16 63h61 61 61 61 60L47 89h61 61 60 61L16 115h61 61 61 61 60L47 141h61 61 60 61L16 166h61 61 61 61 60L47 192h61 61 60 61L16 218h61 61 61 61 60z"
      />
    </svg>
  );
}
/** @aiPurpose Represent the existing en locale marker while preserving its identity.
 * @aiUsage Keep the translated language name on the surrounding control; consume .asset for metadata. */
export const EnglishLocaleMark = /* @__PURE__ */ semanticVector({ name: "identity.locale.en", description: "Existing en locale marker; do not replace its identity for a visual theme",
 kind: "vector", fallbackStyle: "default", variants: { default: { common: { kind: "vector", id: "locale.en", origin: "Existing src/app/[locale]/_components/preferences/locale-flag.tsx artwork", component: EnglishLocaleMarkSource } } },
});

function SpanishLocaleMarkSource(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 640 480" {...props}>
      <path fill="#AA151B" d="M0 0h640v480H0z" />
      <path fill="#F1BF00" d="M0 120h640v240H0z" />
    </svg>
  );
}
/** @aiPurpose Represent the existing es locale marker while preserving its identity.
 * @aiUsage Keep the translated language name on the surrounding control; consume .asset for metadata. */
export const SpanishLocaleMark = /* @__PURE__ */ semanticVector({ name: "identity.locale.es", description: "Existing es locale marker; do not replace its identity for a visual theme",
 kind: "vector", fallbackStyle: "default", variants: { default: { common: { kind: "vector", id: "locale.es", origin: "Existing src/app/[locale]/_components/preferences/locale-flag.tsx artwork", component: SpanishLocaleMarkSource } } },
});

function ChineseLocaleMarkSource(props: SVGProps<SVGSVGElement>) {
  const starId = `locale-cn-${useId()}`;
  return (
    <svg viewBox="0 0 30 20" {...props}>
      <path fill="#DE2910" d="M0 0h30v20H0z" />
      <g fill="#FFDE00">
        <path id={starId} d="m5 2 1.76 5.43-4.61-3.36h5.7L3.24 7.43z" />
        <use href={`#${starId}`} transform="translate(10 2) rotate(23) scale(.333) translate(-5 -5)" />
        <use href={`#${starId}`} transform="translate(12 4) rotate(46) scale(.333) translate(-5 -5)" />
        <use href={`#${starId}`} transform="translate(12 7) rotate(70) scale(.333) translate(-5 -5)" />
        <use href={`#${starId}`} transform="translate(10 9) rotate(20) scale(.333) translate(-5 -5)" />
      </g>
    </svg>
  );
}
/** @aiPurpose Represent the existing zh locale marker while preserving its identity.
 * @aiUsage Keep the translated language name on the surrounding control; consume .asset for metadata. */
export const ChineseLocaleMark = /* @__PURE__ */ semanticVector({ name: "identity.locale.zh", description: "Existing zh locale marker; do not replace its identity for a visual theme",
 kind: "vector", fallbackStyle: "default", variants: { default: { common: { kind: "vector", id: "locale.zh", origin: "Existing src/app/[locale]/_components/preferences/locale-flag.tsx artwork", component: ChineseLocaleMarkSource } } },
});
