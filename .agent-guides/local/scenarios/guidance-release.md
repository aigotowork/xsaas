# Maintain and adopt governance guidance

Use this scenario when changing the reusable governance source or adopting its next revision in my-harness. The [architecture](../../../.docs/designs/governance-architecture.md) owns structure and rationale; [distribution usage](../../../harness/distribution/README.md) owns commands and file effects.

1. Locate the owning source under `harness/guidance/`. Keep general, cross-domain or not-yet-grouped actionable methods in its root `scenarios/`. A project-only method stays in this local directory.
2. Update relevant reading routes. Generated xschema references come from the declared source mapping; update that source or mapping and rebuild instead of editing generated text.
3. Build a release into a new output directory, inspect its target changes, then explicitly install it into this project when within the current task's authority. Record real task evidence and run the affected check; do not use a source symlink as the only consumption check.
4. Keep `.agent-guides/local/`, root project rules and local records intact. If a managed file was changed directly, compare and preserve that work before resolving the conflict; do not force overwrite.

Products and tools keep independent release forms. Guidance installation does not upgrade HCOM, rebuild tools, or start Agents. Tool delivery requires the selected tool's own contract and actual task scope.

For model-led governance changes, maintain the [governance model](../../../harness/.docs/model/README.md), selected Roadmap/Proposal and actual Delivery links with the affected source methods. Check product/CLI contracts, domain/state expression, technology decisions and code interfaces through their existing routes; do not create a parallel all-purpose guide. After successful project installation, remove temporary source overrides from local routing when the managed release now carries those methods. Keep current source, installed guidance and independently built tools distinguishable.
