import stylelint from "stylelint";
import valueParser from "postcss-value-parser";

const ruleName = "design-system/no-magic-values";
const assetRuleName = "design-system/require-semantic-assets";
const colorFunctions = new Set(["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color"]);
const opaqueFunctions = new Set(["url", "attr", "format", "local"]);
const unitlessIdentityProperties = new Set(["opacity", "fill-opacity", "stroke-opacity", "flex", "flex-grow", "flex-shrink", "scale", "animation-iteration-count"]);
const gridIndexProperties = new Set(["grid-column", "grid-row", "grid-column-start", "grid-column-end", "grid-row-start", "grid-row-end"]);
const fullSizeUnits = new Set(["%", "vw", "vh", "dvw", "dvh", "svw", "svh", "lvw", "lvh"]);
const centeringProperties = new Set(["left", "top", "transform"]);

const rule = (enabled) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: enabled, possible: [true] })) {
    return;
  }
  const filename = root.source?.input.file ?? "";
  const tokenFile = /\.tokens\.(?:css|scss)$|\.theme\.css$/.test(filename);

  root.walkDecls((declaration) => {
    if (tokenFile && /^(?:--|\$)/.test(declaration.prop)) {
      return;
    }
    if (isPairedCentering(declaration)) {
      return;
    }
    reportValues({ node: declaration, value: declaration.value, property: declaration.prop, result });
  });
  root.walkAtRules(/^(?:media|container)$/, (atRule) => {
    reportValues({ node: atRule, value: atRule.params, property: "condition", result });
  });
};

const assetRule = (enabled) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, assetRuleName, { actual: enabled, possible: [true] })) {
    return;
  }
  const filename = (root.source?.input.file ?? "").replaceAll("\\", "/");
  const isThemeBinding = /\/(?:src\/design-system|packages\/ui\/src)\/themes\/.*\.theme\.css$/.test(filename);
  const isAssetSource = /\/(?:src\/design-system|packages\/ui\/src)\/assets\/.*\.s?css$/.test(filename);

  root.walkDecls((declaration) => {
    const urls = getExternalAssetUrls(declaration.value);
    if (urls.length === 0 || isFontFaceSource(declaration) || isSemanticAssetBinding({ declaration, isThemeBinding, isAssetSource })) {
      return;
    }
    stylelint.utils.report({
      ruleName: assetRuleName,
      result,
      node: declaration,
      message: "Bind this media URL to a semantic --asset-* variable in a theme/source owner; consume var(--asset-*) here.",
    });
  });
};

function getExternalAssetUrls(value) {
  const urls = [];
  valueParser(value).walk((part) => {
    if (part.type === "function" && /^(?:-webkit-)?image-set$/i.test(part.value)) {
      for (const child of part.nodes) {
        if (child.type === "string" && child.value && !child.value.startsWith("#")) {
          urls.push(child.value);
        }
      }
    }
    if (part.type !== "function" || part.value.toLowerCase() !== "url") {
      return;
    }
    const target = valueParser.stringify(part.nodes).trim().replace(/^(?:["'])(.*)(?:["'])$/s, "$1");
    if (target && !target.startsWith("#")) {
      urls.push(target);
    }
    return false;
  });
  return urls;
}

function isFontFaceSource(declaration) {
  return declaration.parent?.name?.toLowerCase() === "font-face";
}

function isSemanticAssetBinding({ declaration, isThemeBinding, isAssetSource }) {
  return (isThemeBinding || isAssetSource) && /^--asset-[a-z\d-]+$/i.test(declaration.prop);
}

function isPairedCentering(declaration) {
  if (!centeringProperties.has(declaration.prop) || declaration.parent?.type !== "rule") {
    return false;
  }
  const values = new Map();
  for (const node of declaration.parent.nodes) {
    if (node.type === "decl") {
      values.set(node.prop, values.has(node.prop) ? undefined : node.value.trim());
    }
  }
  if (values.get("position") !== "absolute") {
    return false;
  }
  const transform = values.get("transform") ?? "";
  const horizontal = values.get("left") === "50%";
  const vertical = values.get("top") === "50%";
  if (horizontal && /^translateX\(\s*-50%\s*\)$/i.test(transform)) {
    return declaration.prop !== "top";
  }
  if (vertical && /^translateY\(\s*-50%\s*\)$/i.test(transform)) {
    return declaration.prop !== "left";
  }
  return horizontal && vertical && /^translate\(\s*-50%\s*,\s*-50%\s*\)$/i.test(transform);
}

function reportValues({ node, value, property, result }) {
  const literals = new Set();
  valueParser(value).walk((part) => {
    if (part.type === "function") {
      const name = part.value.toLowerCase();
      if (colorFunctions.has(name)) {
        literals.add(valueParser.stringify(part));
        return false;
      }
      if (opaqueFunctions.has(name)) {
        return false;
      }
    }
    if (part.type !== "word") {
      return;
    }
    if (/^#[\da-f]{3,8}$/i.test(part.value)) {
      literals.add(part.value);
      return;
    }
    const dimension = valueParser.unit(part.value);
    if (dimension && !isStructuralValue({ dimension, property })) {
      literals.add(part.value);
    }
  });
  if (literals.size > 0) {
    stylelint.utils.report({
      ruleName, result, node,
      message: `Use a semantic token for ${[...literals].join(", ")} in ${property}; define values in the owning *.tokens.css/scss or *.theme.css.`,
    });
  }
}

function isStructuralValue({ dimension, property }) {
  const number = Number(dimension.number);
  const unit = dimension.unit.toLowerCase();
  if (number === 0) {
    return true;
  }
  if ((number === 100 && fullSizeUnits.has(unit)) || (number === 1 && unit === "fr")) {
    return true;
  }
  if (unit === "" && Number.isInteger(number) && gridIndexProperties.has(property)) {
    return true;
  }
  // Identity transforms and counters are structural; 1px remains a design value.
  return Math.abs(number) === 1 && unit === "" && (unitlessIdentityProperties.has(property) || property === "transform" || property === "condition");
}

rule.ruleName = ruleName;
rule.meta = { url: "https://stylelint.io/developer-guide/plugins/" };
const plugins = [
  stylelint.createPlugin(ruleName, rule),
  stylelint.createPlugin(assetRuleName, assetRule),
];

export default plugins;
