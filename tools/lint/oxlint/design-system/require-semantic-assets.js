import path from "node:path";
import { fileURLToPath } from "node:url";
import { localImportPath, sourceLocation } from "../architecture/import-boundaries.js";

const projectRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const supportFile = /\.(?:fixture|preview|stories|story|test|spec|scenarios)\.[cm]?[jt]sx?$/;
const staticAsset = /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i;
const iconLibraries = new Set(["lucide-react", "react-icons", "@tabler/icons-react", "@icons-pack/react-simple-icons", "@lucide/icons"]);
const semanticAssetsModule = "@xsaas/ui/assets/index.ts";
const mediaAttributes = new Set(["src", "srcSet", "poster", "href", "xlinkHref"]);
const imageElements = new Set(["img", "Image", "source", "image", "use"]);

/** @aiPurpose Warn when UI consumers bypass semantic design-system resource bindings.
 * @aiUsage Run through the project Oxlint rule; resource owners define bindings at their source. */
export const requireSemanticAssetsRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Route themeable visual assets through semantic design-system references." },
    schema: [],
  },
  create(context) {
    const filename = toProjectPath(context.filename ?? context.getFilename());
    if (!/^(?:src\/|packages\/[^/]+\/src\/|apps\/[^/]+\/[^/]+\/src\/)/.test(filename) || isAssetOwner(filename) || supportFile.test(filename)) {
      return {};
    }

    const location = sourceLocation(context.filename ?? context.getFilename());
    return {
      ImportDeclaration: (node) => {
        const sourceKind = classifyAssetImport({ node, filename, location });
        if (sourceKind) {
          reportDirectAssetImport({ context, node, sourceKind });
        }
      },
      JSXAttribute: (node) => {
        if (isStaticAssetAttribute(node)) {
          context.report({
            node,
            message: `Static media path bypasses ${semanticAssetsModule}. Bind themeable resources by semantic name.`,
          });
        }
      },
      JSXOpeningElement: (node) => {
        if (node.name.type === "JSXIdentifier" && node.name.name === "svg") {
          context.report({
            node,
            message: `Inline SVG in a UI consumer bypasses ${semanticAssetsModule}. Keep physical vector sources in their asset family and consume a semantic reference.`,
          });
        }
      },
    };
  },
};

function classifyAssetImport({ node, filename, location }) {
  if (isErasedAssetImport(node)) {
    return null;
  }
  const moduleName = node.source.value;
  const iconImport = iconLibraries.has(moduleName) || [...iconLibraries].some((library) => moduleName.startsWith(`${library}/`));
  const localEditorIcon = isEditorIconModule({ moduleName, filename });
  const fileImport = staticAsset.test(moduleName);
  const directLogo = isDirectBrandImport({ node, moduleName, location });
  if (iconImport) {
    return "icon-library";
  }
  if (directLogo) {
    return "brand-mark";
  }
  if (localEditorIcon) {
    return "editor-icon";
  }
  return fileImport ? "asset-file" : null;
}

function isErasedAssetImport(node) {
  return node.importKind === "type" || (node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier.importKind === "type"));
}

function isDirectBrandImport({ node, moduleName, location }) {
  const target = location && localImportPath({ source: location, specifier: moduleName });
  const isLogoModule = moduleName === "@xsaas/app/host/src/app/[locale]/_components/site-navigation/logo.tsx"
    || /\/_components\/site-navigation\/logo(?:\.[jt]sx)?$/.test(target ?? "");
  return isLogoModule && node.specifiers.some(
    (specifier) => specifier.type === "ImportSpecifier" && importedName(specifier) === "Logo"
      && specifier.importKind !== "type",
  );
}

function reportDirectAssetImport({ context, node, sourceKind }) {
  context.report({
    node: node.source,
    message: `Direct ${sourceKind} reference bypasses ${semanticAssetsModule}. Consumers should select a semantic asset; resource owners bind physical sources.`,
  });
}

function isStaticAssetAttribute(node) {
  if (node.name?.type !== "JSXIdentifier" || !mediaAttributes.has(node.name.name)) {
    return false;
  }
  const value = literalMediaValue(node.value);
  if (!isStaticMedia({ value, attribute: node.name.name, element: node.parent?.name?.name })) {
    return false;
  }
  return (node.name.name !== "href" && node.name.name !== "xlinkHref") || isSpriteReference(node);
}

function isAssetOwner(filename) {
  return filename.startsWith("packages/ui/src/assets/")
    || filename.startsWith("packages/ui/src/editor/icons/")
    || filename.startsWith("src/design-system/assets/")
    || filename.startsWith("src/design-system/editor/icons/");
}

function literalMediaValue(node) {
  const literal = node?.type === "JSXExpressionContainer" ? node.expression : node;
  return literal?.type === "Literal" && typeof literal.value === "string" ? literal.value : undefined;
}

function isStaticMedia({ value, attribute, element }) {
  if (typeof value !== "string" || !value || value.startsWith("#")) {
    return false;
  }
  return imageElements.has(element) || (element === "video" && attribute === "poster")
    || /^data:image\//i.test(value) || staticAsset.test(value)
    || (attribute === "srcSet" && /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#][^\s,]*)?(?=[\s,]|$)/i.test(value));
}

function isEditorIconModule({ moduleName, filename }) {
  if (moduleName.startsWith("@xsaas/ui/editor/icons/")) {
    return true;
  }
  const source = sourceLocation(path.resolve(projectRoot, filename));
  const workspaceTarget = source && localImportPath({ source, specifier: moduleName });
  const resolved = workspaceTarget ?? (moduleName.startsWith("@/")
    ? path.resolve(projectRoot, "src", moduleName.slice(2))
    : moduleName.startsWith(".") ? path.resolve(projectRoot, path.dirname(filename), moduleName) : "");
  return /\/(?:src\/design-system|packages\/ui\/src)\/editor\/icons\//.test(resolved.replaceAll("\\", "/"));
}

function isSpriteReference(node) {
  const name = node.parent?.name?.name;
  return name === "image" || name === "use";
}

function importedName(specifier) {
  return specifier.imported?.name ?? specifier.imported?.value;
}

function toProjectPath(filename) {
  return path.relative(projectRoot, filename).replaceAll("\\", "/");
}
