const COPY_ATTRIBUTES = new Set([
  "alt", "title", "placeholder", "aria-label", "aria-description", "aria-placeholder",
  "aria-roledescription", "aria-valuetext", "label", "description", "helperText",
  "emptyText", "tooltip", "errorMessage", "loadingText", "submitLabel", "cancelLabel",
  "confirmLabel", "closeLabel", "children",
]);
const MACHINE_CONTENT_ELEMENTS = new Set(["code", "pre", "kbd", "samp", "script", "style"]);
const TOAST_METHODS = new Set(["success", "error", "warning", "info", "loading", "message"]);
const PROMISE_COPY_PROPERTIES = new Set(["loading", "success", "error", "description"]);
const NON_PRODUCTION_FILE = /(?:^|\/)(?:tests|__tests__|fixtures|__fixtures__)\/|\.(?:test|spec|browser|stories|story|fixture)\.[cm]?[jt]sx?$/;
const LETTER = /\p{L}/u;
const SYMBOL_ENTITY = /&(?:#(?:(\d+)|[xX]([\dA-Fa-f]+))|(?:nbsp|amp|lt|gt|quot|apos|ensp|emsp|thinsp|hellip|middot|bull|ndash|mdash|copy|reg|trade|Tab|NewLine));/gu;

export const noHardcodedUiCopyRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Require literal copy at JSX and imported Sonner display sinks to use the locale catalogs.",
    },
    schema: [],
    messages: {
      translate: "Move hardcoded {{sink}} copy into every locale catalog and render it through @xsaas/i18n/client.ts, @xsaas/saas-vinext/i18n/server.ts, or @xsaas/i18n/translator.ts.",
    },
  },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    if (NON_PRODUCTION_FILE.test(filename)) {
      return {};
    }

    function reportCopy({ node, sink }) {
      context.report({ node, messageId: "translate", data: { sink } });
    }

    function checkExpression({ node, sink }) {
      if (!node) {
        return;
      }
      if (node.type === "Literal") {
        if (typeof node.value === "string" && hasVisibleLetters({ value: node.value, jsx: node.parent?.type === "JSXAttribute" })) {
          reportCopy({ node, sink });
        }
        return;
      }
      if (node.type === "TemplateLiteral") {
        if (node.quasis.some((part) => LETTER.test(part.value.cooked ?? part.value.raw))) {
          reportCopy({ node, sink });
        } else {
          for (const expression of node.expressions) {
            checkExpression({ node: expression, sink });
          }
        }
        return;
      }
      for (const child of copyExpressionChildren(node)) {
        checkExpression({ node: child, sink });
      }
    }

    function checkToastOptions({ node, promise = false }) {
      if (node?.type !== "ObjectExpression") {
        return;
      }
      for (const property of node.properties) {
        if (property.type !== "Property" || property.computed) {
          continue;
        }
        const name = property.key.name ?? property.key.value;
        if (name === "description" || (promise && PROMISE_COPY_PROPERTIES.has(name))) {
          const value = property.value;
          // Expression-body promise callbacks expose copy without following control flow.
          const copy = value.type === "ArrowFunctionExpression" ? value.body : value;
          checkExpression({ node: copy, sink: "toast " + name });
        } else if (name === "action" || name === "cancel") {
          checkToastAction({ node: property.value, name });
        }
      }
    }

    function checkToastAction({ node, name }) {
      if (node.type !== "ObjectExpression") {
        checkExpression({ node, sink: "toast " + name });
        return;
      }
      for (const action of node.properties) {
        if (action.type === "Property" && !action.computed && (action.key.name ?? action.key.value) === "label") {
          checkExpression({ node: action.value, sink: "toast " + name + " label" });
        }
      }
    }

    return {
      JSXText(node) {
        if (hasVisibleLetters({ value: node.value, jsx: true }) && !isMachineContent({ node, sourceCode: context.sourceCode })) {
          reportCopy({ node, sink: "JSX text" });
        }
      },
      JSXExpressionContainer(node) {
        if ((node.parent.type === "JSXElement" || node.parent.type === "JSXFragment") && !isMachineContent({ node, sourceCode: context.sourceCode })) {
          checkExpression({ node: node.expression, sink: "JSX child" });
        }
      },
      JSXAttribute(node) {
        const name = node.name.name;
        if (COPY_ATTRIBUTES.has(name) || isInputButtonValue(node)) {
          checkExpression({ node: node.value, sink: "JSX " + name });
        }
      },
      CallExpression(node) {
        const method = toastMethod({ callee: node.callee, sourceCode: context.sourceCode });
        if (method === "promise") {
          checkToastOptions({ node: node.arguments[1], promise: true });
        } else if (method !== null) {
          const message = node.arguments[0];
          checkExpression({ node: message?.type === "ArrowFunctionExpression" ? message.body : message, sink: "toast message" });
          checkToastOptions({ node: node.arguments[1] });
        }
      },
    };
  },
};

