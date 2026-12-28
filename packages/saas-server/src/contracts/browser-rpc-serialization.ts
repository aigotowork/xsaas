import { STANDARD_RPC_JSON_SERIALIZER_BUILT_IN_TYPES, StandardRPCJsonSerializer, type StandardRPCJsonSerializerOptions } from "@orpc/client/standard";

const UNDEFINED_META = [[STANDARD_RPC_JSON_SERIALIZER_BUILT_IN_TYPES.UNDEFINED]] as const;
const nativeJsonSerializer = new StandardRPCJsonSerializer();

/** @aiPurpose Preserve explicit undefined object properties using the native RPC wire representation.
 * @aiUsage Supply these same options to browser RPCLink and server RPCHandler; keep native decoding and multipart handling. */
export const browserRpcSerialization = {
  customJsonSerializers: [{
    type: STANDARD_RPC_JSON_SERIALIZER_BUILT_IN_TYPES.UNDEFINED,
    // The native serializer tags undefined array entries but otherwise lets JSON omit object properties.
    condition: (value: unknown) => value === undefined,
    serialize: () => null,
    deserialize: (value: unknown) => nativeJsonSerializer.deserialize(value, UNDEFINED_META),
  }],
} satisfies StandardRPCJsonSerializerOptions;
