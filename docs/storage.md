# Court Relay booking rules

| Desk requirement                             | Implementation                     | Verification                                                                      |
| -------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| Start at 6 pm with Court 2 free              | `src/domain/seed.ts`               | `tests/domain.test.ts` checks the opening snapshot                                |
| Prevent duplicate bookings and queue entries | `claim` in `src/domain/booking.ts` | `tests/domain.property.test.ts` generates sequences of student and warden actions |
| Recover a no-show or cancellation fairly     | `release` and `advance`            | `tests/domain.test.ts` covers successive deadlines, withdrawal and check-in       |
| Let staff close a slot for walk-ins          | `applyCommand`                     | `tests/domain.test.ts` checks role, reason, displacement and blocked reuse        |

The demo uses minutes since midnight. Play starts at the listed minute and stops just before the end minute. A new holder gets ten minutes from the later of the start or the handoff, capped at the end. At the deadline the first waiting student takes over. At the end everyone leaves, including any waiting students. Check-in removes the deadline. In solo demos the warden advances all courts together in ten-minute steps. Live boards reject manual advance. The first successful booking starts a ten-minute step every 20 real seconds until the last slot ends. `tests/domain.test.ts` checks delayed reads, subsequent bookings and closing against `reconcileLive`.

Commands return a new snapshot with activity in chronological order. Rejected actions throw `Conflict` and leave the previous snapshot intact. A closure clears every claim on that slot and retains the reason on the board.

## What serializes two taps

`migrate(pool)` takes a transaction-scoped advisory lock so multiple server instances can safely create the initial tables. `createStore(pool)` uses a single checked-out client per operation. All data queries bind session IDs and user input as parameters.

1. `lockBoard` inserts a UUID into `demo_sessions` on first access. A competing insert waits for the winner to commit or roll back. Existing sessions lock their own row with `SELECT … FOR UPDATE` before reading claims or the clock.
2. `applyCommand` evaluates the locked snapshot. The lock covers the whole demo because a single student may try different courts and each clock tick affects every court. Different visitors lock different rows.
3. `saveSlots` replaces claims for the targeted slot, or all four slots for a tick. The transaction saves any closure or clock change and appends activity before commit. A failed event write rolls the entire action back.

| Table in `server/store/schema.ts` | Database guarantee                                                | Test in `tests/store.test.ts`                  |
| --------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| `demo_sessions`                   | One clock per UUID                                                | Concurrent first access and simultaneous ticks |
| `court_slots`                     | Unique hourly start per court and session                         | Direct duplicate insert                        |
| `court_claims`                    | One row per student per session and one student per slot position | Same-student race and direct SQL violations    |
| `court_events`                    | Identity orders same-minute events within each demo               | Failed insert rollback and bounded activity    |

Position zero holds the court. Positive positions form the queue. A foreign key requires each waiting student to have an immediate predecessor on the same court slot. A check constraint permits a deadline only for a holder awaiting check-in. The engine handles permissions, closures and timing.

The response includes the latest 30 events, oldest first. The database keeps the complete history. A longer-running deployment would need a retention policy for inactive demos. Within one busy demo requests wait for the previous transaction, and across many demos the connection pool limits throughput.

## Verify locally

Use a disposable PostgreSQL database where the current role can create schemas. The suite uses `DATABASE_URL`, creates a randomly named schema, exercises both the in-memory and PostgreSQL stores, and drops the test schema. On Linux with local socket authentication, run the following from the repository root.

```sh
(
  db="court_relay_test_$$"
  createdb "$db" || exit 1
  trap 'dropdb "$db"' EXIT
  export DATABASE_URL="postgres:///$db?host=/var/run/postgresql"
  npm run check
)
```
