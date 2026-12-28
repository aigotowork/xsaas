/** @aiPurpose Verify semantic vectors preserve caller contracts and use explicit theme bindings across resource families. */
import { createElement, Fragment } from "react";
import type { SVGProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { semanticVector } from "./index";
import type { AssetDefinition, VectorAssetSource } from "../contracts";
import { resolveAsset } from "../resolve";
import * as actions from "../families/icons/actions";
import * as navigation from "../families/icons/navigation";
import * as feedback from "../families/icons/feedback";
import * as subjects from "../families/icons/subjects";
import * as alignment from "../families/editor/alignment";
import * as commands from "../families/editor/commands";
import * as content from "../families/editor/content";
import * as formatting from "../families/editor/formatting";
import * as headings from "../families/editor/headings";
import * as disclosure from "../families/editor/navigation";
import * as structure from "../families/editor/structure";
import * as identities from "../families/identity/index";
import * as locales from "../families/identity/locales";
import { HeadlineAccent } from "../families/decoration";

const families = { actions, navigation, feedback, subjects, alignment, commands, content,
  formatting, headings, disclosure, structure, identities, locales, decoration: { HeadlineAccent } };

describe("semantic vector contract", () => {
  it("preserves SVG size, stroke, classes and caller accessibility without leaking theme", () => {
    const html = renderToStaticMarkup(createElement(actions.AddIcon, {
      size: 32, strokeWidth: 3, className: "caller-layout", "aria-label": "Add record", role: "img",
      theme: { style: "ocean", mode: "dark" },
    }));
    expect(html).toContain('width="32"');
    expect(html).toContain('height="32"');
    expect(html).toContain('stroke-width="3"');
    expect(html).toContain("caller-layout");
    expect(html).toContain('aria-label="Add record"');
    expect(html).toContain('role="img"');
    expect(html).not.toContain("theme=");
  });

  it("selects explicit mode and style variants independently on the same render", () => {
    const Icon = semanticVector(definition());
    const html = renderToStaticMarkup(createElement(Fragment, null,
      createElement(Icon, { theme: { style: "default", mode: "light" } }),
      createElement(Icon, { theme: { style: "default", mode: "dark" } }),
      createElement(Icon, { theme: { style: "alternate", mode: "dark" } })));
    expect(html).toContain('data-source="light"');
    expect(html).toContain('data-source="dark"');
    expect(html).toContain('data-source="alternate"');
  });

  it("does not silently substitute light artwork for a missing dark binding", () => {
    const asset = definition();
    const Icon = semanticVector({ ...asset, variants: { default: { light: asset.variants.default.light } } });
    expect(() => renderToStaticMarkup(createElement(Icon, { theme: { style: "default", mode: "dark" } })))
      .toThrow(/default\/dark/);
  });

  it.each(Object.entries(families))("keeps %s roles traceable and renderable in both modes", (_, family) => {
    for (const Icon of Object.values(family)) {
      expect(Icon.asset.name).toBeTruthy();
      expect(Icon.asset.description).toBeTruthy();
      for (const mode of ["light", "dark"] as const) {
        const resolved = resolveAsset({ asset: Icon.asset, theme: { style: "default", mode } });
        expect(resolved.source.origin).toBeTruthy();
        expect(renderToStaticMarkup(createElement(Icon, { theme: { style: "default", mode }, "aria-hidden": true })))
          .toContain("<svg");
      }
    }
  });

  it("keeps resource role names unique across the catalogue", () => {
    const names = Object.values(families).flatMap((family) => Object.values(family).map((Icon) => Icon.asset.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it.each([locales.EnglishLocaleMark, locales.ChineseLocaleMark])(
    "uses local fragment IDs when the same SVG resource appears twice", (Icon) => {
      const html = renderToStaticMarkup(createElement(Fragment, null, createElement(Icon), createElement(Icon)));
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
      expect(ids.length).toBeGreaterThan(1);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        expect(html).toContain(`#${id}`);
      }
    },
  );
});

function definition(): AssetDefinition<VectorAssetSource> {
  // Different geometry markers expose substitutions without relying on the wrapper implementation.
  const light: VectorAssetSource = { kind: "vector", id: "light", origin: "fixture", component: Light };
  const dark: VectorAssetSource = { kind: "vector", id: "dark", origin: "fixture", component: Dark };
  const alternate: VectorAssetSource = { kind: "vector", id: "alternate", origin: "fixture", component: Alternate };
  return { name: "fixture.vector", description: "Explicit theme obligations", kind: "vector",
    variants: { default: { light, dark }, alternate: { common: alternate } } };
}

function Light(props: SVGProps<SVGSVGElement>) {
  return <svg data-source="light" {...props} />;
}
function Dark(props: SVGProps<SVGSVGElement>) {
  return <svg data-source="dark" {...props} />;
}
function Alternate(props: SVGProps<SVGSVGElement>) {
  return <svg data-source="alternate" {...props} />;
}
