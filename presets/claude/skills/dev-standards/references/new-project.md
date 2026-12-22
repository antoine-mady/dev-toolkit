# New project or workspace

## Foundations

- Node 24 or newer (`engines`, `.nvmrc`), `engine-strict=true` in `.npmrc`, npm, ESM, TypeScript strict.
- npm workspaces (`apps/*`, `packages/*`) once there is more than one piece. Create a workspace when its work starts, not before.
- A framework-free package for the domain's logic, an application that uses it.
- Default stack for a web application: see [web-app.md](web-app.md). Propose another one only with a reason, and record it in an ADR.

## Quality tooling

1. `npm i -D --allow-git=root github:antoine-mady/dev-toolkit#<latest tag>` (npm 12 refuses git dependencies without the flag; `init` then writes it in `.npmrc`).
2. `npx dev-toolkit init` creates the thin root files, the git hooks and the Claude settings, in the house style, and lists what is left to do. Do it, then install the peer tooling `npx dev-toolkit doctor` lists.
3. Adapt the files to the project: the closed scope list in `commitlint.config.mjs` (one per workspace, plus `repo` and `deps`), the generated folders in `eslint.config.mjs` and `.prettierignore`.
4. Define the scripts `lint`, `format:check`, `typecheck`, `test` and `build` at the root; they are what `validate`, and so the `pre-push` hook, runs. With workspaces, `dev-toolkit run <script>` runs one in each, dependencies first.
5. Run `npm run prepare`, then `npx dev-toolkit doctor` again: nothing should be left.
6. If CI also runs the validation, write in `AGENTS.md` which of the two is the reference.

## Agent instructions

- `AGENTS.md` holds what an agent needs: what the project is, layout, invariants, conventions, commands, known pitfalls. Write only what is particular to the project; do not copy these standards into it.
- `CLAUDE.md` only imports: `@AGENTS.md` and `@node_modules/@antoine-mady/dev-toolkit/presets/claude/rules.md`.
- First ADR: the architecture chosen, and why.
