/** @aiPurpose Keep module composition and token selection independent of the workbench host. */
import type { Mode } from "./modules/foundations/catalog";

export interface WorkbenchModuleProps {
  mode: Mode;
  selectedToken?: string;
  values: Record<string, string>;
  onSelectToken: (name: string) => void;
}

export type ModuleId = "总览" | "基础" | "基础组件" | "公共类" | "编辑器" | "资产";

export interface ModuleDescriptor {
  id: Exclude<ModuleId, "总览">;
  count: number;
  unit: string;
  description: string;
}
