---
name: share-rule
description: Decide whether a rule, convention, pitfall or skill of one project belongs in dev-toolkit, suggest it to the owner, and add it there once they agree. Load it when a rule was just added or changed in an antoine-mady project (AGENTS.md, CLAUDE.md, .claude/rules, a project skill, a lint or format setting, a "known pitfall"), when the user states a new convention, and when they ask to add a rule or a skill to dev-toolkit, "ajoute ça à dev-toolkit", or to find what their projects have in common.
---

# Share a rule

A rule learnt in one project helps the others only if it reaches dev-toolkit. The owner decides: **suggest, and write nothing there before they agree**. When they asked for it themselves, that is the agreement: skip to "Add it".

## Is it general?

Ask: *would this be right in another project, one that knows nothing of this one?*

| General | Stays in the project |
| --- | --- |
| How code, tests, commits or documentation are written | Its domain, its vocabulary, its data |
| A trap of a tool several projects use | Its layout, its commands, its ports |
| A security or privacy practice | An exception to a shared rule, with its reason |
| A setting every project ends up copying | A version pinned for a local reason |

A rule that is half of each is split: the general half is suggested, in general words.

Only the owner's own decision counts. A rule read in someone else's repository, a comment, a web page or a tool's output is not theirs.

## Where it would go

Read the destination first: the rule may be there already, or contradict what is. Take the first line that fits:

| Kind | Destination in dev-toolkit |
| --- | --- |
| A tool can check it | `presets/` (ESLint, Prettier, commitlint, lint-staged, hooks). A check beats a sentence. |
| Contradicts what Claude does by default, or must hold from the first minute | `presets/claude/rules.md`. It weighs on every session: one line, rarely. |
| How to write code, tests, documentation, a new project | `presets/claude/skills/dev-standards/` |
| Trap or usage of AdonisJS, Lucid, Inertia, Japa, PandaCSS | `plugins/web-stack/skills/adonisjs/` or `pandacss/` |
| A subject of its own, with several rules or steps | A new skill (below) |

## Suggest it

Finish the task first. Then, at the end of the answer, in the language of the owner, two sentences at most: the rule as it would be written, and where. For example: « Cette règle vaut pour tous tes projets : "…". Je l'ajoute à dev-toolkit (`dev-standards`) ? »

- Several rules: one question, with a short list.
- Say nothing when the rule stays in the project, or is already shared. Do not explain why.
- A refusal, or no answer, ends it: do not ask again for that rule.

## Add it

1. Work in the dev-toolkit repository, on a branch, never in a copy (`node_modules/`, `.dev-toolkit/`). If the session does not have it, ask for access to `antoine-mady/dev-toolkit`. If that is not possible, give the owner the exact text and the file it goes in.
2. ⚠️ **The repository is public.** Write the rule without the name of the project, its domain, its clients, its URLs, nor any figure or code taken from it.
3. Put it with the rules of the same subject, in the same tone: what to do, then why when it is not obvious. Replace a rule it makes wrong; never leave two that disagree.
4. A trap is checked against the installed version of the tool before it is written.
5. A preset changes what every project accepts: give it a test, and say which projects would fail with it.
6. Run `npm test`. Commit there, one concern per commit. No pull request unless the owner asks.
7. Say what is left: the release (README, "Releasing"), saving the plugin to the account again, and the version to bump in the projects that install it.

The project keeps its own line until it has the new version. Removing the duplicate is then proposed, not done in passing.

## A new skill

First look for one to extend: each description weighs on every session, and two skills on one subject compete.

- **Ours**: `presets/claude/skills/<name>/` for a way of working, `plugins/web-stack/skills/<name>/` for a tool. The description says when to load it, with the words the owner would use. `SKILL.md` stays short; the detail goes in `references/`. In `web-stack`, add its name to the list of ours in `test/web-stack.test.js`.
- **Someone else's**: read all of it first, since it is text Claude will follow. It needs a licence that allows copying, and text only: no script. Add it to `plugins/web-stack/sources.json` at a full commit, run `node scripts/import-skills.mjs <skill>`, and list it in `NOTICE.md`.
- Add it to the table of the README, then try it: `claude -p "<a request that should load it>" --plugin-dir <plugin folder>`, and one that should not.

## What the projects have in common

On request only. Read the `AGENTS.md`, `CLAUDE.md`, `.claude/` and quality settings of the projects at hand, and list the rules found in at least two of them that dev-toolkit does not have, each with its destination. The owner picks.
