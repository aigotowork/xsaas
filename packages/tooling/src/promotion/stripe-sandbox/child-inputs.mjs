import path from "node:path";

/** Both Sandbox parent operations invoke the same source children in their snapshot. */
export function sandboxChildInputs({ root }) {
  const directory = path.join(root, "packages/tooling/src/promotion/stripe-sandbox");
  return {
    catalog: path.join(directory, "catalog-fixture.mjs"),
    inspect: path.join(directory, "inspect-events.mjs"),
  };
}
