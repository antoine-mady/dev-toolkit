# Code

## Style

- Prettier owns formatting: no semicolons, single quotes, 100 columns, `es5` trailing commas, consistent quoted properties, 2 spaces. ESLint carries no stylistic rule. Never format by hand against them.
- One ESLint and one Prettier configuration for the whole repository, at the root.
- Generated output (`dist/`, `build/`, `.adonisjs/`, `styled-system/`, `database/schema.ts`) is neither linted, nor formatted, nor edited by hand. Markdown is wrapped by hand where the project excludes it from Prettier.

## TypeScript

- `strict`, plus `noUncheckedIndexedAccess` in new projects. `import type` for types. `===`, except `== null`.
- Import through the project's aliases (`#services/*`, `~/components/*`), not through long relative paths.
- A type shared by two workspaces lives in one package and is imported from there. A copied type is how two sides drift apart.
- Prefer a lookup table to a long `switch`, and a small named function to a long one. As an order of magnitude: under 60 lines for a server function, under 150 for a React component.
- Do not repeat a block: extract it once it is really the same thing, not because two pieces look alike.

## Structure

- Pure logic (rules, computations, state machines) is separated from the framework, in a package or in plain functions. It takes the clock and the random generator as parameters, and returns codes or keys rather than sentences.
- Validate what comes from outside at the boundary, once; inside, trust the types.
- External services sit behind an interface with a fake for the tests, and the application still starts when one is not configured.
- Handle an error where something useful can be done with it. Never swallow one silently.

## Tests

- Vitest for pure logic, Japa for an AdonisJS application, Playwright for what only a browser shows.
- Test the behaviour, including the refusals: wrong user, missing permission, invalid input, concurrent action. A test that cannot fail proves nothing: for a bug fix, see it fail first.
- No real network, no real clock, no dependency between tests. A flaky test is a bug to fix, not to retry.

## Dependencies

- Add one only when it earns its place; check that it is maintained and what it installs. Look at its current documentation rather than relying on memory.
- Commit the lockfile. An exact pin or a version held back has its reason written next to it or under "Known pitfalls".
- npm 11 and later do not run install scripts that are not allow-listed: a native dependency (such as `better-sqlite3`) must be allowed explicitly, or it is silently never built.
- `npm run <script> --workspaces` follows the directory order, not the dependency order. Use the root script of the project, or `-w <name>`.
