/** @aiPurpose Present resolved vectors, images and sprite crops with explicit accessible meaning. */
import type { ResolvedAsset } from "./contracts";

/** @aiPurpose Render a resource without owning theme or layout state.
 * @aiUsage Supply a resolved asset and either decorative=true or a contextual localized label. */
export function AssetView({ asset, className, decorative, label }: AssetViewProps) {
  const { source } = asset;
  const accessibility = {
    "aria-hidden": decorative ? true : undefined,
    "aria-label": decorative ? undefined : label,
    role: decorative ? undefined : "img",
    focusable: "false" as const,
  };

  if (source.kind === "vector") {
    const Vector = source.component;
    return <Vector {...accessibility} className={className} />;
  }

  if (source.kind === "sprite") {
    return (
      <svg {...accessibility} className={className} width={source.width} height={source.height}
        viewBox={`${source.x} ${source.y} ${source.width} ${source.height}`} overflow="hidden">
        <image href={source.src} width={source.sheetWidth} height={source.sheetHeight} />
      </svg>
    );
  }

  return (
    // oxlint-disable-next-line nextjs/no-img-element -- This URL adapter also runs in standalone previews; app consumers can provide a next/image adapter.
    <img className={className} src={source.src} width={source.width} height={source.height}
      alt={decorative ? "" : label} />
  );
}

type AssetViewProps = { asset: ResolvedAsset; className?: string } & (
  | { decorative: true; label?: never }
  | { decorative?: false; label: string }
);
