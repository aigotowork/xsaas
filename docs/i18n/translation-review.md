# Translation source review

> [文档地图](../README.md) · [领域入口](README.md)

`pnpm i18n:review` checks every authored locale against tracked, exact source text. It detects
source changes and pending locale acknowledgments. A designated reviewer decides whether each translation
matches the source. The checker does not infer meaning, translation quality or typo equivalence.

The reviewer may be a person or an agent explicitly entrusted by the user with wording and translation review. Record agent review as such; it does not represent a separate human sign-off. Actual review is required before `accept`, regardless of who performs it. Generation and ordinary checks never accept translations automatically.

| Situation | Command | Result |
| --- | --- | --- |
| Check the checkout | `pnpm i18n:review` | Reports source changes, pending locale reviews, catalog shape errors and removed records; writes nothing |
| Review a translation after a source edit | `pnpm i18n:review accept --key Client.Common.save --locale es` | Acknowledges only the named locale and key |
| Review several locales or keys | `pnpm i18n:review accept --key Client.Common.save --key Client.Common.cancel --locale es --locale zh` | Reviews the exact selected keys for each selected locale |
| Correct a source typo without changing its meaning | `pnpm i18n:review correction --key Client.Common.save --reason "Spelling only; action and meaning unchanged"` | Records the reason and exact before/after source; carries acknowledgments already current |
| Remove a deleted or renamed key | `pnpm i18n:review cleanup --key Client.Common.oldName` | Removes the old review record after its source and translations are removed |
| Import an existing project's catalogs once | `pnpm i18n:review baseline --reason "Imported existing catalogs; not human translation approval"` | Initializes an absent ledger; refuses to replace an existing one |

Keys above are examples: use exact dotted logical catalog keys from the diagnostic or resource.
There is no glob expansion or implicit selection of all keys/locales. Repeat `--key` and `--locale`
for an explicit batch. `pnpm i18n:review --help` works without catalogs or a ledger. Direct Node
invocation is equivalent: `node packages/tooling/src/i18n/review.mjs [command] [options]`.

For a meaningful source edit, update translations, then run `accept` for each locale you reviewed.
The first acknowledgment advances that key's source revision. Other locales remain pending until
reviewed; editing their files alone does not acknowledge them. An unchanged translation can be
accepted if the designated reviewer determines it already expresses the new source correctly.
Commit the catalog changes and review-state diff together.

For a spelling, punctuation or wording correction, use `correction` only after deciding the meaning
and the existing translations remain correct. A nonempty `--reason` is required and stored for
review. This is the reviewer's assertion, not a semantic guarantee from the tool. A correction cannot clear
an outstanding locale review from an earlier meaningful change. It cannot initialize a new key or
operate on an unchanged source.

New keys require nonempty strings at the same logical paths in every authored locale, then explicit
`accept` commands. They never inherit the imported baseline. A rename deliberately appears as a new
key plus a removed key: review the new key and clean up the old record. `cleanup` rejects live keys
and leftover translated keys. Source-only projects can use `accept --locale SOURCE_LOCALE` to
acknowledge a source edit or new key.

Raw message arrays, such as billing feature lists, use indexed keys like
`Client.Dashboard.Billing.planContent.pro.features.0`. Their string leaves receive the same review
checks; translated catalogs must preserve the array shape. Removing or reordering array items can
therefore require reviews and cleanup for the affected indexes.

The development-only ledger is `apps/<id>/messages/review-state.json`, owned by the selected application. It stores the exact source text, integer revision and each locale's accepted revision. Its `baseline.kind: "imported"` and reason identify an imported starting point, **not evidence of human translation approval**. Correction records retain exact before/after text and reasons. No git history, checksums or content digests are used. Generation, lint and build must only call the read-only check; they never create or update acknowledgments. A missing or malformed tracked ledger must be restored or deliberately initialized for a new application, rather than regenerated to dismiss outstanding reviews.

All authored locale directories are checked, including when runtime i18n is disabled. A fork that
removes a locale directory stops checking that locale; adding a directory requires complete shape
and explicit acknowledgment of its keys. The imported baseline defaults to source locale `en`;
another project may select `baseline --source-locale fr --reason TEXT` once. Later commands use the
stored source locale. Locale names, translations and project branding are not hardcoded into the
review rules.

Root `pnpm i18n:review` explicitly selects starter. For another application, use `node packages/tooling/src/application/command.mjs --app ID i18n:review [command] [options]`. The native review tool defaults to that application root, independent of the current directory; `I18N_REVIEW_ROOT` overrides that root and an explicit `--root PATH` overrides the environment. Catalogs and `messages/review-state.json` remain relative to the selected root. Keys, locales and reasons are per-command selections, without environment defaults.

Check errors go to stderr with exit code 1; a clean check goes to stdout with exit code 0. A successful
mutation exits 0 after saving the selected scope and reports the number of remaining problems;
run `check` afterward to establish that the entire checkout is current. Usage, malformed-ledger,
missing-input and I/O errors exit 1 without prompts. Mutations validate their full selection before
writing a temporary file and renaming it over the ledger. Run mutations sequentially; concurrent
writers are not coordinated. If interrupted, inspect the tracked diff and rerun `check`; normal
checks never repair state or accept changes implicitly.

Exact comparison includes whitespace, punctuation, Unicode and ICU source syntax. Languages may
use different plural branches and sentence structures; the reviewer must judge equivalence. ICU
parsing, placeholder/tag consistency and runtime rendering remain covered by the catalog and
formatting tests; this checker validates string leaves and translated key shape. Translation-only
edits do not change the source revision and are not semantic approval signals. This ledger is a
source-change safeguard, not a translation management system.

Focused verification: `pnpm exec vitest run --config vitest.unit.config.ts packages/tooling/src/i18n/review-rules.test.mjs packages/tooling/src/i18n/review.test.mjs`.

## Authentication copy review

Authentication copy must describe the installed provider configuration and account lifecycle. Google, GitHub and the optional configured OIDC provider use `/api/auth/callback/{providerId}`; the provider ID in setup guidance is literal text, escaped for ICU, rather than a message argument. Client secrets are shared credentials, not asymmetric private keys. Configured providers do not establish successful real-provider verification.

The user delegated the authentication copy decisions and translation review to the implementation agent. The exact 85-key scope, reviewed facts, terminology corrections and explicit acceptance are recorded in the [authentication copy review](../../.controller/i18n-foundation/auth-copy-review.md). This is agent review under that authorization, not a claim of separate human sign-off. Future source changes still require review through the same unchanged guard.
