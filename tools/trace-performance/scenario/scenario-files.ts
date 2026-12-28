/** @aiPurpose Bounded local evidence reads and exclusive private mode0600 JSON persistence. */
import { open, unlink } from "node:fs/promises";
import { SCENARIO_LIMITS } from "../scenario-contracts.ts";

/** @aiPurpose Read a bounded regular JSON file without echoing private parse/path details. @aiUsage CLI inputs only; no environment discovery or network access. */
export async function readScenarioJson(path: string): Promise<unknown> {
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > SCENARIO_LIMITS.fileBytes) {
      throw new Error("Scenario input must be a bounded regular JSON file.");
    }
    const content = Buffer.alloc(SCENARIO_LIMITS.fileBytes + 1);
    const { bytesRead } = await file.read(content, 0, content.length, 0);
    if (bytesRead > SCENARIO_LIMITS.fileBytes) {
      throw new Error("Scenario input exceeds the byte limit.");
    }
    return JSON.parse(content.subarray(0, bytesRead).toString("utf8"));
  } finally {
    await file.close();
  }
}

/** @aiPurpose Persist only projected evidence with private permissions and no overwrite. @aiUsage Project raw telemetry before calling; existing files are never truncated or chmodded. */
export async function writeScenarioJson({ path, value }: { path: string; value: unknown }): Promise<void> {
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  if (Buffer.byteLength(serialized) > SCENARIO_LIMITS.fileBytes) {
    throw new Error("Scenario output exceeds the byte limit.");
  }
  const file = await open(path, "wx", 0o600);
  try {
    await file.writeFile(serialized);
  } catch (error) {
    await unlink(path);
    throw error;
  } finally {
    await file.close();
  }
}
