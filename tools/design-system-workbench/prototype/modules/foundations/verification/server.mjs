import { createServer } from "vite";
import config from "../../../vite.config.mts";

const server = await createServer({ ...config, configFile: false, cacheDir: new URL("../../../../../../node_modules/.vite/design-system-foundations", import.meta.url).pathname, root: new URL("./", import.meta.url).pathname, server: { host: "127.0.0.1", port: 5197, strictPort: true } });
await server.listen();
console.log("Scoped foundations/recipes harness: http://127.0.0.1:5197/");
