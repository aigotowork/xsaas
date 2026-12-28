import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const processor = createProcessor({ format: "md", remarkPlugins: [remarkGfm] });
const files = ["README.md", "START-HERE.md", "AGENTS.md"].map((file) =>
  resolve(ROOT, file),
);
const failures = [];
let checked = 0;

collect(resolve(ROOT, "docs"));
for (const file of files) {
  inspect({ node: processor.parse(readFileSync(file, "utf8")), file });
}
for (const failure of failures) {
  console.error(failure);
}
if (failures.length > 0) {
  console.error("[guidance] Documentation links must lead to the current owner and describe its actual responsibility. Trace the source migration before changing a link; do not create stubs or delete the explanation to pass.\nSee docs/engineering-governance/readme-authoring.md and docs/development/structure.md.");
}
console.log(
  `${files.length} documents; ${checked} local links; ${failures.length} missing destinations.`,
);
process.exitCode = failures.length > 0 ? 1 : 0;

function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith(".")) {
      collect(path);
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    }
  }
}

function inspect({ node, file }) {
  if (node.type === "link" || node.type === "definition") {
    const destination = decodeURIComponent(node.url.split("#")[0]);
    if (
      destination &&
      !/^(?:[a-zA-Z][a-zA-Z\d+.-]*:|\/)/.test(destination) &&
      !destination.includes("{")
    ) {
      const target = resolve(dirname(file), destination);
      const relativeTarget = relative(ROOT, target).split("\\").join("/");
      if (/(?:^|\/)\.(?:controller|sketches)(?:\/|$)/.test(relativeTarget)) {
        return;
      }
      checked++;
      if (!existsSync(target)) {
        failures.push(
          `${relative(ROOT, file)}:${node.position?.start.line ?? 1}: ${node.url}`,
        );
      }
    }
  }
  for (const child of node.children ?? []) {
    inspect({ node: child, file });
  }
}
