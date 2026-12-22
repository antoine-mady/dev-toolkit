# New project or workspace

## Foundations

- Node 24 or newer (`engines`, `.nvmrc`), `engine-strict=true` in `.npmrc`, npm, ESM, TypeScript strict.
- npm workspaces (`apps/*`, `packages/*`) once there is more than one piece. Create a workspace when its work starts, not before.
- A framework-free package for the domain's logic, an application that uses it.
- Default stack for a web application: see [web-app.md](web-app.md). Propose another one only with a reason, and record it in an ADR.

## Quality tooling

1. `.npmrc`: add `allow-git=root` (npm 12 refuses git dependencies otherwise).
2. `npm i -D github:antoine-mady/dev-toolkit#<latest tag>`, then the peer tooling `npx dev-toolkit doctor` lists.
3. `npx dev-toolkit init` creates the thin root files. Adapt them:
   - `prettier.config.mjs`: `{ ...base, semi: false, trailingComma: 'es5', quoteProps: 'consistent' }`, the house style the preset's defaults do not carry;
   - `commitlint.config.mjs`: the closed scope list (one per workspace, plus `repo` and `deps`) and `'header-max-length': [2, 'always', 72]`;
   - `eslint.config.mjs`: the generated folders in `ignores`.
4. Define the scripts `lint`, `format:check`, `typecheck`, `test` and `build` at the root; they are what `validate` runs.
5. Decide where the whole validation runs (a `pre-push` hook, CI, or both) and write it in `AGENTS.md`.
6. Turn off the platform's attribution in `.claude/settings.json`:
   `{ "attribution": { "commit": "", "pr": "", "sessionUrl": false } }`

## Agent instructions

- `AGENTS.md` holds what an agent needs: what the project is, layout, invariants, conventions, commands, known pitfalls. Write only what is particular to the project; do not copy these standards into it.
- `CLAUDE.md` only imports: `@AGENTS.md` and `@node_modules/@antoine-mady/dev-toolkit/presets/claude/rules.md`.
- First ADR: the architecture chosen, and why.
