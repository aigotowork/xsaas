/** @aiPurpose Resolve administration deep links to their stable collection navigation entry. */

/** @aiPurpose Select the longest matching collection path. @aiUsage Pass locale-neutral pathname and the visible menu paths. */
export function selectAdminNavigation({ pathname, paths, aliases = [] }: {
  pathname: string; paths: readonly string[]; aliases?: readonly { prefix: string; path: string }[];
}): string | undefined {
  const alias = aliases.filter(({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    .sort((left, right) => right.prefix.length - left.prefix.length)[0];
  const collectionPath = alias?.path ?? pathname;
  return paths
    .filter((path) => collectionPath === path || (path !== "/admin" && collectionPath.startsWith(`${path}/`)))
    .sort((left, right) => right.length - left.length)[0];
}
