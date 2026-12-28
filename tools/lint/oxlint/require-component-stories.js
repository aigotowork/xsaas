import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { localImportPath, sourceLocation } from "./architecture/import-boundaries.js";

const SUPPORT_FILE = /\.(?:stories|story|preview|fixture|test|spec|scenarios)\.[cm]?[jt]sx?$/;
const SOURCE_EXTENSION = /\.[cm]?[jt]sx?$/;
const storySubjectsByRoot = new Map();

// Compositions can exercise sibling primitives without one story per source file.
function hasStory(filename) {
  const directory = path.dirname(filename);
  const root = directory.replaceAll(path.sep, "/").match(/^(.*\/src\/(?:components|design-system|features|editor|app\/.*\/_components))(?:\/|$)/)?.[1] ?? directory;
  let subjects = storySubjectsByRoot.get(root);
  if (!subjects) {
    const sourceRoot = filename.replaceAll(path.sep, "/").match(/^(.*\/src)\//)?.[1] ?? path.resolve("src");
    subjects = new Set(globSync("**/*.stories.{ts,tsx}", { cwd: root }).flatMap((story) => storyImports({ story: path.join(root, story), sourceRoot })));
    // The native lint process owns this index; sibling components share discovery and file reads.
    storySubjectsByRoot.set(root, subjects);
  }
  return subjects.has(filename.replace(SOURCE_EXTENSION, ""));
}

function storyImports({ story, sourceRoot }) {
  const source = readFileSync(story, "utf8");
  const subjects = [];
  // Ignore comments and top-level type imports; a documented association is not execution proof.
  const imports = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").matchAll(
    /(?:^|\n)\s*import[ \t]+(?!type[ \t])([^;]*?)\bfrom\s*["']([^"']+)["']/g,
  );
  for (const match of imports) {
    const bindings = match[1].trim();
    if (bindings.startsWith("{") && bindings.slice(1, -1).split(",").filter((binding) => binding.trim()).every((binding) => /^type\s/.test(binding.trim()))) {
      continue;
    }
    const specifier = match[2];
    const location = sourceLocation(story);
    const workspaceTarget = location && localImportPath({ source: location, specifier });
    const target = workspaceTarget ?? (specifier.startsWith("@/")
      ? path.resolve(sourceRoot, specifier.slice(2))
      : specifier.startsWith(".") ? path.resolve(path.dirname(story), specifier) : null);
    if (target) {
      subjects.push(target.replace(SOURCE_EXTENSION, ""));
    }
  }
  return subjects;
}

function containsJsx(node) {
  if (!node || typeof node !== "object") {
    return false;
  }
  if (node.type === "JSXFragment") {
    return true;
  }
  if (node.type === "JSXText") {
    return node.value.trim().length > 0;
  }
  if (node.type === "JSXExpressionContainer") {
    return node.expression.type !== "JSXEmptyExpression" && !(node.expression.type === "Identifier" && node.expression.name === "children");
  }
  if (node.type === "JSXElement") {
    const name = node.openingElement.name;
    if (name.type === "JSXIdentifier" && (name.name === "html" || name.name === "body")) {
      return false;
    }
    const provider = name.type === "JSXIdentifier" ? /Provider$/.test(name.name) : name.property?.name === "Provider";
    return provider ? node.children.some(containsJsx) : true;
  }
  return Object.entries(node).some(([key, value]) => {
    if (key === "parent") {
      return false;
    }
    return Array.isArray(value) ? value.some(containsJsx) : containsJsx(value);
  });
}

function isComponent({ name, declaration }) {
  return /^[A-Z]/.test(name) && containsJsx(declaration);
}

function delegatedViewCount({ node, imports }) {
  if (node?.type === "JSXFragment") {
    const children = node.children.filter((child) => child.type !== "JSXText" || child.value.trim());
    const counts = children.map((child) => delegatedViewCount({ node: child, imports }));
    return counts.length > 0 && counts.every((count) => count === 1) ? 1 + counts.length : 0;
  }
  const element = node?.type === "JSXElement" ? node.openingElement : undefined;
  return element?.selfClosing && element.name.type === "JSXIdentifier" && /^[A-Z]/.test(element.name.name)
    && imports.has(element.name.name)
    && !element.attributes.some((attribute) => attribute.type === "JSXAttribute" && /^on[A-Z]/.test(attribute.name.name)) ? 1 : 0;
}

function isServerDelegation({ declaration, imports }) {
  if (!declaration?.async || declaration.body?.type !== "BlockStatement") {
    return false;
  }
  const returns = [];
  let views = 0;
  let awaits = false;
  let nestedFunction = false;
  let loop = false;
  function visit(node) {
    if (!node || typeof node !== "object") {
      return;
    }
    if (["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)) {
      nestedFunction = true;
      return;
    }
    if (["ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement"].includes(node.type)) {
      loop = true;
    }
    if (node.type === "ReturnStatement") {
      returns.push(node.argument);
    }
    if (node.type === "AwaitExpression") {
      awaits = true;
    }
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      views += 1;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "parent") {
        if (Array.isArray(value)) {
          value.forEach(visit);
        } else {
          visit(value);
        }
      }
    }
  }
  visit(declaration.body);
  const delegatedViews = returns.map((node) => delegatedViewCount({ node, imports }));
  return awaits && !nestedFunction && !loop && delegatedViews.length > 0 && delegatedViews.every((count) => count > 0)
    && views === delegatedViews.reduce((total, count) => total + count, 0);
}

