"use client";

import { createContext, useContext, useId, type ReactNode, type SVGProps } from "react";

export interface BrandMarkGeometry {
  viewBox: string;
  gradientId: string;
  paths: readonly string[];
  strokeWidth: number;
  gradient: { x1: number; y1: number; x2: number; y2: number; from: string; to: string };
}

const BrandMarkContext = createContext<BrandMarkGeometry | null>(null);

/** @aiPurpose Bind product-owned geometry to shared visual asset renderers.
 * @aiUsage Mount at the application's visual root; pass its canonical logo constants as geometry. */
export function BrandMarkProvider({ geometry, children }: { geometry: BrandMarkGeometry; children: ReactNode }) {
  return <BrandMarkContext value={geometry}>{children}</BrandMarkContext>;
}

/** @aiPurpose Keep one physical brand-mark renderer for the application and standalone design tools.
 * @aiUsage Bind through ProductBrandMark beneath BrandMarkProvider; the application owns geometry. */
export function BrandMarkSource(props: SVGProps<SVGSVGElement>) {
  const geometry = useContext(BrandMarkContext);
  const copyId = useId();
  if (!geometry) {
    throw new Error("ProductBrandMark requires BrandMarkProvider with application geometry");
  }
  const { gradient: LOGO_GRADIENT, paths: LOGO_PLANE_PATHS, viewBox: LOGO_VIEW_BOX, strokeWidth: LOGO_STROKE_WIDTH } = geometry;
  // Per copy: `url(#id)` paints from the first match on the page, which may be a hidden copy.
  const gradientId = `${geometry.gradientId}${copyId}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={LOGO_VIEW_BOX}
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1={LOGO_GRADIENT.x1}
          y1={LOGO_GRADIENT.y1}
          x2={LOGO_GRADIENT.x2}
          y2={LOGO_GRADIENT.y2}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor={LOGO_GRADIENT.from} />
          <stop offset="1" stopColor={LOGO_GRADIENT.to} />
        </linearGradient>
      </defs>

      <g
        fill={`url(#${gradientId})`}
        stroke={`url(#${gradientId})`}
        strokeWidth={LOGO_STROKE_WIDTH}
        strokeLinejoin="round"
      >
        {LOGO_PLANE_PATHS.map((planePath) => (
          <path key={planePath} d={planePath} />
        ))}
      </g>
    </svg>
  );
}

