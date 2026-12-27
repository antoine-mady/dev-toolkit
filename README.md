# dev-toolkit

Single owner of code quality for the `antoine-mady` repositories: one validation runner, one set of shared lint, format, commit and hook presets, and one way to keep every repository in sync with them.

- **Validation runner**: runs each project's own checks (`lint`, `format:check`, `typecheck`, `test`, `build`) in a fixed order, the quick ones together.
- **Workspace runner**: runs a script in every workspace, dependencies first.
- **Shared presets**: Prettier, ESLint, commitlint, lint-staged, husky, editorconfig and Vitest, framework-agnostic and overridable.
- **Agent rules**: the development standards of the projects, as a [Claude Code plugin](#claude-code-plugin) installed once for every project, and as a file a project's `CLAUDE.md` can import.
- **Web skills**: a second [plugin](#web-stack-plugin) for AdonisJS, Inertia, PandaCSS, React, PostgreSQL and interface design.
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
- [Claude Code plugin](#claude-code-plugin)
- [Web stack plugin](#web-stack-plugin)
- [Agent rules in a project](#agent-rules-in-a-project)
- [Development](#development)
- [Design boundaries](#design-boundaries)

## Requirements

- Node.js 20 or newer. The CLI has no third-party runtime dependency.
- npm, and a `package.json` at the root of the consuming project with the scripts to run.
- The peer tooling of each preset you use (see `presets/peers.json`): the consumer installs it, `doctor` reports what is missing.

## Quick start

The toolkit is public, so a project installs it like any dependency, with no token:

```bash
npm i -D --allow-git=root github:antoine-mady/dev-toolkit#0.4.0   # pin a tag; npm 12 needs the flag this first time
npx dev-toolkit init                                 # creates the missing thin root files
npx dev-toolkit doctor                               # checks, missing peers and files, what is left to do
npm run prepare                                      # activates the git hooks (needs husky; `npm install` does it later)
npx dev-toolkit validate                             # the shared check order
```

`init` creates `eslint.config.mjs`, `prettier.config.mjs`, `commitlint.config.mjs`, `lint-staged.config.mjs`, `.editorconfig`, `.prettierignore`, `.npmrc`, `.nvmrc`, `.husky/*` (`pre-commit`, `commit-msg`, `pre-push`), `.claude/settings.json` (attribution off), `.claude/skills/validate/SKILL.md` and `CLAUDE.md`, each only when it does not already exist (under any extension, or as a key of `package.json`). It adds `"prepare": "husky || true"` to `package.json` when there is no `prepare` script. It never edits another existing file: it lists what they miss, and so does `doctor`. The root files import the presets from `@antoine-mady/dev-toolkit/presets/...`.

Then:

1. Add the peer tooling of the presets you use (see `presets/peers.json`; `doctor` lists what is missing).
2. Declare the project's closed commit scopes in `commitlint.config.mjs`.
3. Do what `init` lists as "to do": files that already existed (`CLAUDE.md`, `.npmrc`, `.claude/settings.json`, a `prepare` script) are yours to complete.
4. Add the CI steps from [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md).

Updating is a version bump of the tag in `package.json`, reviewed like any dependency change.

A project that cannot install from GitHub can still **vendor** the toolkit instead; see below.

## How it reaches a repository

Two modes, same presets and commands:

- **Dependency** (recommended): `npm i -D github:antoine-mady/dev-toolkit#<tag>`. Nothing is copied into the project. See [ADR 0002](docs/adr/0002-install-as-a-dependency.md).
- **Vendoring**: for a project that cannot install from GitHub. It is also how the toolkit worked while the repository was private ([ADR 0001](docs/adr/0001-credential-free-config-distribution.md)).

Vendoring works as follows. The toolkit is copied by **`sync`**. `sync` copies `bin/` and `presets/` into the consumer's `.dev-toolkit/` and records the toolkit version and a SHA-256 per file in `.dev-toolkit/lock.json`. Updating a consumer is an ordinary, reviewable commit, for example `chore(repo): sync dev-toolkit 0.1.0`.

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
| `validate [--dry-run]` | Runs the checks in order and stops at the first step that fails. The checks of a group run together and all report. Missing scripts are skipped unless `skipMissing` is `false`. |
| `run <script> [folder…] [--except <workspace>]… [--parallel]` | Runs an npm script in every workspace that defines it, dependencies first. `packages` or `apps/web` limits it to a folder, `--except` leaves one out. `--parallel` runs together those that do not depend on each other and prints each output in one block. |
| `commits --from <rev> [--to <rev>] [--trailers-only] [--json]` | Rejects tool-attribution trailers in the range, then runs the project's `commitlint --from --to`. One command for the CI commit check. |
| `branch [<name>]` | Checks the name of a branch, the current one by default: `<type>/<short-kebab-description>`. `branch --pre-push` reads the pushed refs that git gives the hook. |
| `description [--check]` | Reads a pull request description on standard input and writes it back without tool attribution. `--check` only reports it. |
| `init [--json]` | Dependency mode: creates the missing thin root files, adds the `prepare` script, and lists what is left to do. |
| `sync [--init] [--json]` | Vendoring mode: copies the CLI and presets into `.dev-toolkit/`, writes the lock and prunes files removed upstream. `--init` also creates missing thin root files. Runs from a toolkit checkout. |
| `sync --check [--json]` | Vendoring mode: verifies the vendored files against the lock. Safe to run in CI. In dependency mode it reports that there is nothing to check. |
| `doctor [--json]` | Lists configured checks, lock and drift status, missing peer packages, missing root files, and what keeps the setup from working (inactive git hooks, attribution not turned off…). Fails only on drift. |
| `--version` | Prints the toolkit version (from the lock when vendored). |

Default checks: `lint`, `format:check` and `typecheck` together, then `test`, then `build`.

`npm run <script> --workspaces` goes by directory order: a package is built before the one it needs. `run` reads the dependencies the workspaces declare, so the root scripts can be `"build": "dev-toolkit run build"`. It is not a task graph: no cache, and a `typecheck` that reads the `dist` of another workspace still needs a `build` first.

Exit codes: `0` success, `1` check failed or drift detected, `2` usage or configuration error. `validate` returns the exit code of the script that failed.

## Shared presets

Presets live in `presets/` and are vendored to `.dev-toolkit/presets/`. Each is framework-agnostic and overridable from the consumer's thin root file.

| Preset | Usage |
| --- | --- |
| `prettier.mjs` | No semicolons, single quotes, `es5` trailing commas, consistent quoted properties, 100 columns. `import base from './.dev-toolkit/presets/prettier.mjs'; export default { ...base, printWidth: 120 };` |
| `eslint.mjs` | `createEslintConfig({ typescript, ignores, tsconfigRootDir, rules, globals, overrides })`. ESM and TypeScript, no framework rules. `typescript` selects the typescript-eslint preset: `strict` (default), `recommended`, `recommended-type-checked` or `strict-type-checked`. `overrides` are flat-config entries appended last, so project rules win. Requires ESLint 9.22 or newer. |
| `commitlint.mjs` | `createCommitlintConfig({ scopes, scopeRequired, types, rules })`. Conventional Commits, a 72-character header, the project's closed scope list, and a rule rejecting tool attribution (`Co-Authored-By: Claude/Copilot/Cursor/…`, `Claude-Session:` and "Generated with …" footers). |
| `lint-staged.mjs` | `createLintStagedConfig({ eslint, prettier, code, data, extra })`; `code` and `data` override the file globs. Markdown is left out: it is wrapped by hand. |
| `husky/pre-commit`, `husky/commit-msg`, `husky/pre-push` | Hook bodies; `pre-push` checks the names of the pushed branches, then runs `validate`. The root `.husky/*` files are one-line wrappers around them. |
| `editorconfig` | Copied to `.editorconfig` by `sync --init`. |
| `vitest.mjs` | `sharedTestConfig({ include, exclude, coverageExclude })`, to merge with `mergeConfig`. |

Project-specific rules (closed commit scopes, workspace rules, framework overrides) stay in the consumer's thin files and never enter this repository.

## Configuration

`dev-toolkit.config.json` at the project root is optional:

```json
{
  "checks": [["lint", "format:check", "typecheck"], "test", "build"],
  "skipMissing": true
}
```

| Key | Meaning |
| --- | --- |
| `checks` | Ordered list of npm script names that `validate` runs. A nested list is a group, run at the same time: keep it for checks that do not write the same files (a `typecheck` that generates sources `lint` reads must come before it). |
| `skipMissing` | When `false`, `validate` fails before running anything if a listed script is not defined. |
| `branches.types` | The types a branch name can start with. By default those of Conventional Commits. Give the same list as commitlint when the project has its own. |
| `branches.allow` | The names accepted as they are; `*` at the end stands for any ending. It replaces the default: `main`, `master`, `dev`, `develop`, `dependabot/*`, `renovate/*`. The `claude/…` name a cloud session is given is refused: the session renames its branch before its first push. |

The commands themselves are defined in the project's `package.json`. There is deliberately no `--changed` filter.

## Continuous integration

Keep a required pull-request workflow in every repository. The vendored CLI runs from the checkout, so no extra checkout, token or secret is needed. A minimal pair of steps:

```yaml
- run: node .dev-toolkit/bin/dev-toolkit.js sync --check
- run: node .dev-toolkit/bin/dev-toolkit.js validate
```

Dependency installation, environment setup, migrations, compatibility matrices and deployment stay in the application's workflow. The full template, including the commit-message job, is in [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md).

A hook can be bypassed, and the platform that opens a pull request for an agent signs its description. [templates/pr-hygiene.yml](templates/pr-hygiene.yml), copied to `.github/workflows/`, checks the name of the branch on GitHub and removes that signature. It works in a project that installs nothing on GitHub.

## Claude Code plugin

`presets/claude/` is a Claude Code plugin. Installed once at user level, it applies the standards in every project, including those that do not use the toolkit yet:

| Part | Role |
| --- | --- |
| `rules.md` | The core rules: language, code, validation, commits, no tool attribution. |
| `hooks/hooks.json` | Adds `rules.md` to the context of every session, so the rules do not depend on Claude choosing to load a skill. |
| `hooks/prepare-session.sh` | Cloud sessions only: puts the Node of `.nvmrc` first on the `PATH` and runs `npm ci`, so that the git hooks exist before the first commit. Only in the owner's repositories. With several repositories, it names those that are not installed. |
| `skills/dev-standards` | The detail, loaded when there is code to write or review: TypeScript, tests, web applications, new projects. |
| `skills/share-rule` | When a rule added to a project holds for the others, suggests it for dev-toolkit, and adds it once the owner agrees. Also adds a new skill. |
| `skills/validate` | Runs the project's checks and reports the result. |

On a computer, for all projects:

```bash
claude plugin install dev-toolkit --marketplace antoine-mady/dev-toolkit
```

To update after a release:

```bash
claude plugin marketplace update antoine-mady
```

```bash
claude plugin update dev-toolkit@antoine-mady
```

Cloud sessions (claude.ai/code) do not read what is installed on a computer: the plugin has to be saved to the claude.ai account. Ask Claude, in a session that has this repository, to save `presets/claude` to your account, and again after each release.

The rules of a project always win over these. To change a standard, edit it here, bump the version in `package.json` **and** in both `plugin.json` (a test keeps them equal; an unchanged version is not seen as an update), then [release](#releasing). The reasoning is in [ADR 0003](docs/adr/0003-standards-as-a-claude-code-plugin.md).

## Web stack plugin

`plugins/web-stack/` is a second plugin, so that it can be turned off without losing the standards. Claude loads a skill when the task calls for it.

| Skill | Covers | Origin |
| --- | --- | --- |
| `adonisjs` | AdonisJS 7: requests, Lucid (SQLite and PostgreSQL), Inertia 2 and 3, Japa, Transmit, jobs, and the traps met in real projects | here |
| `pandacss` | PandaCSS 1 and 2: static extraction, recipes, overrides, upgrade | here |
| `react-best-practices`, `composition-patterns` | React performance and component design | Vercel |
| `web-design-guidelines` | Review of an interface: accessibility, forms, focus, motion | Vercel |
| `supabase-postgres-best-practices` | PostgreSQL: indexes, locks, schema, plans | Supabase |
| `design` | Where visual work starts: which design skill to load, what the project decides over it, how to check the result | here |
| `taste` | Landing pages, portfolios and showcase sites that do not look generated (version 1.9) | Leonxlnx |
| `interface-design` | Dashboards, admin screens and tools | Damola Akinleye |
| `emil-design-eng`, `animate`, `review-animations`, `find-animation-opportunities` | Movement and the feel of controls | Emil Kowalski |
| `break-ui` | An interface under the worst realistic data | Emil Kowalski |
| `frontend-design` | Visual direction of a small new interface | Anthropic |

```bash
claude plugin install web-stack --marketplace antoine-mady/dev-toolkit
```

The third-party skills are unchanged copies ([NOTICE.md](plugins/web-stack/NOTICE.md)), pinned to a commit in `plugins/web-stack/sources.json`. To update one, change its commit, run `node scripts/import-skills.mjs <skill>` and read the diff: it is text Claude will follow. The reasoning is in [ADR 0004](docs/adr/0004-web-skills-as-a-second-plugin.md).

## Agent rules in a project

A project can also import `rules.md` from its `CLAUDE.md`, for the people and sessions that do not have the plugin:

```md
@node_modules/@antoine-mady/dev-toolkit/presets/claude/rules.md
```

`init` creates `CLAUDE.md` with that line when the file does not exist and never edits an existing one; `doctor` reports a missing import. (Vendored projects: `sync --init`, and `@.dev-toolkit/presets/claude/rules.md`.) The rules stay generic: invariants, scopes and framework notes belong in the project's `AGENTS.md`.

`init` also copies the `validate` skill to `.claude/skills/validate/SKILL.md`; the project owns that copy.

These rules guide the agent; they do not enforce anything. Enforcement stays in the hooks and in CI.

[templates/CLAUDE.md](templates/CLAUDE.md) remains as a longer, standalone example for projects that prefer to copy the text.

## Development

```bash
npm test
```

Tests use Node's built-in runner and temporary fixture projects, including real git repositories for `commits`; there is no third-party test dependency. CI runs them on Node 20, 22 and 24.

### Releasing

1. Bump the version in `package.json`, `presets/claude/.claude-plugin/plugin.json` and `plugins/web-stack/.claude-plugin/plugin.json`, and merge.
2. On GitHub, Actions › release › Run workflow, on `main`. It runs the tests, creates the tag and publishes the release; it refuses a version that already has a tag.
3. Save both plugins to the claude.ai account again.

Repository layout:

| Path | Content |
| --- | --- |
| `bin/` | The CLI, with no dependencies. |
| `presets/` | Shared configuration, vendored as-is into consumers. |
| `presets/init/` | Templates for the thin root files created by `init` and `sync --init`. |
| `presets/claude/` | The Claude Code plugin: core rules, session hook, `dev-standards`, `share-rule` and `validate` skills. |
| `plugins/web-stack/` | The web stack plugin. Not shipped to the projects. |
| `scripts/` | The repository's own scripts: import of the third-party skills. |
| `.claude-plugin/marketplace.json` | Makes this repository a plugin marketplace. |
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
