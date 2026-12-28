import { appendFileSync } from "node:fs";
import { resolveApplicationContext } from "../application/context.mjs";
import { selectedGithubVariables } from "./release-plan.mjs";
import { publicBuildVariables } from "./public-build-variables.mjs";

// Both CI jobs consume the same public values and declared build capabilities.
const variables = publicBuildVariables(selectedGithubVariables({ context: resolveApplicationContext(), variables: JSON.parse(process.env.GITHUB_VARIABLES_JSON || "{}") }));
const buildVariableNames = Object.keys(variables);

for (const name of buildVariableNames) {
  const delimiter = `GITHUB_ENV_${name}_${Date.now()}`;
  appendFileSync(
    process.env.GITHUB_ENV,
    `${name}<<${delimiter}\n${variables[name]}\n${delimiter}\n`
  );
}

console.log(
  buildVariableNames.length > 0
    ? `Exposed build variables: ${buildVariableNames.join(", ")}`
    : "No public or declared build GitHub variables found."
);
