# @antoine-mady/dev-toolkit

Shared development conventions and validation commands for Antoine Mady's projects.

> Initial scaffold. The toolkit deliberately orchestrates each repository's own scripts: application-specific tests and build commands remain owned by the application.

## Install

This repository is private. Consumers need GitHub access and Git credentials available in their environment:

```bash
npm install --save-dev github:antoine-mady/dev-toolkit#v0.1.0
```

For reproducible installs, pin a release tag (or commit SHA). Configure Git authentication in Claude Code's cloud environment and GitHub Actions before installing this dependency.

## Commands

- `dev-toolkit validate`: run available project checks in order: `lint`, `format:check`, `typecheck`, `test`, `build`.
- `dev-toolkit doctor`: report which scripts are available.

The validator does not invent missing scripts, and does not replace GitHub Actions branch protection or PR checks.

## Configuration

Optional `dev-toolkit.config.json`:

```json
{
  "checks": ["lint", "format:check", "typecheck", "test", "build"],
  "skipMissing": true
}
```

Each project should define the scripts it supports in its own package.json. See `templates/CLAUDE.md` for Claude Code instructions.

## Design principles

- No framework-specific assumptions in the core CLI.
- Project tests, dependencies, and build scripts remain project-owned.
- Local/cloud validation complements, but does not replace, CI on pull requests.
- Pin versions; adopt upgrades intentionally.

## Development

```bash
npm test
npm link
```

## License

UNLICENSED — private internal tooling.
