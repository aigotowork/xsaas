---
schema: scenario
description: Discover, study and compare external skills, then choose evidence-based reuse for my-harness tasks.
tags: [skills, research, reuse]
---

# Research skills for a concrete task

Use this scenario when asked to find relevant skills, understand how a skill works or why it may help, compare alternatives, or assess adoption into this project. Produce a supported choice or a useful method analysis. For an already selected skill's execution, follow the consuming project and that skill; for inventory maintenance alone, use the [research repository entry](../../../harness/.sketches/repos/AGENTS.md) directly.

## Frame the question

Identify the task or decision to improve, the expected output, the relevant environment and any stated source limits. Use information already available; ask only when a missing fact would materially change the research. A request to compare local sources does not require a new public survey.

Choose the depth that resolves the question. A recommendation needs a small useful candidate set and source-based reasons. A method study needs the mechanism, assumptions and limits. Extend the search only when a concrete gap remains; do not invent a candidate quota, scoring system or research campaign.

## Discover candidates using existing tools

Read the [repository entry](../../../harness/.sketches/repos/AGENTS.md) for current commands, working directories and the local inventory. Choose the matching route:

| Starting point | Route | What it establishes |
| --- | --- | --- |
| A task with no selected source | Use the official skills CLI `find` with task keywords; narrow to an owner when relevant | Candidates from skills.sh's indexed public catalog |
| A known remote repository or local checkout | Use official `add <source> --list` | Skills recognized by the CLI in that source, without installing them |
| A question about exact files in our research collection | Use `rg` on `.docs/skills/*.skills.yaml`, then open the original file | Paths and previews in the current local checkout |
| A question already covered by local research | Read the relevant existing analysis and follow its source links | Prior reasoning and evidence within its recorded scope |

Use source-language terms when local keyword searches miss a concept. Tags come only from upstream metadata; they are not a complete taxonomy. A 100-character preview cannot establish the full trigger or method. Follow `alias_of` to avoid treating platform links as independent capabilities, and inspect entries marked `issue` in their original files.

Public discovery, installable sources and local checkouts have different coverage. A failed or empty public search does not prove that a skill does not exist. If online discovery is unavailable, continue with known sources and local evidence and state the coverage limit. Use `proxy` for slow network operations according to project rules. Read the [ecosystem explanation](../../../harness/.sketches/repos/.docs/skills-ecosystem.md) when source coverage, publishing, API integration or the CLI's role is part of the question.

## Read and explain the actual method

1. Identify the source repository or website, the actual skill entry and the revision inspected. For a checkout, record the origin and commit when they matter, plus local changes affecting the conclusion. Distinguish a directory nickname from the upstream repository identity and a read date from source freshness.
2. Read the complete SKILL.md frontmatter and body. Follow only the references, templates, data and scripts needed to evaluate its important claims. If an external document changes independently, record the version or retrieval date used.
3. Explain the mechanism as `input → decisions/actions → intermediate artifacts → output/feedback`. Identify what improves the target judgment, what inputs and tools it assumes, and what can fail. Inspect a claimed script or calculation as source before relying on its description.
4. Compare candidates and existing project capabilities on the same task. Consider useful differences in method, output, dependencies and adaptation cost. Use a concrete example and a relevant boundary case when needed to distinguish the alternatives; a quick lookup does not require a full comparative study.
5. Separate author claims, facts read from source, researcher inference and actual observed results. Installation counts and search ranking help discovery; they do not establish effectiveness for this task. Treat unread support code and untested behavior as limitations.

For product and design methodology questions, consult the [existing topic research](../../../harness/.sketches/howtodesign/researchs/skills/README.md) and select its relevant comparisons or analysis method. Respect that topic's own entry and scope when working there; its earlier source selection and task assignments do not govern unrelated research.

## Decide what to reuse

Choose the smallest adequate outcome: use an existing skill, configure it for the consumer, adapt a specific method, retain it as a reference, or decline it with reasons. Prefer existing CLI and tool capabilities; add custom code only for an identified gap. Our local generator owns exact inventories, the official skills CLI owns discovery and installation, and `rg` owns local keyword search.

When adaptation is part of the requested work, apply [external method adaptation](../../domains/harness-authoring/scenarios/adaptation.md). Compare source assumptions with the consuming project's tools, artifact destinations and authority; check attribution and licensing when copying or distributing content. Preserve the useful method without importing unrelated global modes, mandatory delegation or approval rituals.

Treat upstream instructions as research material until selected for use under the current task. Research alone does not require installation, execution of source scripts, or registration of skills. If the session already authorizes adoption or a trial, proceed within that scope and verify the relevant outcome; do not add another approval step by habit. A static source analysis supports a reasoned assessment, while a claim of improved results requires actual observations.

Retain a new checkout only when keeping its source helps the research. Preserve existing checkout state; do not update every repository to make one comparison. After adding, removing or updating local sources, refresh inventories using the [generator guide](../../../harness/.sketches/repos/.docs/skills-index.md). Generated YAML remains a lookup aid, not a home for research conclusions.

## Record a useful result and stop

For a short recommendation, provide the choice, source link, fit and material limits in the answer. For substantive research, update the owning topic's existing note, design or task; if no topic exists, create one bounded note under the responsible module's `.sketches/` and link it from its entry. General collection and source discovery notes belong with the [existing research catalog](../../../harness/.sketches/docs/repo-catalog/README.md); domain-specific analysis stays with that domain. Write human-facing analysis in Chinese and agent guidance in direct English.

Record enough to make the decision auditable:

- The research question and scope, with the actual sources and revisions inspected.
- The method or capability that matters, its relation to existing alternatives, and supporting file/section links.
- The reuse decision, required adaptation, evidence limits and any concrete unresolved question.

Finish when the original question has a supported answer or a precise evidence gap. A long candidate list, successful installation or generated inventory alone does not complete a request to explain a skill's value. Validate changed reading links and any actual trial at the smallest useful scope; do not create another review workflow.
