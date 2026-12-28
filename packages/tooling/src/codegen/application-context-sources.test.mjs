import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { applicationContextSources, contextExpression, contextNeedsAwait, contextForServerAction, validateContextProvider } from "./application-context-sources.mjs";
import { renderServerActions } from "../utils/server-action-source.mjs";

const notice = "/** @generated native context fixture */";
const fixtures = [];
const providerModule = "@xsaas/app/providers.ts";

test.each(["public", "admin"])("one %s provider declaration projects framework effects only into Actions, including native await/member/operation", (surface) => {
  const fixture = workspace();
  const http = provider({ name: "http", serverActionFactory: provider({ name: "framework", module: "@xsaas/app/framework.ts", async: true, member: "cms", withOperation: true }) });
  const binding = { contextProviders: { cms: http } };
  expect(validateContextProvider(http)).toBe(true);
  expect(validateContextProvider({ ...http, serverActionFactory: { ...http.serverActionFactory, value: true } })).toBe(false);
  expect(validateContextProvider({ ...http, serverActionFactory: { ...http.serverActionFactory, serverActionFactory: http } })).toBe(false);
  expect(validateContextProvider({ ...http, serverActionFactory: null })).toBe(false);
  const action = contextForServerAction(binding);
  expect(contextNeedsAwait(action)).toBe(true);
  expect(contextExpression(action)).toBe("cms: (await framework({ operation })).cms");
  expect(contextExpression(binding)).toBe("cms: http()");
  const source = [...render({ fixture, surface, domains: { cms: binding } }).values()].join("\n");
  expect(source).toContain('import { http } from "@xsaas/app/providers.ts"');
  expect(source).not.toContain("framework.ts");
  const actionSource = [...render({ fixture, surface, domains: { cms: action } }).values()].join("\n");
  expect(actionSource).toContain('import { framework } from "@xsaas/app/framework.ts"');
  expect(actionSource).not.toContain('import { http }');
});

test("the alternate Action renderer validates original overrides before selecting framework effects", () => {
  const framework = provider({ name: "framework", module: "@xsaas/app/framework.ts", async: true, member: "cms", withOperation: true });
  const http = provider({ name: "http", serverActionFactory: framework });
  const binding = {
    module: "@xsaas/app/cms.ts", router: "cmsRouter",
    contract: { save: { "~orpc": { route: { operationId: "saveCms" } } } },
    contextProviders: { cms: http },
  };
  const source = renderServerActions({ domain: "cms", binding });
  expect(source).toContain('import { framework } from "@xsaas/app/framework.ts"');
  expect(source).toContain("createContext: async ({ operation }) => ({ operation, cms: (await framework({ operation })).cms })");
  expect(source).not.toContain('import { http }');
  for (const serverActionFactory of [null, { ...framework, serverActionFactory: framework }, { ...framework, value: true }]) {
    expect(() => renderServerActions({ domain: "cms", binding: {
      ...binding, contextProviders: { cms: { ...http, serverActionFactory } },
    } })).toThrow("Invalid Server Action context provider: cms.cms");
  }
});

