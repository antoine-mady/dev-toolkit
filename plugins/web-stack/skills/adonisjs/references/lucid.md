# Lucid

## Models and migrations

- `node ace make:migration <name>`, `node ace migration:run`, then commit the regenerated `database/schema.ts` as it comes. The model extends the generated class and adds relations and getters, nothing else:

```ts
export default class Report extends ReportSchema {
  @belongsTo(() => User)
  declare author: BelongsTo<typeof User>
}
```

- Migrations run sorted by file name. A migration that has run elsewhere is never edited: write a new one.
- Put the invariants in the table: `notNullable`, `unique([...])`, foreign keys with an explicit `onDelete`, checks. Index the columns the lists filter and sort on; PostgreSQL does not index a foreign key by itself.
- PostgreSQL in depth (indexes, locks, plans): the `supabase-postgres-best-practices` skill of this plugin. Its advice on RLS and the Supabase roles does not apply to an application that connects with one role.

## Queries

- A relation is loaded explicitly: `query().preload('author')`. A query in a loop over rows is an N+1.
- A list that can grow is paginated, or limited.
- `query().update()` and `query().delete()` go straight to SQL: no hook, no `updatedAt`, no conversion of dates. Go through the models when one of these matters.
- A model that was just created has `undefined` in a column it was not given; read back from the database, it has `null`. Test the value (`if (report.comment)`), not `!== null`.

## Transactions

Several writes that belong together go in one transaction, and **every** query inside it uses `trx`, including those of the functions it calls:

```ts
await db.transaction(async (trx) => {
  const room = await Room.query({ client: trx }).where('id', id).forUpdate().firstOrFail()
  await Seat.create({ roomId: room.id }, { client: trx })
  await room.merge({ taken: room.taken + 1 }).save() // read with trx: it keeps it
})
```

- With SQLite the pool has one connection. A query without `trx` waits for the connection the transaction holds: the request hangs, with no error until the pool gives up.
- With PostgreSQL the same mistake does not hang: it writes outside the transaction, and is not rolled back.
- A service that can run inside a transaction takes `trx` as a parameter.
- E-mails, jobs and broadcasts start after the commit, once `db.transaction` has returned.
- "Read, check, then write" is a race even in a transaction. Hold it with a unique index or a constraint (and handle its error), an atomic update (`where` on the old value, then look at the number of rows), or `forUpdate()` (PostgreSQL only; SQLite has one writer at a time).

## Dates

- Columns are Luxon `DateTime`. "Today" and "this week" depend on a time zone: `setZone` before any computation of days.
- SQLite has no date type. Lucid writes the text `yyyy-MM-dd HH:mm:ss`, and a JavaScript `Date` is bound as a number: the comparison is always false, without an error. In a raw query or `db.from`, pass the text:

```ts
const sqlDate = (date: DateTime) => date.toFormat('yyyy-MM-dd HH:mm:ss')
await db.from('reports').where('handled_at', '<', sqlDate(DateTime.now()))
```

- SQLite booleans are 0 and 1 in a raw row; the model converts them.

## SQLite in production

`journal_mode = WAL` and `synchronous = NORMAL` are set in `pool.afterCreate`. Lucid already turns foreign keys on, with a busy timeout of 5 seconds.

## SQLite: altering a table

⚠️ `dropColumn`, `setNullable`, `dropNullable`, `.alter()` and a column added **with a foreign key** make Lucid copy the table and drop the original. Inside the transaction of a migration, SQLite cannot turn foreign keys off, so that drop acts on the tables that reference it: `CASCADE` deletes their rows and `SET NULL` empties their column, both without an error; `RESTRICT` makes the migration fail.

Give such a migration `static disableTransactions = true`, make it do only that, and back the database up first: it is no longer undone if it fails halfway. Test it on a database where the child tables have rows; an empty one shows nothing. A `down` that drops a column has the same effect.
