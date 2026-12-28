import "server-only";
import type { CmsDependencies, CmsService } from "./contracts";
import { createCmsEntryWriter } from "./entry/mutations";
import { createCmsVersionService } from "./entry/versions";
import { createCmsVersionHistory } from "./entry/version-history";
import { createCmsGroupService } from "./entry/slug-group";
import { createCmsPublishingService } from "./entry/publishing";
import { createCmsScheduledPublisher } from "./publishing/cms-scheduled-publishing";
import { createCmsTagWriter } from "./tags/mutations";
import { createCmsNavigationWriter } from "./navigation/service";
export function createCmsService(dependencies: CmsDependencies): CmsService {
  const { enabled, now, assertCmsEnabled, entryStore, versionStore, tagStore, navigationStore, entryReads, tagReads, navigationReads, cache, paths, search, translation, icons, schedule, media, authors, revalidatePath, randomId } = dependencies;
  const history = createCmsVersionHistory({ store: versionStore });
  const groups = createCmsGroupService({ store: entryStore, search });
  const publishing = createCmsPublishingService({ store: entryStore, assertCmsEnabled, schedule, cache, search, history, now });
  return {
    entries: { ...entryReads, ...createCmsEntryWriter({ store: entryStore, now, assertCmsEnabled, cache, paths, search, publishing, groups, history, media, translation }), ...createCmsVersionService({ store: versionStore, entries: entryStore, assertCmsEnabled, cache, search, publishing, groups, history, media, now }) },
    tags: { ...tagReads, ...createCmsTagWriter({ store: tagStore, assertCmsEnabled, cache, translation }) },
    navigation: { ...navigationReads, ...createCmsNavigationWriter({ store: navigationStore, assertCmsEnabled, icons, cache, reads: navigationReads, randomId, now, revalidatePath }) },
    publishing: { ...publishing, ...createCmsScheduledPublisher({ enabled, store: entryStore, publishing, now }) },
    cache, search, translation, icons, media, authors,
  };
}
