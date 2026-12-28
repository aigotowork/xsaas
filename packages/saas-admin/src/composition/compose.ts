import type { RouteObject } from "react-router";
import type { AdminFeatureContribution, AdminRouteContext, AdminScreenContribution } from "./contracts";

/** @aiPurpose Select installed screens once for routes and navigation and reject ambiguous ownership. @aiUsage Compose at the application boundary; duplicate feature keys, equivalent route patterns and nested route collisions are errors. */
export function composeAdminFeatures({ features, context }: {
  features: readonly AdminFeatureContribution[];
  context: AdminRouteContext;
}): readonly AdminScreenContribution[] {
  const featureKeys = new Set<string>();
  const paths = new Set<string>();
  const screens: AdminScreenContribution[] = [];
  for (const feature of features) {
    if (featureKeys.has(feature.key)) {
      throw new Error(`Duplicate Admin feature: ${feature.key}`);
    }
    featureKeys.add(feature.key);
    for (const screen of feature.screens) {
      const selected = selectValidatedAdminScreen({ screen, context, owned: paths });
      if (selected) {
        screens.push(selected);
      }
    }
  }
  return screens;
}

function selectValidatedAdminScreen({ screen, context, owned }: {
  screen: AdminScreenContribution;
  context: AdminRouteContext;
  owned: Set<string>;
}): AdminScreenContribution | undefined {
  const route = materializeAdminRoute({ screen, context });
  const paths = route ? nestedPaths({ route, parent: "" }) : [screen.path];
  claimAdminRoutePaths({ paths, owned });
  if (screen.capability && !context.capabilities[screen.capability]) {
    return undefined;
  }
  return route ? { ...screen, createRoute: () => route } : screen;
}

function materializeAdminRoute({ screen, context }: { screen: AdminScreenContribution; context: AdminRouteContext }): RouteObject | undefined {
  if (screen.path !== "/admin" && !screen.path.startsWith("/admin/")) {
    throw new Error(`Admin screen is outside its mount: ${screen.path}`);
  }
  if (Boolean(screen.load) === Boolean(screen.createRoute)) {
    throw new Error(`Admin screen requires exactly one route implementation: ${screen.path}`);
  }
  const route = screen.createRoute?.(context);
  if (route && route.path !== screen.path) {
    throw new Error(`Admin route implementation changed its declared path: ${screen.path}`);
  }
  return route;
}

function claimAdminRoutePaths({ paths, owned }: { paths: readonly string[]; owned: Set<string> }): void {
  for (const path of paths) {
    const pattern = path.toLowerCase().replace(/:[^/]+/g, ":parameter").replace(/\/$/, "");
    if (owned.has(pattern)) {
      throw new Error(`Duplicate Admin route: ${path}`);
    }
    owned.add(pattern);
  }
}

function nestedPaths({ route, parent }: { route: RouteObject; parent: string }): string[] {
  const path = route.path?.startsWith("/") ? route.path : `${parent}/${route.path ?? ""}`.replace(/\/$/, "");
  if (parent && route.path?.startsWith("/") && path !== parent && !path.startsWith(`${parent}/`)) {
    throw new Error(`Nested Admin route is outside its parent: ${path}`);
  }
  const children = route.children?.filter((child) => !child.index) ?? [];
  const ownPaths = route.path ? [path] : [];
  return [...ownPaths, ...children.flatMap((child) => nestedPaths({ route: child, parent: path }))];
}
