import path from "node:path";

/** Describe actual builder inputs for an explicit snapshot context without reading or building them. */
export function apiClientBuildPlan({ application, surface = "all" }) {
  if (!["public", "admin", "all"].includes(surface)) {
    throw new Error("--surface must be public, admin, or all.");
  }
  if (typeof application?.clientsRoot !== "string" || !path.isAbsolute(application.clientsRoot)) {
    throw new Error("API client planning requires an explicit absolute application.clientsRoot.");
  }
  return (surface === "all" ? ["public", "admin"] : [surface]).map((selected) => {
    const sdk = packageInput({ sourceRoot: path.join(application.clientsRoot, selected === "public" ? "sdk" : "admin-sdk") });
    const cli = packageInput({ sourceRoot: path.join(application.clientsRoot, selected === "public" ? "cli" : "admin-cli") });
    const rootDir = path.dirname(sdk.entryPoints[0]);
    return {
      surface: selected,
      sdk: { ...sdk, declarations: { rootDir, include: [path.join(rootDir, "**/*.ts")] }, files: ["README.md", "openapi.json"] },
      cli: { ...cli, files: ["README.md", "COMMANDS.md"] },
    };
  });
}

function packageInput({ sourceRoot }) {
  return { sourceRoot, manifestPath: path.join(sourceRoot, "package.json"), entryPoints: [path.join(sourceRoot, "src/index.ts")] };
}
