# dev-toolkit

Single owner of code quality for the `antoine-mady` repositories: one validation runner, one set of shared lint, format, commit and hook presets, and one way to keep every repository in sync with them.

- **Validation runner**: runs each project's own checks (`lint`, `format:check`, `typecheck`, `test`, `build`) in a fixed order.
- **Shared presets**: Prettier, ESLint, commitlint, lint-staged, husky, editorconfig and Vitest, framework-agnostic and overridable.
- **Agent rules**: a short set of code-quality rules for coding agents, imported by the project's `CLAUDE.md`, plus a `validate` skill.
- **Commit policy**: Conventional Commits with a per-project closed scope list, and a rule that rejects tool-attribution trailers.
- **Credential-free distribution**: consumers vendor the toolkit into `.dev-toolkit/`; no token, secret, submodule or private registry is needed.

Dependencies, scripts, tests, builds and application-specific rules stay in the consuming repository.

## Contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [How it reaches a repository](#how-it-reaches-a-repository)
- [Commands](#commands)
- [Shared presets](#shared-presets)
- [Configuration](#configuration)
- [Continuous integration](#continuous-integration)
- [Agent rules](#agent-rules)
- [Development](#development)
- [Design boundaries](#design-boundaries)

## Requirements

- Node.js 20 or newer. The CLI has no third-party runtime dependency.
- npm, and a `package.json` at the root of the consuming project with the scripts to run.
- The peer tooling of each preset you use (see `presets/peers.json`): the consumer installs it, `doctor` reports what is missing.

## Quick start

The toolkit is public, so a project installs it like any dependency, with no token:

```bash
npm i -D github:antoine-mady/dev-toolkit#v0.3.0     # pin a tag; add the peer tooling you use
npx dev-toolkit init                                 # creates the missing thin root files
npx dev-toolkit doctor                               # checks, missing peers, missing files
npx dev-toolkit validate                             # the shared check order
```

`init` creates `eslint.config.mjs`, `prettier.config.mjs`, `commitlint.config.mjs`, `lint-staged.config.mjs`, `.editorconfig`, `.husky/*`, `CLAUDE.md` and `.claude/skills/validate/SKILL.md`, each only when it does not already exist (under any extension). The root files import the presets from `@antoine-mady/dev-toolkit/presets/...`.

Then:

1. Add the peer tooling of the presets you use (see `presets/peers.json`; `doctor` lists what is missing).
2. Declare the project's closed commit scopes in `commitlint.config.mjs`.
3. If `CLAUDE.md` already exists, add the line `@node_modules/@antoine-mady/dev-toolkit/presets/claude/rules.md` to it (`doctor` reminds you).
4. Add the CI steps from [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md).

Updating is a version bump of the tag in `package.json`, reviewed like any dependency change.

A project that cannot install from GitHub can still **vendor** the toolkit instead; see below.

## How it reaches a repository

Two modes, same presets and commands:

- **Dependency** (recommended): `npm i -D github:antoine-mady/dev-toolkit#<tag>`. Nothing is copied into the project. See [ADR 0002](docs/adr/0002-install-as-a-dependency.md).
- **Vendoring**: for a project that cannot install from GitHub. It is also how the toolkit worked while the repository was private ([ADR 0001](docs/adr/0001-credential-free-config-distribution.md)).

Vendoring works as follows. The toolkit is copied by **`sync`**. `sync` copies `bin/` and `presets/` into the consumer's `.dev-toolkit/` and records the toolkit version and a SHA-256 per file in `.dev-toolkit/lock.json`. Updating a consumer is an ordinary, reviewable commit, for example `chore(repo): sync dev-toolkit 0.3.0`.

| Task | Command |
| --- | --- |
| First setup | `node ../dev-toolkit/bin/dev-toolkit.js sync --init` |
| Update to a newer toolkit | `node ../dev-toolkit/bin/dev-toolkit.js sync` |
| Detect hand edits in CI | `node .dev-toolkit/bin/dev-toolkit.js sync --check` |

`sync` runs from a toolkit checkout because the CLI has no credentials to fetch one. `sync --check` needs no checkout: it compares the vendored files with the lock and fails on modified, missing or unmanaged files. Run from a checkout it also reports an outdated lock.

Never edit files under `.dev-toolkit/`. Shared rules change here; project rules go in the thin root files.

The reasoning, and the alternatives that were rejected (git submodule, GitHub Packages, copy-paste, reusable workflow), are in [ADR 0001](docs/adr/0001-credential-free-config-distribution.md).

## Commands

| Command | Purpose |
| --- | --- |
| `validate [--dry-run]` | Runs each available npm script in order and stops at the first failure. Missing scripts are skipped unless `skipMissing` is `false`. |
| `commits --from <rev> [--to <rev>] [--trailers-only] [--json]` | Rejects tool-attribution trailers in the range, then runs the project's `commitlint --from --to`. One command for the CI commit check. |
| `init [--json]` | Dependency mode: creates the missing thin root files. |
| `sync [--init] [--json]` | Vendoring mode: copies the CLI and presets into `.dev-toolkit/`, writes the lock and prunes files removed upstream. `--init` also creates missing thin root files. Runs from a toolkit checkout. |
| `sync --check [--json]` | Vendoring mode: verifies the vendored files against the lock. Safe to run in CI. In dependency mode it reports that there is nothing to check. |
| `doctor [--json]` | Lists configured checks, lock and drift status, missing peer packages and missing root files. Fails only on drift. |
| `--version` | Prints the toolkit version (from the lock when vendored). |

Default check order: `lint`, `format:check`, `typecheck`, `test`, `build`.

Exit codes: `0` success, `1` check failed or drift detected, `2` usage or configuration error. `validate` returns the exit code of the script that failed.

## Shared presets

Presets live in `presets/` and are vendored to `.dev-toolkit/presets/`. Each is framework-agnostic and overridable from the consumer's thin root file.

| Preset | Usage |
| --- | --- |
| `prettier.mjs` | `import base from './.dev-toolkit/presets/prettier.mjs'; export default { ...base, printWidth: 120 };` |
| `eslint.mjs` | `createEslintConfig({ typescript, ignores, tsconfigRootDir, rules, globals, overrides })`. ESM and TypeScript, no framework rules. `typescript` selects the typescript-eslint preset: `strict` (default), `recommended`, `recommended-type-checked` or `strict-type-checked`. `overrides` are flat-config entries appended last, so project rules win. Requires ESLint 9.22 or newer. |
| `commitlint.mjs` | `createCommitlintConfig({ scopes, scopeRequired, types, rules })`. Conventional Commits, the project's closed scope list, and a rule rejecting tool attribution (`Co-Authored-By: Claude/Copilot/Cursor/…`, `Claude-Session:` and "Generated with …" footers). |
| `lint-staged.mjs` | `createLintStagedConfig({ eslint, prettier, code, data, extra })`; `code` and `data` override the file globs. |
| `husky/pre-commit`, `husky/commit-msg` | Hook bodies. The root `.husky/*` files are one-line wrappers around them. |
| `editorconfig` | Copied to `.editorconfig` by `sync --init`. |
| `vitest.mjs` | `sharedTestConfig({ include, exclude, coverageExclude })`, to merge with `mergeConfig`. |

Project-specific rules (closed commit scopes, workspace rules, framework overrides) stay in the consumer's thin files and never enter this repository.

## Configuration

`dev-toolkit.config.json` at the project root is optional:

```json
{
  "checks": ["lint", "format:check", "typecheck", "test", "build"],
  "skipMissing": true
}
```

| Key | Meaning |
| --- | --- |
| `checks` | Ordered list of npm script names that `validate` runs. |
| `skipMissing` | When `false`, `validate` fails before running anything if a listed script is not defined. |

The commands themselves are defined in the project's `package.json`. There is deliberately no `--changed` or per-workspace filter: use workspace-aware npm scripts.

## Continuous integration

Keep a required pull-request workflow in every repository. The vendored CLI runs from the checkout, so no extra checkout, token or secret is needed. A minimal pair of steps:

```yaml
- run: node .dev-toolkit/bin/dev-toolkit.js sync --check
- run: node .dev-toolkit/bin/dev-toolkit.js validate
```

Dependency installation, environment setup, migrations, compatibility matrices and deployment stay in the application's workflow. The full template, including the commit-message job, is in [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md).

## Agent rules

`presets/claude/rules.md` holds the code-quality rules a coding agent should follow in any project: which toolkit commands to run before declaring a task done, never weaken a rule to get green, commit conventions (no tool-attribution trailers), never edit `.dev-toolkit/`, open pull requests only when asked. It is vendored with the rest and loaded by one line in the project's `CLAUDE.md`:

```md
@.dev-toolkit/presets/claude/rules.md
```

`sync --init` creates `CLAUDE.md` with that line when the file does not exist and never edits an existing one; `doctor` reports a missing import. The rules state that the project's own rules win over them, and they stay generic: project invariants, scopes and framework notes belong in the project's `AGENTS.md`.

`sync --init` also creates the `validate` skill (`.claude/skills/validate/SKILL.md`) that runs `sync --check`, `validate` and `commits` and reports the result. Skills must live in the project's `.claude/` directory, so it is copied once and then owned by the project.

These rules guide the agent; they do not enforce anything. Enforcement stays in the hooks and in CI.

[templates/CLAUDE.md](templates/CLAUDE.md) remains as a longer, standalone example for projects that prefer to copy the text.

## Development

```bash
npm test
```

Tests use Node's built-in runner and temporary fixture projects, including real git repositories for `commits`; there is no third-party test dependency. CI runs them on Node 20, 22 and 24.

Repository layout:

| Path | Content |
| --- | --- |
| `bin/dev-toolkit.js` | The CLI, a single file with no dependencies. |
| `presets/` | Shared configuration, vendored as-is into consumers. |
| `presets/init/` | Templates for the thin root files created by `sync --init`. |
| `presets/claude/` | Shared agent rules and the `validate` skill. |
| `templates/` | CI and agent-instruction templates, copied by hand. |
| `docs/adr/` | Architecture decision records. |
| `test/` | Test suites. |

## Design boundaries

- No application dependency and no framework-specific assumption in the core.
- The consuming project owns its scripts, dependencies, tests and build.
- CI remains the authoritative merge gate.
- Compatibility matrices and deployment stay application-specific.
- The toolkit is updated deliberately: `sync`, reviewed as a commit.

## License

UNLICENSED. Private internal tooling.
