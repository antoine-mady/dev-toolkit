# @antoine-mady/dev-toolkit

A small shared CLI for running each project's own development checks in a predictable order.

The toolkit is an **orchestrator**, not a framework or a replacement for project tooling. ESLint, Prettier, TypeScript, tests, builds, dependencies, and application-specific configuration stay in the consuming repository.

## Requirements

- Node.js 20 or newer
- npm
- A project-root `package.json` with the scripts you want to run

## Install

This repository is private. The environment installing it must have read access to `antoine-mady/dev-toolkit`.

```bash
npm install --save-dev github:antoine-mady/dev-toolkit#<tag-or-commit-sha>
```

Use a release tag or immutable commit SHA for reproducible installs. Do not depend on the moving `main` branch in production CI.

For GitHub Actions consumers, the recommended integration is a source checkout into `.dev-toolkit` followed by `node .dev-toolkit/bin/dev-toolkit.js validate`. This avoids adding a Git dependency or changing the application's lockfile. See [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md). The workflow still needs a read-only `DEV_TOOLKIT_READ_TOKEN` secret because this repository is private.

For GitHub Actions, create a read-only token (or GitHub App installation token) that can read this repository, make it available as a secret, and configure Git's HTTPS authentication before `npm ci`. The token must never be committed. A workflow's default `GITHUB_TOKEN` does not automatically grant access to another private repository.

Claude Code's cloud environment needs equivalent GitHub read access before installing the dependency. The exact secret/authentication setup depends on that environment; the toolkit does not configure credentials.

## Commands

Run from the root of the consuming project:

```bash
npx dev-toolkit doctor
npx dev-toolkit validate
npx dev-toolkit validate --dry-run
```

- `doctor` lists configured checks and indicates which project scripts exist.
- `validate` runs each available script sequentially, stopping at the first failure.
- `validate --dry-run` shows the commands without executing them.

The default order is:

1. `lint`
2. `format:check`
3. `typecheck`
4. `test`
5. `build`

Missing scripts are skipped by default. A failed command returns a non-zero exit code.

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

The configuration is intentionally small. Define the actual commands in the project's `package.json`; do not duplicate lint/test configuration in this repository.

## GitHub Actions

Keep a required PR workflow in every application repository. The toolkit can reduce duplicated command definitions, but it does not replace CI, branch protection, secrets, deployment gates, or compatibility tests.

See [templates/GITHUB_ACTIONS.md](templates/GITHUB_ACTIONS.md) for a minimal consumer workflow pattern.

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
- Pin versions and upgrade intentionally.

## License

UNLICENSED — private internal tooling.
