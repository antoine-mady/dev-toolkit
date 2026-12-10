# @antoine-mady/dev-toolkit

A small shared CLI for running each project's own development checks in a predictable order.

The toolkit is the **single owner of code quality**: it orchestrates validation and ships the shared Prettier, ESLint, commitlint, hook, editorconfig, and Vitest presets. Dependencies, scripts, tests, builds, and application-specific rules stay in the consuming repository.

## Requirements

- Node.js 20 or newer (the CLI has no third-party runtime dependency)
- npm
- A project-root `package.json` with the scripts you want to run

## Integration without credentials

The toolkit is the single owner of code-quality tooling. It reaches consumers by **vendoring**: `dev-toolkit sync` copies the CLI and the shared presets into `.dev-toolkit/` of each consumer and records version and hashes in `.dev-toolkit/lock.json`. No PAT, Actions secret, submodule, private registry, or private checkout is involved. See [ADR 0001](docs/adr/0001-credential-free-config-distribution.md) for the decision and the alternatives that were rejected.

From the root of the consuming project, with this repository checked out next to it:

```bash
node ../dev-toolkit/bin/dev-toolkit.js sync --init   # first time: vendor + create missing thin root files
node ../dev-toolkit/bin/dev-toolkit.js sync          # later: update vendored files and lock
```

Then everything else runs from the vendored copy:

```bash
node .dev-toolkit/bin/dev-toolkit.js doctor
node .dev-toolkit/bin/dev-toolkit.js validate
node .dev-toolkit/bin/dev-toolkit.js sync --check    # CI: fail on drift
node .dev-toolkit/bin/dev-toolkit.js commits --from origin/main --to HEAD
```

Never edit files under `.dev-toolkit/`; customise through the thin root files below.

## Commands

| Command | Purpose |
| --- | --- |
| `validate [--dry-run]` | Runs each available npm script sequentially (default `lint`, `format:check`, `typecheck`, `test`, `build`), stopping at the first failure. Missing scripts are skipped unless `skipMissing: false`. |
| `commits --from <rev> [--to <rev>] [--trailers-only] [--json]` | Rejects tool-attribution trailers in the range, then runs the consumer's `commitlint --from --to`. One command for the CI `commits` job. |
| `sync [--init] [--json]` | Run from a toolkit checkout. Vendors CLI + presets, writes the lock, prunes removed files. `--init` creates missing thin root files, never overwriting. |
| `sync --check [--json]` | Works from the vendored copy. Fails on modified, missing, or unmanaged vendored files (and `outdated` when run from a checkout). |
| `doctor [--json]` | Lists configured checks, lock/drift status, missing peer packages, and missing thin root files. Fails only on drift. |
| `--version` | Prints the toolkit version (from the lock when vendored). |

Exit codes: `0` ok, `1` check failed or drift, `2` usage/configuration error. `validate` passes through the failing script's exit code.

## Shared presets

All presets live in `presets/` (vendored to `.dev-toolkit/presets/`), are framework-agnostic, and are overridable. Peer tooling is installed by the consumer (`presets/peers.json`; `doctor` reports what is missing).

| Preset | Usage |
| --- | --- |
| `prettier.mjs` | `import base from './.dev-toolkit/presets/prettier.mjs'; export default { ...base, printWidth: 120 };` |
| `eslint.mjs` | `createEslintConfig({ typescript, ignores, tsconfigRootDir, rules, globals, overrides })` — ESM + TypeScript, no framework rules. `typescript` selects the typescript-eslint preset (`strict` by default; `recommended`, `recommended-type-checked`, `strict-type-checked`), so a consumer adopts the strictness it already passes, visibly. `overrides` are flat-config entries appended last, so project rules win. Needs ESLint ≥ 9.22. |
| `commitlint.mjs` | `createCommitlintConfig({ scopes: [...], scopeRequired, types, rules })` — conventional commits, the consumer's closed scope list, and a rule rejecting tool attribution (`Co-Authored-By: Claude/Copilot/Cursor/…`, `Claude-Session:`, "Generated with …" footers). |
| `lint-staged.mjs` | `createLintStagedConfig({ eslint, prettier, code, data, extra })` (glob overrides) |
| `husky/pre-commit`, `husky/commit-msg` | Hook bodies; the root `.husky/*` files are one-liners that call them. |
| `editorconfig` | Copied to `.editorconfig` by `sync --init`. |
| `vitest.mjs` | `sharedTestConfig({ include, exclude, coverageExclude })`; merge with `mergeConfig`. |

Add `.dev-toolkit` to `.prettierignore`; the ESLint preset already ignores it.

Project-specific rules (closed commit scopes, workspace rules, framework overrides) stay in the consumer's thin files, never in this repository.

## Configuration

Create `dev-toolkit.config.json` in the project root if the defaults do not fit:

```json
{
  "checks": ["lint", "format:check", "typecheck", "test", "build"],
  "skipMissing": true
}
```

- `checks`: ordered list of npm script names to run.
- `skipMissing`: when `false`, validation fails before running anything if a configured script is absent.

The configuration is intentionally small. Define the actual commands in the project's `package.json`. `validate --changed` and per-workspace filtering are intentionally not provided; use workspace-aware npm scripts.

## GitHub Actions

Keep a required PR workflow in every application repository. The vendored CLI runs locally from the checkout, so no additional checkout, token, or secret is needed.

Keep dependency installation, environment setup, database migrations, compatibility matrices, and deployment in the application workflow.

## Claude Code

Copy or adapt [templates/CLAUDE.md](templates/CLAUDE.md) into the consuming project's instructions. Claude Code should run focused tests for changed behavior and the shared validation command when appropriate, then report exactly what ran.

## Development

```bash
npm test
```

The test suite uses Node's built-in test runner and temporary fixture projects; no third-party test dependency is required.

## Design boundaries

- No app dependencies or framework-specific runtime assumptions.
- The consuming project owns its scripts, dependencies, tests, and build.
- CI remains the authoritative merge gate.
- Compatibility matrices and deployment workflows remain application-specific.
- Pin and synchronize the shared CLI and presets intentionally (`sync`, reviewed as a commit).

## License

UNLICENSED — private internal tooling.
