# Component relocation preflight

The authorized component migration used xmv 2.0.0 preflight with an explicit 151-file mapping. No files were modified by xmv. The preflight was blocked by unsupported or incomplete project/resource analysis: literal Next.js `[locale]` paths in tsconfig files were treated as dynamic/glob paths, the missing existing next-env.d.ts was rejected, and Tailwind CSS syntax in design-system/index.css could not be parsed.

The migration therefore used the exact relocation map with source/destination checks and reference updates, followed by native type/build/browser verification. See docs/engineering-governance/component-structure.md. Support literal bracketed route segments and modern Tailwind before relying on this preflight for the same scenario.
