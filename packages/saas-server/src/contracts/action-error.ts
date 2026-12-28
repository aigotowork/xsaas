import type { NestedValueOf } from "use-intl/core";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog.d.ts";
import type { MessageCall } from "@xsaas/i18n/message-functions.ts";
import type { ActionErrorMessageParams } from "./error-params";

export type { ActionErrorMessageParams } from "./error-params";

// Dotted path to every string leaf of the message catalog, e.g.
// "Client.Dashboard.Teams.errorJoinLimit". Non-string leaves (arrays used via
// `t.raw`) are excluded — they can't be error messages.
type LeafPaths<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends readonly unknown[]
      ? never
      : `${K}.${LeafPaths<T[K]>}`;
}[keyof T & string];

export type ActionErrorMessageKey = LeafPaths<MessageCatalog>;

interface ActionErrorKeyedMessage {
  key: ActionErrorMessageKey;
  params?: ActionErrorMessageParams;
}

export type ActionErrorMessage = string | ActionErrorKeyedMessage;

type MessageValues<Key extends string> = Parameters<
  MessageCall<Extract<NestedValueOf<MessageCatalog, Key>, string>>
>[0];

// Trusted adapters explicitly select <string>; literal throw sites infer one key.
// NoInfer prevents params from widening it; the conditional avoids distributing over every catalog key.
type ConstructorMessage<Key extends string> = string | ({
  key: Key & (string extends NoInfer<Key> ? ActionErrorMessageKey
    : NoInfer<Key> extends ActionErrorMessageKey ? unknown : never);
} & (
  string extends NoInfer<Key> ? { params?: ActionErrorMessageParams }
    : undefined extends MessageValues<NoInfer<Key>> ? { params?: never }
      : { params: MessageValues<NoInfer<Key>> & ActionErrorMessageParams }
));

// Prefer the `(code, { key, params })` form: throw sites stay free of
// translation (and stay sync); `actionClient` translates the key once in
// `handleServerError` and surfaces it to clients as a stable `reason` for
// branching. The plain-string form remains for messages translated at the
// throw site (legacy convention) — those pass through untranslated.
export class ActionError<const Key extends string = string> extends Error {
  readonly code: string;
  readonly messageKey?: ActionErrorMessageKey;
  readonly messageParams?: ActionErrorMessageParams;

  constructor(code: string, message: ConstructorMessage<Key>);
  constructor(code: string, message: ActionErrorMessage) {
    if (typeof message === "string") {
      super(message);
    } else {
      // `Error.message` holds the raw key (+ params) for server logs; the
      // user-facing translation happens in `handleServerError`.
      super(message.params ? `${message.key} ${JSON.stringify(message.params)}` : message.key);
      this.messageKey = message.key;
      this.messageParams = message.params;
    }
    this.name = "ActionError";
    this.code = code;
  }
}
