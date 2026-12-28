# Feature contract projection

[contracts.ts](contracts.ts) reexports canonical shared configuration and runtime-feature types. It defines no feature registry, product store or default service.

Concrete choices remain in [application configuration](../README.md) and the [selected server composition](../../server/README.md). Change a reusable feature type at its shared server contract, rather than duplicating it here.