afterEach(() => {
  for (const root of fixtures.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test.each(["public", "admin", "browser", "browser-rpc"])("emitted %s facade isolates unrelated module evaluation and constructs per request", (surface) => {
  const fixture = workspace();
  fixture.put({ name: "app/selected.ts", source: `
    export function selected({ operation }) { return { operation, token: {} }; }
  ` });
  fixture.put({ name: "app/poison.ts", source: 'throw new Error("unrelated-provider-evaluated"); export function poison() {}' });
  const sources = render({ fixture, surface, domains: {
    selected: { createContext: { module: "@xsaas/app/selected.ts", export: "selected", withOperation: true } },
    unrelated: { createContext: { module: "@xsaas/app/poison.ts", export: "poison" } },
  } });
  fixture.emit(sources);
  fixture.run(`
    const { providers } = await import('./generated/composition/generated-${surface}-context.ts');
    const firstOperation = { request: 1 };
    const first = await providers.selected({ operation: firstOperation });
    const second = await providers.selected({ operation: { request: 2 } });
    assert.equal(first.operation, firstOperation);
    assert.notEqual(first.token, second.token);
    await assert.rejects(providers.unrelated({ operation: firstOperation }), /unrelated-provider-evaluated/);
  `);
});

test("emitted leaves retain explicit await, member, value, operation and field-order semantics", () => {
  const fixture = workspace();
  fixture.put({ name: "app/providers.ts", source: `
    export const events = [];
    export const singleton = {};
    export const pending = Promise.resolve('capability');
    export function first() { events.push('first'); return 1; }
    export async function waited() { events.push('wait-start'); await Promise.resolve(); events.push('wait-end'); return 2; }
    export function promiseValue() { events.push('promise'); return pending; }
    export async function member() { events.push('member'); return { selected: singleton }; }
    export function operationValue({ operation }) { events.push('operation'); return operation; }
  ` });
  const binding = { contextProviders: {
    first: provider({ name: "first" }), waited: provider({ name: "waited", async: true }),
    promise: provider({ name: "promiseValue" }), member: provider({ name: "member", async: true, member: "selected" }),
    singleton: provider({ name: "singleton", value: true }), original: provider({ name: "operationValue", withOperation: true }),
  } };
  expect(contextNeedsAwait(binding)).toBe(true);
  expect(contextExpression(binding)).toBe("first: first(), waited: await waited(), promise: promiseValue(), member: (await member()).selected, singleton: singleton, original: operationValue({ operation })");
  fixture.emit(render({ fixture, domains: { selected: binding } }));
  fixture.run(`
    const { providers } = await import('./generated/composition/generated-public-context.ts');
    const native = await import('@xsaas/app/providers.ts');
    const operation = { id: 1 };
    const result = await providers.selected({ operation });
    assert.deepEqual(native.events, ['first', 'wait-start', 'wait-end', 'promise', 'member', 'operation']);
    assert.deepEqual(Object.keys(result), ['first', 'waited', 'promise', 'member', 'singleton', 'original']);
    assert.equal(result.promise, native.pending);
    assert.equal(result.member, native.singleton);
    assert.equal(result.singleton, native.singleton);
    assert.equal(result.original, operation);
  `);
});

test("emitted whole-context factories preserve async spread and retry request failures without caching results", () => {
  const fixture = workspace();
  fixture.put({ name: "app/providers.ts", source: `
    export const failure = new Error('request-failed');
    let calls = 0;
    export async function createContext({ operation }) {
      calls += 1;
      if (calls === 1) throw failure;
      return { operation, calls, capability: Promise.resolve(calls) };
    }
    export function syncFailure() { throw failure; }
  ` });
  fixture.emit(render({ fixture, domains: {
    selected: { createContext: provider({ name: "createContext", async: true, withOperation: true }) },
    refused: { createContext: provider({ name: "syncFailure" }) },
  } }));
  fixture.run(`
    const { providers } = await import('./generated/composition/generated-public-context.ts');
    const { failure } = await import('@xsaas/app/providers.ts');
    await assert.rejects(providers.selected({ operation: {} }), error => error === failure);
    const operation = {};
    const second = await providers.selected({ operation });
    assert.equal(second.operation, operation);
    assert.equal(second.calls, 2);
    assert.equal(typeof second.capability.then, 'function');
    assert.equal((await providers.selected({ operation: {} })).calls, 3);
    await assert.rejects(providers.refused({ operation }), error => error === failure);
  `);
});

test.each(["public", "admin"])("emitted %s async acquisition retains native cookie and request scopes across concurrent calls", (surface) => {
  const fixture = workspace();
  fixture.put({ name: "app/providers.ts", source: `
    import { getScopedCookieSessionReader } from '@xsaas/saas-server/modules/identity/auth/cookie-session-scope.ts';
    import { readRequestTransportHeaders, applyRequestTransportHeaders } from '@xsaas/saas-server/runtime/utils/http/request-transport.ts';
    export async function scoped({ operation }) {
      await Promise.resolve();
      const session = await getScopedCookieSessionReader()();
      const headers = await readRequestTransportHeaders();
      await applyRequestTransportHeaders(new Headers({ 'x-result': session.id }));
      return { session, headers, operation };
    }
  ` });
  fixture.emit(render({ fixture, surface, domains: { scoped: { createContext: provider({ name: "scoped", async: true, withOperation: true }) } } }));
  fixture.run(`
    const { runWithCookieSession, getScopedCookieSessionReader } = await import('@xsaas/saas-server/modules/identity/auth/cookie-session-scope.ts');
    const { runWithRequestTransport, hasRequestTransport } = await import('@xsaas/saas-server/runtime/utils/http/request-transport.ts');
    const { providers } = await import('./generated/composition/generated-${surface}-context.ts');
    const effects = [];
    const operations = [{ id: 'one' }, { id: 'two' }];
    const values = await Promise.all(operations.map(operation => runWithCookieSession({
      readSession: async () => ({ id: operation.id }),
      run: () => runWithRequestTransport({
        getRequestHeaders: async () => new Headers({ 'x-request': operation.id }),
        applyResponseHeaders: async headers => { effects.push([operation.id, headers.get('x-result')]); },
        run: () => providers.scoped({ operation }),
      }),
    })));
    for (const [index, value] of values.entries()) {
      assert.equal(value.operation, operations[index]);
      assert.equal(value.session.id, operations[index].id);
      assert.equal(value.headers.get('x-request'), operations[index].id);
    }
    assert.deepEqual(effects.sort(), [['one', 'one'], ['two', 'two']]);
    assert.equal(getScopedCookieSessionReader(), undefined);
    assert.equal(hasRequestTransport(), false);
  `);
});

test("an empty admin selection emits no domain leaves or runtime provider imports", () => {
  const fixture = workspace();
  const sources = render({ fixture, surface: "admin", domains: {} });
  expect([...sources.keys()]).toEqual([path.join(fixture.root, "generated/composition/generated-admin-context.ts")]);
  fixture.emit(sources);
  fixture.run(`
    const { providers } = await import('./generated/composition/generated-admin-context.ts');
    assert.deepEqual(Object.keys(providers), []);
  `);
});

test("empty maps, deterministic domain order and registry-wide conflicts retain their contract", () => {
  const fixture = workspace();
  const domains = { "public:later": { contextProviders: {} }, first: { contextProviders: {} } };
  const sources = render({ fixture, domains });
  expect([...sources]).toEqual([...render({ fixture, domains })]);
  expect([...sources.keys()].map((file) => path.relative(fixture.root, file))).toEqual([
    "generated/composition/contexts/public/domain-0.ts", "generated/composition/contexts/public/domain-1.ts", "generated/composition/generated-public-context.ts",
  ]);
  expect([...render({ fixture, domains: {} }).keys()]).toEqual([path.join(fixture.root, "generated/composition/generated-public-context.ts")]);
  expect(() => render({ fixture, domains: {
    one: { contextProviders: { one: provider({ name: "same" }) } },
    two: { contextProviders: { two: provider({ name: "same", module: "@xsaas/app/other.ts" }) } },
  } })).toThrow("Conflicting application provider import: same.");
  expect(contextExpression({ createContext: provider({ name: "factory", withOperation: true }) })).toBe("...factory({ operation })");
  expect(contextNeedsAwait({ contextProviders: { promise: provider({ name: "promiseValue" }) } })).toBe(false);
});

function provider({ name, ...options }) {
  return { module: providerModule, export: name, ...options };
}

function render({ fixture, domains, surface = "public" }) {
  return applicationContextSources({ domains, surface, generatedRoot: path.join(fixture.root, "generated"), notice,
    interfaceName: "Providers", typeModule: "@xsaas/app/contracts.ts", exportName: "providers" });
}

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "native-context-modules-"));
  fixtures.push(root);
  function put({ name, source }) {
    const target = path.join(root, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, source);
  }
  put({ name: "package.json", source: JSON.stringify({ type: "module" }) });
  put({ name: "app/package.json", source: JSON.stringify({ name: "@xsaas/app", type: "module", exports: { "./*": "./*" } }) });
  mkdirSync(path.join(root, "node_modules/@xsaas"), { recursive: true });
  symlinkSync(path.join(root, "app"), path.join(root, "node_modules/@xsaas/app"), "dir");
  symlinkSync(realpathSync(path.resolve("packages/saas-server")), path.join(root, "node_modules/@xsaas/saas-server"), "dir");
  symlinkSync(realpathSync(path.resolve("node_modules/server-only")), path.join(root, "node_modules/server-only"), "dir");
  return {
    root, put,
    emit(sources) {
      for (const [target, source] of sources) {
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, source);
      }
    },
    run(source) {
      put({ name: "run.mjs", source: `import assert from 'node:assert/strict';\n${source}` });
      const result = spawnSync(process.execPath, ["--experimental-strip-types", "--conditions=react-server", path.join(root, "run.mjs")], {
        cwd: root, env: { ...process.env, NODE_OPTIONS: "" }, encoding: "utf8", timeout: 10_000,
      });
      expect(result.error).toBeUndefined();
      assert.equal(result.status, 0, result.stderr);
    },
  };
}
