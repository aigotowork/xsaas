/** @aiPurpose Encode native D1 timestamps and distinguish a guarded insert from a committed no-op. */
import "server-only";

/** @aiPurpose Match Drizzle timestamp encoding in native statements. @aiUsage Apply before binding Date values to integer timestamp columns. */
export function toUnixSeconds(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

/** @aiPurpose Interpret a single guarded insert. @aiUsage A successful conditional INSERT with zero changes means its guard refused the write. */
export function didInsert(result: { meta?: { changes?: number } } | undefined): boolean {
  return (result?.meta?.changes ?? 0) === 1;
}
