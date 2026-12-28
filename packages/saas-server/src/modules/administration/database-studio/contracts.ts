/** @aiPurpose Browser administrator data-query protocol and atomic execution results. */
import type { DatabaseStudioRequest } from "@xsaas/saas-server/modules/diagnostics/schemas/database-studio.schema.ts";

/** @aiPurpose Execute validated data SQL without schema or connection commands. @aiUsage The browser route verifies cookie identity and Origin; transactions submit one atomic batch. */
export interface DatabaseStudio {
  execute(input: DatabaseStudioRequest): Promise<DatabaseStudioResult>;
}

export interface DatabaseStudioResult {
  rows: Record<string, unknown>[] | Record<string, unknown>[][];
  rowsRead: number;
  rowsWritten: number;
}

export interface DatabaseStudioStatement {
  sql: string;
  parameters: (string | number | null)[];
}

/** @aiPurpose Preserve one prepared execution or one atomic batch. @aiUsage Return committed result counts without retrying writes. */
export interface DatabaseStudioExecutor {
  execute(input: { statements: DatabaseStudioStatement[]; atomic: boolean }): Promise<{ rows: Record<string, unknown>[]; rowsRead: number; rowsWritten: number }[]>;
}
