# ADR 0001 — Distributing shared quality config without credentials

Status: accepted · Version introduced: 0.2.0 (agent rules added in 0.3.0)

## Context

`dev-toolkit` is the single owner of code-quality tooling (Prettier, ESLint, commitlint, hooks, test/typecheck/build
orchestration). Consumers (Pupitre, kop, ManagHair, escape_game, …) are private repositories, as is this one. The owner
decided: **no cross-repository credentials** — no PAT, no Actions secret, no private checkout, no GitHub App token.
CI and cloud coding sessions must work from a plain checkout of the consumer alone.

## Decision

**Vendoring with a lock file**, driven by the CLI:

- `dev-toolkit sync` (run by a maintainer or agent that has the toolkit checked out, from the consumer root) copies the CLI
  and `presets/` into the consumer's `.dev-toolkit/`, writes `.dev-toolkit/lock.json` (toolkit version + sha256 per file),
  and prunes files that were removed upstream. `sync --init` additionally creates missing thin root files
  (`eslint.config.mjs`, `prettier.config.mjs`, `commitlint.config.mjs`, `lint-staged.config.mjs`, `.editorconfig`,
  `.husky/*`) and never overwrites existing ones.
- `dev-toolkit sync --check` needs **no source**: it verifies the vendored files against the lock and fails (exit 1) on
  modified, missing, or unmanaged files. CI runs it in the `check` job to stop hand-edits of vendored files. Run from a
  toolkit checkout it also reports `outdated`.
- Consumers keep thin config files that import the vendored presets and add their own rules visibly
  (`createCommitlintConfig({ scopes })`, `createEslintConfig({ overrides })`, `{ ...prettierBase, printWidth }`).

## Alternatives considered

| Option | Why not |
| --- | --- |
| Git submodule / private git dependency | Needs read access to a private repo in CI and in every cloud session → credentials. |
| GitHub Packages / private npm registry | Needs a token (`NODE_AUTH_TOKEN`) for every `npm ci` → credentials; adds publishing pipeline. |
| Public package | The toolkit is private/UNLICENSED by choice. |
| Copy-paste by hand | No version, no drift detection, silent divergence between four repos. |
| Reusable workflow / composite action | Cross-repo access to a private repo needs settings or credentials; only covers CI, not local hooks or agents. |

## Consequences

- Updating a consumer is an explicit, reviewable commit (`chore(repo): sync dev-toolkit 0.x.y`) — diffs show exactly which
  rule changed.
- Syncing is a manual step: nothing pushes updates to consumers. `sync --check` guarantees consumers are *internally
  consistent*, not that they are *latest*; compare `lock.json` versions across repos (or run `sync --check` from a checkout)
  to find stale ones.
- Vendored files must never be edited in a consumer: customise in the thin root files instead.
- Peer tooling (`eslint`, `prettier`, `@commitlint/*`, …) is installed by each consumer; `doctor` lists missing peers
  from `presets/peers.json`. The CLI itself has zero third-party dependencies and requires Node ≥ 20.
- Not implemented (not cheap/clear): `validate --changed` and per-workspace filtering. Consumers keep delegating these to
  their own npm scripts.

## Addendum (0.3.0): agent rules travel the same way

Coding-agent rules (`presets/claude/rules.md`) are vendored like any preset and loaded through an `@` import in the
consumer's `CLAUDE.md`, so a cloud session needs nothing but the checkout. The skill is copied once by `sync --init`
because skills must live in the project's `.claude/`. The rules guide; hooks and CI enforce.
