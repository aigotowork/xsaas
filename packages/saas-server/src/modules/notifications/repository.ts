/** @aiPurpose Translate infrastructure failures at the notification service boundary. */
import "server-only";
import { notificationError } from "./rules";

/** @aiPurpose Preserve missing results while hiding storage exceptions. @aiUsage Atomic publication resolves uncertain commits by key before using this failure policy. */
export async function notificationRepoCall<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw notificationError("notification_temporarily_unavailable");
  }
}
