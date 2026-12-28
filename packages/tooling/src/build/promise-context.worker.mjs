import { ensureAppRouteModulesLoaded } from "vinext/internal/server/app-route-module-loader";
import { isolateServerReferenceLoads } from "vinext/internal/server/server-reference-loader";
import { lazyValueByKey } from "../../../saas-server/src/runtime/utils/lazy-value.ts";
import { optimize, isTurbofanned } from "./v8-natives.js";

const sources = new Map();
let nextId = 0;
let joined = 0;
let started = false;
let route;
const loadSource = (id) => sources.get(id).then(() => ({ id }));

function primeId() {
  const id = `prime-${nextId++}`;
  sources.set(id, Promise.resolve());
  return id;
}

function createRoute(id) {
  return { page: null, layouts: [null], __loadPage: () => loadSource(id), __loadLayouts: [() => Promise.resolve({})], __loaded: false, __loading: null };
}

const originalServerLoad = async (id) => await loadSource(id);
const serverLoads = new Map();
globalThis.__vite_rsc_server_require__ = (id) => {
  if (!serverLoads.has(id)) {
    serverLoads.set(id, originalServerLoad(id));
  }
  return serverLoads.get(id);
};
isolateServerReferenceLoads();
const serverRequire = globalThis.__vite_rsc_server_require__;
const keyed = lazyValueByKey(loadSource);

const scenarios = {
  routeModules: {
    prime: () => optimize({ fn: ensureAppRouteModulesLoaded, args: () => [createRoute(primeId())] }),
    start() {
      route = createRoute("gated");
      void ensureAppRouteModulesLoaded(route);
      return isTurbofanned(ensureAppRouteModulesLoaded);
    },
    join: () => ensureAppRouteModulesLoaded(route),
  },
  serverReferences: {
    prime: () => optimize({ fn: originalServerLoad, args: () => [primeId()] }),
    start() {
      void serverRequire("gated");
      return isTurbofanned(originalServerLoad);
    },
    join: () => serverRequire("gated"),
  },
  keyedValues: {
    prime: () => optimize({ fn: keyed, args: () => [primeId()] }),
    start() {
      void keyed("gated");
      return isTurbofanned(keyed);
    },
    join: () => keyed("gated"),
  },
};

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const scenario = scenarios[url.searchParams.get("scenario")];
    if (url.pathname === "/started") {
      return Response.json(started);
    }
    if (url.pathname === "/start") {
      const gate = Promise.withResolvers();
      sources.set("gated", gate.promise);
      const primed = scenario.prime();
      const created = scenario.start();
      started = true;
      for (let count = 0; joined < 2 && count < 500; count++) {
        await scheduler.wait(10);
      }
      gate.resolve();
      return Response.json({ primed, created, joined });
    }
    joined++;
    // Keep the joiner's own native event live even if a broken promise resumes it elsewhere.
    void scheduler.wait(10_000);
    await scenario.join();
    const body = await request.clone().text();
    const reply = await env.UPSTREAM.fetch("http://upstream/");
    return Response.json({ body, upstream: await reply.text() });
  },
};

export default worker;
