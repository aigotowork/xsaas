import { dirname, resolve } from "node:path";

const DATABASE_FACTORIES = new Set(["getDB", "getReadReplicaDB"]);
const DATABASE_MODULE = resolve("packages/saas-cloudflare/src/database");
const WRAPPERS = new Set(["AwaitExpression", "ChainExpression", "TSAsExpression", "TSTypeAssertion", "TSNonNullExpression", "TSSatisfiesExpression"]);

export const noD1TransactionsRule = {
  meta: {
    type: "problem",
    docs: { description: "Reject interactive transactions on clients traced to the project's D1 factories or drizzle-orm/d1." },
    schema: [],
    messages: {
      unsupportedTransaction: "D1 does not support Drizzle's interactive transaction SQL. Use one db.batch([...]) (or db.$client.batch([...]) for prepared statements) for atomic writes; see docs/engineering-governance/database.md.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const callee = unwrap(node.callee);
        if (callee?.type !== "MemberExpression" || propertyName(callee) !== "transaction") {
          return;
        }
        if (isDatabase({ context, expression: callee.object, seen: new Set() })) {
          context.report({ node: callee, messageId: "unsupportedTransaction" });
        }
      },
    };
  },
};

function isDatabase({ context, expression, seen }) {
  const node = unwrap(expression);
  if (node?.type === "Identifier") {
    return followsConstant({ context, node, seen, check: isDatabase });
  }
  return node?.type === "CallExpression" && isFactory({ context, expression: node.callee, seen });
}

function isFactory({ context, expression, seen }) {
  const node = unwrap(expression);
  if (node?.type === "Identifier") {
    const variable = resolveVariable({ context, identifier: node });
    const definition = variable?.defs[0];
    if (definition?.type === "ImportBinding" && definition.node.type === "ImportSpecifier" && definition.node.importKind !== "type") {
      return isFactoryImport({ context, declaration: definition.parent, name: definition.node.imported.name ?? definition.node.imported.value });
    }
    return followsConstant({ context, node, seen, check: isFactory });
  }
  if (node?.type !== "MemberExpression" || node.object.type !== "Identifier") {
    return false;
  }
  const definition = resolveVariable({ context, identifier: node.object })?.defs[0];
  return definition?.type === "ImportBinding"
    && definition.node.type === "ImportNamespaceSpecifier"
    && isFactoryImport({ context, declaration: definition.parent, name: propertyName(node) });
}

function isFactoryImport({ context, declaration, name }) {
  if (!declaration || declaration.importKind === "type") {
    return false;
  }
  const source = declaration.source.value;
  if (source === "drizzle-orm/d1") {
    return name === "drizzle";
  }
  if (!DATABASE_FACTORIES.has(name)) {
    return false;
  }
  if (source === "@xsaas/saas-cloudflare/database/index.ts") {
    return true;
  }
  if (!source.startsWith(".")) {
    return false;
  }
  const target = resolve(dirname(context.filename), source);
  return target === DATABASE_MODULE || target === `${DATABASE_MODULE}/index` || target === `${DATABASE_MODULE}/index.ts`;
}

function followsConstant({ context, node, seen, check }) {
  const variable = resolveVariable({ context, identifier: node });
  if (!variable || seen.has(variable) || variable.defs.length !== 1) {
    return false;
  }
  const definition = variable.defs[0];
  if (definition.type !== "Variable" || definition.parent?.kind !== "const"
    || definition.node.id.type !== "Identifier" || !definition.node.init
    || variable.references.some((reference) => reference.isWrite() && !reference.init)) {
    return false;
  }
  seen.add(variable);
  return check({ context, expression: definition.node.init, seen });
}

function resolveVariable({ context, identifier }) {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
    scope = scope.upper;
  }
  return null;
}

function propertyName(node) {
  return node.computed ? node.property.type === "Literal" ? node.property.value : null : node.property.name;
}

function unwrap(expression) {
  let node = expression;
  while (node && WRAPPERS.has(node.type)) {
    node = node.type === "AwaitExpression" ? node.argument : node.expression;
  }
  return node;
}
