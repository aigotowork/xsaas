/** @aiPurpose Keep contextual user and cursor scope on publication history and detail links. */

/** @aiPurpose Serialize the current notification collection scope. @aiUsage Pass existing user and cursor query values; this does not filter the publication service. */
export function notificationCollectionQuery({ userId, cursor }: { userId?: string; cursor?: string }): URLSearchParams {
  return new URLSearchParams({ ...(userId ? { userId } : {}), ...(cursor ? { cursor } : {}) });
}
