/** @aiPurpose Retain Prisma Studio and its SQLite adapter while isolating every BFF request in native typed spies. */
import { fn } from "storybook/test";
import type { createStudioBFFClient as NativeFactory } from "@prisma/studio-core/data/bff";

/** @aiPurpose Control native Studio requests without a database or network. @aiUsage Generic reads support refusal or an empty schema; populated query results need a typed scene adapter. */
const studioBff = {
  execute: fn<(...args: Parameters<ReturnType<typeof NativeFactory>["execute"]>) => Promise<[Error] | [null, never[]]>>(),
  executeSequence: fn<(...args: Parameters<ReturnType<typeof NativeFactory>["executeSequence"]>) => Promise<[[Error]]>>(),
  executeTransaction: fn<ReturnType<typeof NativeFactory>["executeTransaction"]>(),
  lintSql: fn<ReturnType<typeof NativeFactory>["lintSql"]>(),
} satisfies ReturnType<typeof NativeFactory>;

/** @aiPurpose Supply the local BFF to the real Studio component. @aiUsage The Storybook host aliases only the external data/bff module. */
export const createStudioBFFClient = fn<typeof NativeFactory>(() => studioBff);

/** @aiPurpose Clear queries and restore deterministic unavailability. @aiUsage Host beforeEach runs this before scene-specific schema fixtures. */
export function resetStudioBff() {
  const error = new Error("Unconfigured Storybook Studio BFF request");
  studioBff.execute.mockReset().mockResolvedValue([error]);
  studioBff.executeSequence.mockReset().mockResolvedValue([[error]]);
  studioBff.executeTransaction.mockReset().mockResolvedValue([error]);
  studioBff.lintSql.mockReset().mockResolvedValue([error]);
  createStudioBFFClient.mockReset().mockReturnValue(studioBff);
}
