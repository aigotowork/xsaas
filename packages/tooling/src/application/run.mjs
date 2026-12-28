import { resolveApplicationContext } from "./context.mjs";
import { launcher } from "./launcher.mjs";

const args = process.argv.slice(2);
const separator = args.indexOf("--");
const selection = separator === -1 ? [] : args.slice(0, separator);
if (selection.length !== 2 || selection[0] !== "--app" || !args[separator + 1]) {
  throw new Error("Usage: node packages/tooling/src/application/run.mjs --app <id> -- <command> [args...]");
}
const context = resolveApplicationContext({ app: selection[1] });
process.exitCode = await launcher({ app: context.id, command: args[separator + 1], args: args.slice(separator + 2) });
