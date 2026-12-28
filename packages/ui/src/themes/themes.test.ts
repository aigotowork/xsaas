import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import scss from "postcss-scss";

const directory = new URL("./", import.meta.url);
const aliases = scss.parse(readFileSync(new URL("../adapters/tailwind/theme.css", import.meta.url), "utf8"));
const publicRoles = new Set<string>();
aliases.walkDecls(/^--color-/, (declaration) => {
  for (const match of declaration.value.matchAll(/var\((--[\w-]+)\)/g)) {
    publicRoles.add(match[1]);
  }
});

describe("CSS theme contract", () => {
  it.each(readdirSync(directory).filter((name) => name.endsWith(".theme.css")))("%s supplies every public semantic color in both modes", (name) => {
    const root = scss.parse(readFileSync(new URL(name, directory), "utf8"));
    const light = new Map<string, string>();
    const dark = new Map<string, string>();
    root.walkRules((rule) => {
      const target = rule.selector.includes(".dark") ? dark : light;
      rule.walkDecls(/^--/, (declaration) => {
        target.set(declaration.prop, declaration.value);
      });
    });
    expect([...publicRoles].filter((role) => !light.has(role))).toEqual([]);
    expect([...publicRoles].filter((role) => !dark.has(role))).toEqual([]);
    expect([...dark.keys()].filter((role) => !light.has(role))).toEqual([]);
    // Radius aliases subtract a quarter-rem: a smaller theme radius would be invalid.
    expect(light.get("--radius")).toMatch(/^[\d.]+rem$/);
    expect(Number.parseFloat(light.get("--radius") ?? "0")).toBeGreaterThanOrEqual(0.25);
  });
});
