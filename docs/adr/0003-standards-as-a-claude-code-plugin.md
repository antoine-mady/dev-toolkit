# ADR 0003 — Development standards as a Claude Code plugin

Status: accepted · Version introduced: 0.2.0

## Context

The conventions of the projects (language, style, commits, tests, documentation) were written again in each
repository's `AGENTS.md`, and the shared `rules.md` only reached the projects that install the toolkit and only after
`npm ci`. A new project, or one that does not use the toolkit, started with nothing. The owner wants them followed in
every project, without setting each one up.

## Decision

`presets/claude/` is a Claude Code plugin, and the repository is its marketplace:

- the core rules (`rules.md`) are printed by a `SessionStart` hook, so they are in every session's context;
- the detail is a skill, `dev-standards`, loaded when there is code to write or review;
- the plugin root is the presets folder, so the file a project imports and the file the plugin loads are the same;
- a project's own rules win over the plugin's.

## Alternatives rejected

- **A skill alone**: Claude loads a skill when it judges it relevant. A rule that contradicts a default behaviour, such
  as tool attribution in commits, cannot depend on that.
- **Everything in the hook**: the whole text would weigh on every session, and a hook's output is cut at 10,000
  characters.
- **A file in `~/.claude/`** (`CLAUDE.md` or `rules/`): it is not versioned, and cloud sessions do not read it.

## Consequences

- Installed per user: once on each computer, and once on the claude.ai account for cloud sessions. Each is updated on its
  own.
- `rules.md` must stay short and generic. A test holds its size under the limit of a hook's output.
- A project that also imports `rules.md` has it twice in context, possibly at two versions. It is accepted: the file is
  short, and the import serves those who do not have the plugin.
- The rules hold for the owner's projects only, and the text says so: the plugin is active everywhere, including in
  someone else's repository.
- The repository is public: no project name, private rule or secret goes in the plugin.
