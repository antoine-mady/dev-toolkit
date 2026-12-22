---
name: adonisjs
description: Build and debug AdonisJS 7 applications - routes, controllers, VineJS validation, exceptions, Lucid models, migrations and transactions (SQLite, PostgreSQL), Inertia with React, sessions and flash messages, Transmit, queues, Japa tests. Use it when a project depends on `@adonisjs/core`, for a new page, endpoint, table, job or test, and for a symptom such as a query that never returns, a form error that does not show, a 409 in a test, or a date that never matches.
---

# AdonisJS 7

AdonisJS 7 differs from what most examples show (they are for v6). Check before writing:

1. **The versions of the project**: `package.json`. Two applications of the same owner can be on Inertia 2 and Inertia 3, or on two majors of `@adonisjs/inertia`.
2. **An existing example in the project**: copy the shape of a neighbouring controller, model or test.
3. **The installed types**, when an API is in doubt: `node_modules/@adonisjs/<package>/build/**/*.d.ts`. They are never out of date.
4. **The documentation**: `https://docs.adonisjs.com/llms.txt` lists every page as Markdown; `https://docs.adonisjs.com/v6-to-v7.md` lists what changed.

| Task | Read |
| --- | --- |
| Table, model, query, transaction, dates | [references/lucid.md](references/lucid.md) |
| Page, props, form, navigation, shared data | [references/inertia.md](references/inertia.md) |
| Test | [references/testing.md](references/testing.md) |
| Live updates, jobs, scheduled tasks | [references/background.md](references/background.md) |

## A request, end to end

```ts
// start/routes.ts: controllers are imported lazily, literal paths come before parameters
const ReportsController = () => import('#controllers/reports_controller')
router.get('/reports', [ReportsController, 'index'])
router.post('/reports', [ReportsController, 'store']).use(throttleReports)
```

```ts
// app/validators/report.ts: compiled once, at module level
export const reportValidator = vine.create({
  title: vine.string().trim().minLength(2).maxLength(120),
  comment: vine.string().trim().maxLength(500).optional(),
})
```

```ts
// app/controllers/reports_controller.ts: validate, call a service, answer
export default class ReportsController {
  async store({ request, response, auth }: HttpContext) {
    const data = await request.validateUsing(reportValidator)
    await new ReportService(auth.getUserOrFail()).create(data)
    return response.redirect().back()
  }
}
```

- `request.validateUsing` throws; the exception handler answers: 422 with `{ errors }` for JSON, a redirect back with the messages for a page. Do not catch it.
- `firstOrFail`, `findOrFail` throw `E_ROW_NOT_FOUND`, answered 404. Scope the query to what the user may see, then let it throw.
- A business refusal is a class with its status and code, not a hand-written response in each controller:

```ts
export default class PlaceTakenException extends Exception {
  static status = 422
  static code = 'E_PLACE_TAKEN'
}
```

- What a page or an API receives is built explicitly: a transformer (`BaseTransformer`, `@adonisjs/core/transformers`) or a presenter function, as the project does. Never a model: a column added later would be sent too.
- An environment variable is declared in `start/env.ts` (and `.env.example`) and read with `env.get`, never `process.env`.

## Traps

| Symptom | Cause and fix |
| --- | --- |
| A form error is flashed and never shows | `session.flashErrors` fills `errorsBag`, which Inertia does not read. Use `session.flashInputErrors({ field: message })`. |
| 403 on a POST outside a form | CSRF (`@adonisjs/shield`). Send the `X-XSRF-TOKEN` header from the cookie; exempt only what authenticates itself otherwise (a signed webhook). |
| A route with a parameter catches `/items/new` | Order: declare the literal path first. |
| `A route with name "…" already exists` at boot | v7 names the routes of a controller by itself, and two lead to the same method. Name one of them with `.as()`. |
| Code from an old example does not exist | Renamed in v7: `router.makeUrl` → `urlFor` (`@adonisjs/core/services/url_builder`), `Request`/`Response` → `HttpRequest`/`HttpResponse`, flash key `errors` → `inputErrorsBag`, `ts-node-maintained` → `@poppinss/ts-exec`. |
| A generated file is wrong or missing | `.adonisjs/` comes from `node ace serve`, `build` or `test`; `database/schema.ts` from `node ace migration:run`. Run the command, never edit the file. |
| It works in development, not in the build | A file that is not TypeScript is only in `build/` when `metaFiles` in `adonisrc.ts` lists it (translations, views). |
