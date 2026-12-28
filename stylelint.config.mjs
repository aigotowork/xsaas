const config = {
  customSyntax: "postcss-scss",
  plugins: ["./tools/lint/stylelint/design-system.mjs"],
  ignoreFiles: ["packages/ui/src/styles/vendor/**"],
  rules: {
    "color-named": "never",
    "design-system/no-magic-values": [true, { severity: "warning" }],
    "design-system/require-semantic-assets": [true, { severity: "warning" }],
  },
  overrides: [{
    files: ["packages/ui/src/index.css", "packages/ui/src/{tokens,themes,styles,adapters}/**"],
    rules: { "design-system/no-magic-values": true },
  }],
};

export default config;
