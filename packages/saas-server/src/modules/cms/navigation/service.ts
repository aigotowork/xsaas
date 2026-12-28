import "server-only";
import type { CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { CMS_NAVIGATION_NODE_TYPES, type CmsIconBody, CMS_STATUS_FILTER_ALL } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { buildCmsResolvedPath, normalizeSlugSegment } from "./cms-paths";
import { parseUploadedSvgIcon, resolveNavigationIconBodies } from "../icons/cms-icon-rules";
import { getCmsNavigationConfig } from "./cms-navigation-config";
import { selectNavigationPageChange } from "../cache/cms-invalidation-scopes";
import { getNavigationCollectionSlug, type CmsNavigationTreeResult } from "./cms-navigation-tree-query";
import type { CmsNavigationFlatNode, CmsNavigationSaveNode, SaveCmsNavigationTreeParams, CmsNavigationWriter, CmsNavigationReader } from "./contracts";
import type { CmsNavigationRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsCacheService } from "../contracts";
import type { CmsIconService } from "../icons/contracts";
interface PathComputationResult { resolvedPath: string | null; normalizedSlugSegment: string | null; }
export function createCmsNavigationWriter({ store, assertCmsEnabled, icons: { requireIconBodies }, cache: { invalidateCmsNavigationCaches }, reads: { getFreshCmsNavigationTree }, randomId, now, revalidatePath }: {
    store: CmsNavigationRepo; assertCmsEnabled(): void; icons: Pick<CmsIconService, "requireIconBodies">; cache: Pick<CmsCacheService, "invalidateCmsNavigationCaches">;
    reads: Pick<CmsNavigationReader, "getFreshCmsNavigationTree">; randomId(): string; now(): Date; revalidatePath(path: string): void;
  }): CmsNavigationWriter {
  function revalidateCmsNavigationPaths(paths: Iterable<string | null | undefined>): void {
    for (const path of new Set(Array.from(paths).filter((value): value is string => Boolean(value)))) {
      for (const locale of ENABLED_LOCALES) {
        revalidatePath(locale === DEFAULT_LOCALE ? path : `/${locale}${path}`);
      }
    }
  }

  // Keeps only non-empty, trimmed overrides for served non-default locales (the default locale always uses
  // `title`), collapsing an empty map to null. Iterating ENABLED_LOCALES drops overrides for locales that
  // aren't served (e.g. every non-default locale once i18n is disabled).
  function sanitizeTitleTranslations(
    raw: Partial<Record<Locale, string>> | null | undefined,
  ): Partial<Record<Locale, string>> | null {
    if (!raw) {
      return null;
    }

    const cleaned: Partial<Record<Locale, string>> = {};
    for (const locale of ENABLED_LOCALES) {
      if (locale === DEFAULT_LOCALE) {
        continue;
      }
      const value = raw[locale]?.trim();
      if (value) {
        cleaned[locale] = value;
      }
    }

    return Object.keys(cleaned).length > 0 ? cleaned : null;
  }

  function computeNodePath({
    node,
    ancestorSegments,
    navigationKey,
  }: {
    node: CmsNavigationFlatNode;
    ancestorSegments: string[];
    navigationKey: CmsNavigationKey;
  }): PathComputationResult {
    const navigationConfig = getCmsNavigationConfig(navigationKey);
    const normalizedSlugSegment = normalizeSlugSegment(node.slugSegment);

    if (node.nodeType === CMS_NAVIGATION_NODE_TYPES.GROUP) {
      const resolvedPath = normalizedSlugSegment
        ? buildCmsResolvedPath({
            basePath: navigationConfig.basePath,
            segments: [...ancestorSegments, normalizedSlugSegment],
          })
        : null;

      return {
        normalizedSlugSegment,
        resolvedPath,
      };
    }

    if (!normalizedSlugSegment) {
      throw new Error(`Page node "${node.title}" must have a slug segment`);
    }

    const fullSegments = [...ancestorSegments, normalizedSlugSegment];

    return {
        normalizedSlugSegment,
        resolvedPath: buildCmsResolvedPath({
        basePath: navigationConfig.basePath,
        segments: fullSegments,
      }),
    };
  }

  function remapTemporaryIds(items: CmsNavigationSaveNode[]): CmsNavigationSaveNode[] {
    const idMap = new Map<string, string>();

    items.forEach((item) => {
      if (item.id.startsWith("temp_")) {
        idMap.set(item.id, `cms_nav_${randomId()}`);
      }
    });

    return items.map((item) => ({
      ...item,
      id: idMap.get(item.id) ?? item.id,
      parentId: item.parentId ? idMap.get(item.parentId) ?? item.parentId : null,
    }));
  }

  function assertValidNavigationTree(items: CmsNavigationFlatNode[]) {
    const nodeIds = new Set(items.map((item) => item.id));
    const seenEntryIds = new Set<string>();

    items.forEach((item) => {
      if (item.parentId && !nodeIds.has(item.parentId)) {
        throw new Error(`Navigation item "${item.title}" references a missing parent`);
      }

      if (item.parentId === item.id) {
        throw new Error(`Navigation item "${item.title}" cannot be its own parent`);
      }

      if (item.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE && !item.entryId) {
        throw new Error(`Page node "${item.title}" must be attached to a docs entry`);
      }

      if (item.entryId) {
        if (seenEntryIds.has(item.entryId)) {
          throw new Error("Each docs entry can only be attached to the navigation once");
        }

        seenEntryIds.add(item.entryId);
      }
    });

    items.forEach((item) => {
      const visited = new Set<string>([item.id]);
      let currentParentId = item.parentId;

      while (currentParentId) {
        if (visited.has(currentParentId)) {
          throw new Error(`Navigation item "${item.title}" would create a cycle`);
        }

        visited.add(currentParentId);
        currentParentId = items.find((candidate) => candidate.id === currentParentId)?.parentId ?? null;
      }
    });
  }

  function computeNavigationPaths({
    items,
    navigationKey,
  }: {
    items: CmsNavigationFlatNode[];
    navigationKey: CmsNavigationKey;
  }) {
    const childrenByParent = new Map<string | null, CmsNavigationFlatNode[]>();

    items.forEach((item) => {
      const siblings = childrenByParent.get(item.parentId) ?? [];
      siblings.push(item);
      childrenByParent.set(item.parentId, siblings);
    });

    childrenByParent.forEach((siblings) => {
      siblings.sort((left, right) => left.sortOrder - right.sortOrder);
    });

    const pathById = new Map<string, string | null>();
    const normalizedSlugById = new Map<string, string | null>();
    const usedPaths = new Map<string, string>();

    const visit = (parentId: string | null, ancestorSegments: string[]) => {
      const siblings = childrenByParent.get(parentId) ?? [];

      siblings.forEach((item, index) => {
        item.sortOrder = index;

        const { normalizedSlugSegment, resolvedPath } = computeNodePath({
          node: item,
          ancestorSegments,
          navigationKey,
        });
        normalizedSlugById.set(item.id, normalizedSlugSegment);
        pathById.set(item.id, resolvedPath);

        if (resolvedPath) {
          const collisionKey = resolvedPath.toLowerCase();
          const conflictingTitle = usedPaths.get(collisionKey);

          if (conflictingTitle) {
            throw new Error(`Navigation path collision detected between "${conflictingTitle}" and "${item.title}" at "${resolvedPath}"`);
          }

          usedPaths.set(collisionKey, item.title);
        }

        const nextSegments =
          normalizedSlugSegment && item.nodeType === CMS_NAVIGATION_NODE_TYPES.GROUP
            ? [...ancestorSegments, normalizedSlugSegment]
            : item.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE && normalizedSlugSegment
              ? [...ancestorSegments, normalizedSlugSegment]
              : ancestorSegments;

        visit(item.id, nextSegments);
      });
    };

    visit(null, []);

    return {
      normalizedSlugById,
      pathById,
    };
  }

  async function saveCmsNavigationTree({
    navigationKey,
    items,
  }: SaveCmsNavigationTreeParams): Promise<CmsNavigationTreeResult> {
    assertCmsEnabled();
    const remappedItems = remapTemporaryIds(items).map((item) => ({
      ...item,
      title: item.title.trim(),
      titleTranslations: sanitizeTitleTranslations(item.titleTranslations),
      icon: item.icon ?? null,
      iconColor: item.iconColor?.trim() || null,
      entryId: item.entryId ?? null,
      slugSegment: item.slugSegment?.trim() ? item.slugSegment.trim() : null,
    }));

    assertValidNavigationTree(remappedItems);

    const entryIds = remappedItems
      .map((item) => item.entryId)
      .filter((entryId): entryId is string => Boolean(entryId));

    const linkedEntries = entryIds.length > 0
      ? await store.readLinkedEntries({ ids: entryIds, collection: getNavigationCollectionSlug(navigationKey) })
      : [];

    const linkedEntryIds = new Set(linkedEntries.map((entry) => entry.id));
    remappedItems.forEach((item) => {
      if (item.entryId && !linkedEntryIds.has(item.entryId)) {
        throw new Error(`Navigation item "${item.title}" references a missing CMS entry`);
      }
    });

    const { normalizedSlugById, pathById } = computeNavigationPaths({
      items: remappedItems,
      navigationKey,
    });
    const existingItems = await store.readItems({ navigationKey });
    const existingPaths = new Map(existingItems.map((item) => [item.id, item.resolvedPath]));
    const submittedIds = new Set(remappedItems.map((item) => item.id));

    // Before the D1 loop on purpose: a failed icon fetch or a refused upload must leave the stored
    // tree untouched.
    const { fetchKeys, uploadedSvgByKey, existingBodyByKey } = resolveNavigationIconBodies({
      items: remappedItems,
      existingItems,
    });
    const uploadedIconBodies = new Map(
      Array.from(uploadedSvgByKey, ([key, svg]) => [key, parseUploadedSvgIcon(svg)]),
    );
    const fetchedIconBodies = fetchKeys.length > 0
      ? await requireIconBodies({ keys: fetchKeys })
      : new Map<string, CmsIconBody>();

    // Between them the three maps cover every key: `resolveNavigationIconBodies` routes each one to
    // the stored tree, to `requireIconBodies`, or to the parser, and the last two refuse a key they
    // cannot answer for. A gap here is a broken invariant, not a row to write with a key and no
    // markup.
    const resolveSavedIconBody = (key: string): CmsIconBody => {
      const body = fetchedIconBodies.get(key)
        ?? uploadedIconBodies.get(key)
        ?? existingBodyByKey.get(key);

      if (!body) {
        throw new Error(`Navigation icon "${key}" was resolved to no markup`);
      }

      return body;
    };

    const itemsById = new Map(remappedItems.map((item) => [item.id, item]));
    const orderedItems = [...remappedItems].sort((left, right) => {
      const leftDepth = getNodeDepth({ nodeId: left.id, itemsById });
      const rightDepth = getNodeDepth({ nodeId: right.id, itemsById });

      if (leftDepth !== rightDepth) {
        return leftDepth - rightDepth;
      }

      return left.sortOrder - right.sortOrder;
    });

    for (const item of orderedItems) {
      const values = {
        navigationKey,
        parentId: item.parentId,
        nodeType: item.nodeType,
        title: item.title,
        titleTranslations: item.titleTranslations,
        icon: item.icon,
        iconBody: item.icon ? resolveSavedIconBody(item.icon) : null,
        iconColor: item.iconColor,
        entryId: item.entryId,
        slugSegment: normalizedSlugById.get(item.id) ?? null,
        resolvedPath: pathById.get(item.id) ?? null,
        sortOrder: item.sortOrder,
      };

      await store.saveItem({ id: item.id, exists: existingPaths.has(item.id), values });
    }

    const removedIds = existingItems
      .map((item) => item.id)
      .filter((id) => !submittedIds.has(id));

    if (removedIds.length > 0) {
      await store.removeItems({ ids: removedIds });
    }

    for (const item of remappedItems) {
      const oldPath = existingPaths.get(item.id);
      const newPath = pathById.get(item.id);

      if (oldPath && newPath && oldPath !== newPath) {
        await store.saveRedirect({ navigationKey, fromPath: oldPath, toPath: newPath, now: now() });
      }
    }

    await invalidateCmsNavigationCaches({
      navigationKey,
      knownPagePathnames: Array.from(existingPaths.values()).filter((path) => path !== null),
      pageChange: selectNavigationPageChange({ itemsBefore: existingItems, itemsAfter: remappedItems }),
    });
    revalidateCmsNavigationPaths([
      ...existingPaths.values(),
      ...pathById.values(),
    ]);

    // Not the cached tree: its collection read can miss an entry created in the last 2 minutes, so it
    // prunes that entry's node, and the editor's next save would delete it.
    return getFreshCmsNavigationTree({ navigationKey, status: CMS_STATUS_FILTER_ALL });
  }

  function getNodeDepth({
    nodeId,
    itemsById,
  }: {
    nodeId: string;
    itemsById: Map<string, CmsNavigationFlatNode>;
  }): number {
    let depth = 0;
    let current = itemsById.get(nodeId) ?? null;

    while (current?.parentId) {
      depth += 1;
      current = itemsById.get(current.parentId) ?? null;
    }

    return depth;
  }

  return { saveCmsNavigationTree };
}
