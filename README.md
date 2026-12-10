# @antoine-mady/dev-toolkit

A small shared CLI for running each project's own development checks in a predictable order.

The toolkit is an **orchestrator**, not a framework or a replacement for project tooling. ESLint, Prettier, TypeScript, tests, builds, dependencies, and application-specific configuration stay in the consuming repository.

## Requirements

- Node.js 20 or newer
- npm
- A project-root `package.json` with the scripts you want to run

## Integration without credentials

The recommended integration is to keep this repository as the source of truth and vendor the small CLI file into each consumer repository at `.dev-toolkit/bin/dev-toolkit.js`. This lets GitHub Actions and cloud coding sessions use the same runner without cross-repository access, personal access tokens, or Actions secrets.

When the CLI changes, update it here, run the tests, then sync the tested `bin/dev-toolkit.js` into each consumer repository. Each project keeps its own `dev-toolkit.config.json`.

Run from the root of the consuming project:

```bash
node .dev-toolkit/bin/dev-toolkit.js doctor
node .dev-toolkit/bin/dev-toolkit.js validate
node .dev-toolkit/bin/dev-toolkit.js validate --dry-run
```

A direct Git dependency install is still possible in environments that already have read access to this private repository, but it is not required for CI or cloud-agent workflows.

## Commands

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
- Pin and synchronize the shared CLI intentionally.

## License

UNLICENSED — private internal tooling.
