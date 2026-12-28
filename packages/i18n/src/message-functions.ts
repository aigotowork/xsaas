/** @aiPurpose Bind generated property symbols to the installed use-intl formatter. */
import type { createTranslator, NestedKeyOf, NestedValueOf } from "use-intl/core";

/** @aiPurpose Describe a namespace without importing any locale payload. @aiUsage Pass a generated descriptor to useMessages or getMessages. */
export interface MessageModule<Functions = unknown, Namespace extends string = string> {
  readonly namespace: Namespace;
  readonly _functions?: Functions;
}

type Tail<Args extends unknown[]> = Args extends [unknown, ...infer Rest] ? Rest : never;
type LiteralTranslator<Value extends string> = ReturnType<typeof createTranslator<{ message: Value }>>;

/** @aiPurpose Reuse use-intl ICU parameter inference for generated callable properties. @aiUsage Generated string leaves expose formatting, rich text and raw access. */
export interface MessageCall<Value extends string> extends MessageRaw<string> {
  (...args: Tail<Parameters<LiteralTranslator<Value>>>): string;
  rich(...args: Tail<Parameters<LiteralTranslator<Value>["rich"]>>): ReturnType<LiteralTranslator<Value>["rich"]>;
  markup(...args: Tail<Parameters<LiteralTranslator<Value>["markup"]>>): string;
}

/** @aiPurpose Expose untranslated structured values and presence checks. @aiUsage Use raw for authored string arrays such as plan feature lists. */
export interface MessageRaw<Value> {
  raw(): Value;
  has(): boolean;
}

/** @aiPurpose Give namespace objects the same raw and presence operations as leaves. @aiUsage Generated namespace interfaces extend this shape. */
export interface MessageObject<Shape extends Record<string, unknown>> extends MessageRaw<unknown> {
  readonly format: ReturnType<typeof createTranslator<Shape>> & StructuredAccess<Shape>;
}

interface StructuredAccess<Shape> {
  raw<Key extends NestedKeyOf<Shape>>(key: Key): WidenValue<NestedValueOf<Shape, Key>>;
  has<Key extends NestedKeyOf<Shape>>(key: Key): boolean;
}

type WidenValue<Value> = Value extends string ? string
  : Value extends readonly string[] ? readonly string[]
    : { [Key in keyof Value]: WidenValue<Value[Key]> };

type RuntimeTranslator = ReturnType<typeof createTranslator<Record<string, string>>>;

/** @aiPurpose Lazily bind generated functions without generating another ICU runtime. @aiUsage Internal adapter shared by client and server seams. */
export function bindMessages<Functions>(translator: RuntimeTranslator): Functions {
  function bind(messagePath: string): unknown {
    const children = new Map<string, unknown>();
    return new Proxy(function message() {}, {
      apply(_target, _thisArg, args) {
        return translator(messagePath, ...args as Tail<Parameters<RuntimeTranslator>>);
      },
      get(_target, key) {
        // Async getMessages returns this object; it must never be assimilated as a Promise.
        if (key === "then" || typeof key !== "string") {
          return undefined;
        }
        if (key === "raw") {
          const childPath = messagePath ? `${messagePath}.raw` : "raw";
          if (translator.has(childPath)) {
            return bind(childPath);
          }
          return () => translator.raw(messagePath) as unknown;
        }
        if (key === "has") {
          return () => translator.has(messagePath);
        }
        if (key === "format") {
          return new Proxy(translator, {
            apply(_call, _thisArg, args) {
              const [keyPath, ...values] = args as Parameters<RuntimeTranslator>;
              const path = messagePath ? `${messagePath}.${String(keyPath)}` : String(keyPath);
              return translator(path, ...values);
            },
            get(_call, method) {
              if (method === "raw" || method === "has") {
                return (keyPath: string) => {
                  const path = messagePath ? `${messagePath}.${keyPath}` : keyPath;
                  return translator[method](path) as unknown;
                };
              }
              if (method === "rich") {
                return (keyPath: string, ...values: Tail<Parameters<RuntimeTranslator["rich"]>>) =>
                  translator.rich(messagePath ? `${messagePath}.${keyPath}` : keyPath, ...values);
              }
              if (method === "markup") {
                return (keyPath: string, ...values: Tail<Parameters<RuntimeTranslator["markup"]>>) =>
                  translator.markup(messagePath ? `${messagePath}.${keyPath}` : keyPath, ...values);
              }
              return undefined;
            },
          });
        }
        if (key === "rich") {
          return (...args: Tail<Parameters<RuntimeTranslator["rich"]>>) => translator.rich(messagePath, ...args);
        }
        if (key === "markup") {
          return (...args: Tail<Parameters<RuntimeTranslator["markup"]>>) => translator.markup(messagePath, ...args);
        }
        if (!children.has(key)) {
          children.set(key, bind(messagePath ? `${messagePath}.${key}` : key));
        }
        return children.get(key);
      },
    });
  }
  return bind("") as Functions;
}
