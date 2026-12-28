import type { Messages } from "use-intl/core";

type FieldFormat = keyof Messages["Client"]["Admin"]["DatabaseDictionary"]["formats"];

export interface FieldDetails {
  message: keyof Messages["Client"]["Admin"]["DatabaseDictionary"]["fields"];
  format?: FieldFormat;
  references?: string;
}

export type FieldDescription = FieldDetails["message"] | FieldDetails;

export interface TableMetadata {
  source: string;
  columns: Record<string, FieldDescription>;
}
