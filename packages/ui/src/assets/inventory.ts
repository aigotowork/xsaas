/** @aiPurpose Expose the complete semantic vector catalogue to design tools without widening runtime icon imports. */
import * as actions from "./families/icons/actions";
import * as navigation from "./families/icons/navigation";
import * as feedback from "./families/icons/feedback";
import * as subjects from "./families/icons/subjects";
import * as alignment from "./families/editor/alignment";
import * as commands from "./families/editor/commands";
import * as content from "./families/editor/content";
import * as formatting from "./families/editor/formatting";
import * as headings from "./families/editor/headings";
import * as disclosure from "./families/editor/navigation";
import * as structure from "./families/editor/structure";
import * as identities from "./families/identity/index";
import * as locales from "./families/identity/locales";
import { HeadlineAccent } from "./families/decoration";
import { ProductBrandMark } from "./families/brand";
import type { AssetDefinition } from "./contracts";
import type { SemanticIcon } from "./vectors/index";

/** @aiPurpose Connect a semantic definition to its public consumption entry.
 * @aiUsage Documentation and workbenches read metadata here; application code imports the named binding directly. */
export interface AssetInventoryEntry {
  readonly asset: AssetDefinition;
  readonly category: string;
  readonly module: string;
  readonly exportName: string;
}

/** @aiPurpose Collect canonical definitions without copying their values or source geometry.
 * @aiUsage Import only when the complete catalogue is needed; this entry deliberately includes all registered vector families. */
export const assetInventory: readonly AssetInventoryEntry[] = [
  ...entries({ category: "图标 / 操作", path: "icons/actions", family: actions }),
  ...entries({ category: "图标 / 导航", path: "icons/navigation", family: navigation }),
  ...entries({ category: "图标 / 反馈", path: "icons/feedback", family: feedback }),
  ...entries({ category: "图标 / 对象", path: "icons/subjects", family: subjects }),
  ...entries({ category: "编辑器", path: "editor/alignment", family: alignment }),
  ...entries({ category: "编辑器", path: "editor/commands", family: commands }),
  ...entries({ category: "编辑器", path: "editor/content", family: content }),
  ...entries({ category: "编辑器", path: "editor/formatting", family: formatting }),
  ...entries({ category: "编辑器", path: "editor/headings", family: headings }),
  ...entries({ category: "编辑器", path: "editor/navigation", family: disclosure }),
  ...entries({ category: "编辑器", path: "editor/structure", family: structure }),
  ...entries({ category: "身份 / 品牌", path: "identity", family: identities }),
  ...entries({ category: "身份 / 语言", path: "identity/locales", family: locales }),
  ...entries({ category: "品牌", path: "brand", family: { ProductBrandMark } }),
  ...entries({ category: "装饰", path: "decoration", family: { HeadlineAccent } }),
];

function entries({ category, path, family }: { category: string; path: string; family: Record<string, SemanticIcon> }): AssetInventoryEntry[] {
  return Object.entries(family).map(([exportName, component]) => ({
    asset: component.asset, category, exportName, module: `@/design-system/assets/families/${path}`,
  }));
}
