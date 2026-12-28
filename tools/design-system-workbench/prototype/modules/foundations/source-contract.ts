/** @aiPurpose Define the serializable build-time CSS catalogue shared by the parser and browser. */
import type { Mode, Style } from "./catalog";

export interface SourceToken {
  name: string;
  layer: "foundation" | "semantic" | "theme" | "adapter";
  source: string;
  references: string[];
  derived: boolean;
  values: Record<Style, Record<Mode, string>>;
}

export interface FoundationSource {
  tokens: SourceToken[];
  buildTimeTokens: { name: string; value: string; source: string }[];
  fingerprint: string;
}
