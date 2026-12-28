/** @aiPurpose Bind semantic SVG components to the same documented asset definition used by previews and theme resolution. */
import { forwardRef } from "react";
import type { ForwardRefExoticComponent, PropsWithoutRef, RefAttributes, SVGProps } from "react";

import type { AssetDefinition, AssetTheme, VectorAssetSource } from "../contracts";
import { resolveAsset } from "../resolve";

const defaultTheme: AssetTheme = { style: "default", mode: "light" };

/** @aiPurpose Keep SVG sizing/ref props while adding an explicit, host-owned theme input.
 * @aiUsage Omit theme for the declared default binding; pass the host theme for another style or mode. */
interface SemanticIconProps extends SVGProps<SVGSVGElement> {
  size?: string | number;
  title?: string;
  absoluteStrokeWidth?: boolean;
  theme?: AssetTheme;
}

/** @aiPurpose Expose a reusable SVG component and its canonical resource definition.
 * @aiUsage Read .asset for metadata or explicit resolution; render the component with normal SVG props. */
export interface SemanticIcon extends ForwardRefExoticComponent<PropsWithoutRef<SemanticIconProps> & RefAttributes<SVGSVGElement>> {
  readonly asset: AssetDefinition<VectorAssetSource>;
}

/** @aiPurpose Register a source once and preserve SVG props/ref through explicit theme resolution.
 * @aiUsage Define bindings only in resource families; use semantic component exports in consumers. */
export function semanticVector(asset: AssetDefinition<VectorAssetSource>): SemanticIcon {
  const Icon = forwardRef<SVGSVGElement, SemanticIconProps>(function SemanticVector({ theme = defaultTheme, ...props }, ref) {
    const resolved = resolveAsset({ asset, theme });
    const Source = resolved.source;
    if (Source.kind !== "vector") {
      throw new Error(`Expected vector asset: ${asset.name}`);
    }
    const Component = Source.component;
    return <Component {...props} ref={ref} />;
  });
  Icon.displayName = asset.name;
  return Object.assign(Icon, { asset });
}
