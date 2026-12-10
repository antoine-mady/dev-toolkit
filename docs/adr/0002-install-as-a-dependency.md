# ADR 0002 — Install the toolkit as a dependency

Status: accepted · Supersedes the default of ADR 0001 · Version introduced: 0.1.0

## Context

ADR 0001 chose vendoring because the repository was private and the owner ruled out cross-repository credentials. The
repository is now public, so a consumer can install it without any token. Vendoring copies the CLI and presets into every
consumer, which adds noise to diffs and leaves toolkit code inside projects it does not belong to.

## Decision

The default is `npm i -D github:antoine-mady/dev-toolkit#<tag>`:

- the package exposes the CLI (`bin`) and the presets (`exports: ./presets/*`); peer tooling is declared as optional
  `peerDependencies` and installed by the consumer;
- `dev-toolkit init` creates the thin root files, importing `@antoine-mady/dev-toolkit/presets/...`;
- the version is the tag in `package.json`, pinned by the lockfile; updating is an ordinary dependency bump;
- there is nothing to drift, so `sync --check` is a no-op in this mode and the CI step is dropped.

Vendoring (`sync`, `sync --check`) stays supported for a project that cannot install from GitHub.

## Consequences

- A consumer that was vendoring removes `.dev-toolkit/`, adds the dependency, and changes the import specifiers of its
  thin files from `./.dev-toolkit/presets/` to `@antoine-mady/dev-toolkit/presets/`.
- Releases are tags. A moving branch must not be used as a version.
- The agent-rules import points into `node_modules` (`@node_modules/@antoine-mady/dev-toolkit/presets/claude/rules.md`),
  so it only resolves after `npm ci`; a session that has not installed dependencies does not see the shared rules.
- The repository is public: it must stay free of project-specific rules and secrets.