function copyExpressionChildren(node) {
  switch (node.type) {
    case "ConditionalExpression":
      return [node.consequent, node.alternate];
    case "LogicalExpression":
      // The left side of && controls rendering; || and ?? can display either side.
      return node.operator === "&&" ? [node.right] : [node.left, node.right];
    case "BinaryExpression":
      return node.operator === "+" ? [node.left, node.right] : [];
    case "ArrayExpression":
      return node.elements;
    case "SequenceExpression":
      return [node.expressions.at(-1)];
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSTypeAssertion":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
    case "ParenthesizedExpression":
    case "ChainExpression":
      return [node.expression];
    default:
      return [];
  }
}

function hasVisibleLetters({ value, jsx = false }) {
  // Oxlint preserves entities in JSX text; JS expression strings do not decode them.
  const rendered = jsx ? value.replace(SYMBOL_ENTITY, (entity, decimal, hex) => {
    if (decimal === undefined && hex === undefined) {
      return "";
    }
    const codePoint = Number.parseInt(decimal ?? hex, decimal === undefined ? 16 : 10);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  }) : value;
  return LETTER.test(rendered);
}

function isMachineContent({ node, sourceCode }) {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (ancestor.type === "JSXElement") {
      if (MACHINE_CONTENT_ELEMENTS.has(ancestor.openingElement.name.name) || isAntDesignCode({ opening: ancestor.openingElement, sourceCode })) {
        return true;
      }
    }
  }
  return false;
}

function isAntDesignCode({ opening, sourceCode }) {
  const name = opening.name;
  if (name.type !== "JSXMemberExpression" || name.property.name !== "Text" || name.object.type !== "JSXIdentifier") {
    return false;
  }
  const binding = importedBinding({ node: name.object, sourceCode, source: "antd" });
  if (binding?.type !== "ImportSpecifier" || (binding.imported.name ?? binding.imported.value) !== "Typography") {
    return false;
  }
  // Later spreads may replace code, so only trust a final, statically true prop.
  for (let index = opening.attributes.length - 1; index >= 0; index -= 1) {
    const attribute = opening.attributes[index];
    if (attribute.type === "JSXSpreadAttribute") {
      return false;
    }
    if (attribute.name.name === "code") {
      return attribute.value === null || (attribute.value.type === "JSXExpressionContainer" && attribute.value.expression.type === "Literal" && attribute.value.expression.value === true);
    }
  }
  return false;
}

function isInputButtonValue(node) {
  if (node.name.name !== "value" || node.parent.name.name !== "input") {
    return false;
  }
  const type = node.parent.attributes.find((attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "type");
  const value = type?.value?.type === "JSXExpressionContainer" ? type.value.expression : type?.value;
  return value?.type === "Literal" && ["button", "submit", "reset"].includes(value.value);
}

function toastMethod({ callee, sourceCode }) {
  if (isSonnerToast({ node: callee, sourceCode })) {
    return "message";
  }
  if (callee.type !== "MemberExpression") {
    return null;
  }
  const method = callee.computed ? callee.property.value : callee.property.name;
  if ((TOAST_METHODS.has(method) || method === "promise") && isSonnerToast({ node: callee.object, sourceCode })) {
    return method;
  }
  return null;
}

function isSonnerToast({ node, sourceCode }) {
  if (node.type === "Identifier") {
    const binding = importedBinding({ node, sourceCode, source: "sonner" });
    return binding?.type === "ImportSpecifier" && (binding.imported.name ?? binding.imported.value) === "toast";
  }
  if (node.type === "MemberExpression" && (node.computed ? node.property.value : node.property.name) === "toast" && node.object.type === "Identifier") {
    return importedBinding({ node: node.object, sourceCode, source: "sonner" })?.type === "ImportNamespaceSpecifier";
  }
  return false;
}

function importedBinding({ node, sourceCode, source }) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const variable = scope.set.get(node.name);
    if (variable) {
      const definition = variable.defs[0];
      if (definition?.type === "ImportBinding" && definition.parent?.source.value === source) {
        return definition.node;
      }
      return null;
    }
  }
  return null;
}
