# Contract-led V1 migration

Read this guide before planning or changing this migration. Restore your bound Task and [project coordination](../../../.controller/controller.md) after compaction. Read the [accepted design](../../../.docs/designs/composable-system.md), then only the domain and scenario guidance your slice needs.

## Shared understanding before domain planning

Every newly assigned domain owner reads these sources before choosing an extraction, module boundary or package layout. After recovery, restore the decisions relevant to the current step rather than restarting all reading.

- [Original concerns](../../../.sketches/discussions/howtodirs/mythoughts.md), [system design](../../../.sketches/discussions/howtodirs/system-design.md), [capability contracts](../../../.sketches/discussions/howtodirs/capability-contracts.md), [application composition](../../../.sketches/discussions/howtodirs/application-composition.md), and [target structure](../../../.sketches/discussions/howtodirs/structure-and-migration.md). The later [V1 plan](../../../.sketches/discussions/howtodirs/v1-migration-plan.md) supersedes the old retain-in-place timing.
- [Contract-led philosophy b.md](../../../harness/.sketches/discussions/apifirst/b.md) and [exploration c.md](../../../harness/.sketches/discussions/apifirst/c.md). Understand responsibility, provided/required capabilities, semantic guarantees, implementation bindings and recursive composition. Treat c.md as an exploration, not a mandatory folder template.
- [Directory/module model](../../code-structure.md#directory-hierarchy-as-a-module-map), [domain and product composition](../../scenarios/engineering-design.md#domain-module-and-product-composition), [module implementation patterns](../../scenarios/engineering-design.md#module-contracts-and-implementation-patterns), and [service/interface/protocol boundaries](../../scenarios/engineering-design.md#service-contracts-and-dependency-inversion). Read the SDK section when exposing a remote boundary.

A module is a cohesive responsibility with deliberate collaboration boundaries. A package is a build, dependency or distribution choice. Neither implies a separate process, repository or deployment. Private submodules need no public package. The xschema metadata kind `package` is a resource carrier, not a requirement to publish an npm package.

## Domain responsibility and autonomous planning

Own the assigned domain outcome from discovery through design, migration, consumers and verification. Your assignment supplies the problem, context, responsibility and acceptance intent; choose the concrete plan, implementation and useful slice yourself. Record the responsibility/dependency model and consequential contract choices in your existing Task or domain design before structural changes. Read actual public entry points and consumers to test assumptions; correct an unsuitable initial proposal rather than mechanically following it.

Coordinate with the owners of neighboring capabilities on public semantics and integration. Publish a callable contract early when it unlocks their work. You may proceed with compatible domain decisions and necessary consumer repairs within the user-authorized migration without an approval round. Escalate genuine conflicting ownership, incompatible shared semantics or unavailable external authority, with a concrete proposal; keep independent work moving.

Derive file ownership from the domain plan. Use finite write coordination for shared manifests, generated artifacts and relocation batches; directory scope is a concurrency aid, not a substitute for functional responsibility. Do not edit files another owner is actively changing. All global V1 cutovers are already released; only actual current conflicts gate work. No need to wait for an unrelated domain's final verification.

The controller owns cross-domain coherence and acceptance, not every internal design choice. A finished worker is eligible for the next ready responsibility after an explicit new binding. See the [user-facing rationale](../../../.sketches/discussions/howtodirs/parallel-migration.md).

## Architecture that changes decisions

- Organize reusable domain capabilities under `capabilities/`, cross-domain intent under `workflows/`, executable hosts under `apps/`, and release compositions under `products/`. Keep guidance in `harness/` and independent utilities in `tools/`.
- A Service is an instantiable capability, not necessarily a process. Its contract defines domain semantics, operations, dependencies, scope, errors, and resource ownership. A host owns listeners and process lifecycle. Do not introduce a DI framework or remote transport without a concrete consumer.
- Separate capability contracts from implementation bindings. Export deliberate package surfaces. Generate transport clients from an authoritative protocol when a remote binding actually exists; a TypeScript interface alone does not provide a wire contract.
- Shared code does not establish shared data. Declare project/actor scope, storage authority, identity mapping, and instance lifetime at composition. Multiple products must not create competing writers for the same entity.
- Feedback owns annotations, discussions, reviews and accepted resolution. Inspection owns runtime observations and evidence. Reuse feedback through its public contract; do not collapse inspection facts into feedback fields or copy both state machines.
- Context remains read-only. Agent termination, check success, feedback acceptance and Task completion are distinct facts. Cross-domain workflows own coordination and recovery, not copied domain state.

## Execute one bounded extraction

1. Inspect the actual public callers, dependencies, tests and local state. Record source, target, consumers, behavior guarantees and smallest meaningful check in your Task before moving code.
2. Preserve Git histories, ignored data, credentials, runtime identities and existing edits. Never clean/reset to obtain a convenient baseline. The controller owns global path changes; do not write inside a source being relocated.
3. Move the authoritative implementation and rewire its callers. Do not copy a second implementation into the target. V1 may depend on an extracted public capability. New capabilities must not import V1 private sources.
4. If a temporary legacy adapter is necessary, record its public port, state authority, owner, consumers and removal condition. Do not hide a reverse dependency with a symlink or re-export of private files.
5. Preserve independent package/build boundaries unless your slice proves a change necessary. Do not rename public packages, change persisted IDs, merge databases, or redesign behavior merely because a directory moves.
6. Repair discoverability, relative references, package/source mappings and executable consumers. Use xmv for supported moves when suitable; explicitly account for unsupported source literals, Git boundaries and ignored trees. Record recoverable operations.
7. Verify affected behavior and actual public consumption. A folder, stub API or passing import check does not prove data integration. Existing domain regression tests are preferable to tests mirroring a rename.
8. Record what became reusable, what V1 stopped owning, checks and limits, and the next finite slice. Keep Task status only in Task metadata. Send the controller a completion, callable handoff, or real blocker; ordinary progress stays in the Task.

### Generated output preservation

When retiring stale generated files, enumerate the exact current output roots and leaf paths before mutation. Preserve the affected bytes and hashes in task-owned recovery storage until verification and cleanup accounting finish. A recursive match below `dist` or `candidate` is not proof of ownership: hidden `.build-all-*`, `.refresh-*`, previous releases and nested archives are historical artifacts. Exclude them before traversal and reject any planned mutation outside the admitted current leaves. On accidental historical mutation, stop that cleanup, preserve the ledger and remaining evidence, and distinguish exact restoration from reconstruction; do not claim original byte identity without evidence.

Separate incident handling from mainline acceptance. Determine whether a lost artifact is required source/user data, a required fixed release, a needed current build output, or obsolete generated history. Block only outcomes whose stated requirements depend on it; do not automatically make byte-for-byte recovery of nonessential generated history a global gate. Apply the user's explicit disposition immediately, retaining truthful loss/rebuild limits and prevention guidance. Current functional builds do not prove old-byte identity, but old-byte identity is not a requirement unless the accepted task actually needs it. This rule does not authorize unrelated deletion.

### Evidence output integrity

Evidence generation must not mutate the sources it describes. Give the output destination a distinct immutable variable, resolve it once, and reject any destination that overlaps an input/source path before writing. Write through a task-owned temporary file, parse the resulting artifact, then replace only its explicit evidence destination. After the write, check affected source hashes against the captured values; a ledger computed before writing does not prove the writer preserved its inputs. On accidental overwrite, retain the corrupt bytes and restore from an exact source, using an independently retained pre-overwrite hash to verify identity. Record the correction in the owning Task; do not describe a recovered file as continuously intact.

## Coordination and completion

Read current domain ownership before editing. Coordinate any new shared relocation or file conflict with its actual owner. This is write coordination, not a new user approval. Compatible fixes inside the assignment are already authorized. Use HCOM with your actual identity, no recursive delegation.

Reject completion if the old implementation remains editable, a required consumer still uses a private old path, stored data loses meaning, or documented commands no longer work. Do not classify a whole product as an extracted capability just by renaming its directory. Do not create empty target modules or claim unimplemented APIs are usable.