function isStaticSuspenseBoundary({ declaration, imports, suspenseBindings }) {
  if (declaration?.async || declaration?.params?.length !== 0 || declaration.body?.type !== "BlockStatement" || declaration.body.body.length !== 1) {
    return false;
  }
  const statement = declaration.body.body[0];
  const boundary = statement.type === "ReturnStatement" ? statement.argument : undefined;
  if (boundary?.type !== "JSXElement" || boundary.openingElement.name.type !== "JSXIdentifier" || !suspenseBindings.has(boundary.openingElement.name.name)) {
    return false;
  }
  if (!isNullSuspenseFallback(boundary.openingElement.attributes)) {
    return false;
  }
  const children = boundary.children.filter((child) => child.type !== "JSXText" || child.value.trim());
  if (children.length !== 1 || delegatedViewCount({ node: children[0], imports }) !== 1) {
    return false;
  }
  return children[0].openingElement.attributes.every((attribute) => attribute.type === "JSXAttribute"
    && (attribute.value === null || attribute.value.type === "Literal"));
}

function isNullSuspenseFallback(attributes) {
  const fallback = attributes[0];
  return attributes.length === 1 && fallback.type === "JSXAttribute" && fallback.name.name === "fallback"
    && fallback.value?.type === "JSXExpressionContainer" && fallback.value.expression.type === "Literal" && fallback.value.expression.value === null;
}

function getBindings(declaration) {
  if (declaration.type === "VariableDeclaration") {
    return declaration.declarations
      .filter((item) => item.id.type === "Identifier")
      .map((item) => ({ name: item.id.name, value: item.init }));
  }
  return declaration.id ? [{ name: declaration.id.name, value: declaration }] : [];
}

function collectDeclarations(program) {
  const declarations = new Map();
  for (const statement of program.body) {
    const declaration = statement.declaration ?? statement;
    for (const binding of getBindings(declaration)) {
      declarations.set(binding.name, binding.value);
    }
    if (statement.type === "ExportDefaultDeclaration" && declaration.type !== "Identifier") {
      declarations.set(declaration.id?.name ?? "DefaultComponent", declaration);
    }
  }
  return declarations;
}

function getExportNames(statement) {
  if (statement.type === "ExportDefaultDeclaration") {
    const declaration = statement.declaration;
    return [declaration.id?.name ?? declaration.name ?? "DefaultComponent"];
  }
  if (statement.type !== "ExportNamedDeclaration" || statement.source || statement.exportKind === "type") {
    return [];
  }
  return [
    ...getBindings(statement.declaration ?? {}).map((binding) => binding.name),
    ...statement.specifiers.filter((specifier) => specifier.exportKind !== "type").map((specifier) => specifier.local.name),
  ];
}

function findComponents(program) {
  const declarations = collectDeclarations(program);
  const imports = new Set(program.body
    .filter((node) => node.type === "ImportDeclaration" && node.importKind !== "type")
    .flatMap((node) => node.specifiers.filter((specifier) => specifier.importKind !== "type").map((specifier) => specifier.local.name)));
  const suspenseBindings = new Set(program.body
    .filter((node) => node.type === "ImportDeclaration" && node.source.value === "react" && node.importKind !== "type")
    .flatMap((node) => node.specifiers
      .filter((specifier) => specifier.type === "ImportSpecifier" && specifier.imported.name === "Suspense" && specifier.importKind !== "type")
      .map((specifier) => specifier.local.name)));
  const serverOnly = program.body.some((node) => node.type === "ImportDeclaration" && node.source.value === "server-only")
    && !program.body.some((node) => node.type === "ExpressionStatement" && node.expression.value === "use client");
  return program.body.flatMap((node) =>
    getExportNames(node)
      .filter((name) => isComponent({ name, declaration: declarations.get(name) }))
      .filter((name) => !serverOnly || !(isServerDelegation({ declaration: declarations.get(name), imports })
        || isStaticSuspenseBoundary({ declaration: declarations.get(name), imports, suspenseBindings })))
      .map((name) => ({ name, node })),
  );
}

export const requireComponentStoriesRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Warn when an exported UI component has no Storybook association within its owning component area." },
    schema: [],
  },
  create(context) {
    const filename = path.resolve(context.filename);
    if (!/\.[jt]sx$/.test(filename) || SUPPORT_FILE.test(filename)) {
      return {};
    }
    return {
      "Program:exit"(program) {
        const components = findComponents(program);
        if (components.length === 0 || hasStory(filename)) {
          return;
        }
        context.report({
          node: components[0].node,
          message: `Add a Storybook story for ${components.map(({ name }) => name).join(", ")}: document intended use and meaningful states; add fixture data and play interactions where applicable. Reuse a composition story within the owning component area that imports this component. A preview alone does not register a story.`,
        });
      },
    };
  },
};
