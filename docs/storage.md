# Court Relay booking rules

| Desk requirement                             | Implementation                     | Verification                                                                      |
| -------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| Open regular demos at 6 pm with Court 2 free | `src/domain/seed.ts`               | `tests/domain.test.ts` checks the opening snapshot                                |
| Prevent duplicate bookings and queue entries | `claim` in `src/domain/booking.ts` | `tests/domain.property.test.ts` generates sequences of student and warden actions |
| Recover a no-show or cancellation fairly     | `release` and `advance`            | `tests/domain.test.ts` covers successive deadlines, withdrawal and check-in       |
| Let staff close a slot for walk-ins          | `applyCommand`                     | `tests/domain.test.ts` checks role, reason, displacement and blocked reuse        |

The demo uses minutes since midnight. Play starts at the listed minute and stops just before the end minute. A new holder gets ten minutes from the later of the start or the handoff, capped at the end. At the deadline the first waiting student takes over. At the end everyone leaves, including any waiting students. Check-in removes the deadline. In the manual solo demo and every evening list the warden advances all courts together in ten-minute steps after booking opens. Timed open-play boards reject manual advance. The first successful booking starts a ten-minute step every 20 real seconds until the last slot ends. `tests/domain.test.ts` checks delayed reads, subsequent bookings and closing against `reconcileLive`.

Commands return a new snapshot with activity in chronological order. Rejected actions throw `Conflict`. A rejected action adds no event of its own. Any automatic ticks already due still commit. A closure clears every claim on that slot and retains the reason on the board.

## How the rows fit together

A session owns the current court state. An evening adds a versioned request list and a record of what the warden posted. All child keys include the session ID. This diagram shows the main links in [the schema](../server/store/schema.ts).

```mermaid
erDiagram
    demo_sessions ||--o{ court_slots : offers
    court_slots ||--o{ court_claims : holds
    demo_sessions ||--o{ court_events : records
    demo_sessions ||--o| evening_rooms : schedules
    evening_rooms ||--o{ evening_requests : orders
    evening_requests ||--o{ evening_choices : lists
    court_slots ||--o{ evening_choices : permits
    evening_rooms ||--o{ evening_open_hours : freezes
    court_slots ||--o| evening_open_hours : includes
    evening_requests ||--o| evening_receipts : receives
```

For each player, a non-null posted hour, first-free comparison or standby hour in `evening_receipts` must reference both a choice by that player and an hour open at publication. [The database tests](../tests/store-evening-sql.test.ts) check these extra links. A later handoff changes `court_claims` and appends an event. It leaves the original receipt intact.

## What serializes two taps

`migrate(pool)` takes a transaction-scoped advisory lock so multiple server instances can safely create the initial tables. `createStore(pool)` uses a single checked-out client per operation. All data queries bind session IDs and user input as parameters.

1. `lockBoard` inserts a UUID into `demo_sessions` on first access. A competing insert waits for the winner to commit or roll back. Existing sessions lock their own row with `SELECT … FOR UPDATE` before reading claims or the clock.
2. For timed open play, the store samples server time under the lock and applies all due ticks before evaluating any command. `applyCommand` evaluates the locked snapshot. The lock covers the whole demo because a single student may try different courts and each clock tick affects every court. Participants in the same room share a lock. Different demos lock different rows.
3. `saveSlots` replaces claims for the targeted slot, or all slots for a tick, publication or walk-in handoff. Request edits leave claims untouched. The transaction saves any closure or clock change and appends activity before commit. A failed event write rolls the entire action back.

| Table in `server/store/schema.ts` | Database guarantee                                                | Test in `tests/store.test.ts`                  |
| --------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| `demo_sessions`                   | One clock per UUID                                                | Concurrent first access and simultaneous ticks |
| `court_slots`                     | Unique hourly start per court and session                         | Direct duplicate insert                        |
| `court_claims`                    | One row per student per session and one student per slot position | Same-student race and direct SQL violations    |
| `court_events`                    | Identity orders same-minute events within each demo               | Failed insert rollback and bounded activity    |

Position zero holds the court. Positive positions form the queue. A foreign key requires each waiting student to have an immediate predecessor on the same court slot. A check constraint permits a deadline only for a holder awaiting check-in. The engine handles permissions, closures and timing.

The response includes the latest 30 events, oldest first. The database keeps the complete history. A longer-running deployment would need a retention policy for inactive demos. Within one busy demo requests wait for the previous transaction, and across many demos the connection pool limits throughput.

## Timed room clock

`openLive(id)` inserts a fresh session. A repeated UUID raises `Conflict` so it cannot reset an existing room or convert a solo board. The migration defaults existing sessions to `live = false`. A live room persists its next scheduled boundary in `next_tick_at` as Unix milliseconds. The public board includes `live.serverNow` and `live.nextTickAt` in the same units. A null boundary means waiting for the first booking or finished with play.

| Requirement                     | Implementation                                                                                      | Verification in `tests/store-live.test.ts`                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Allow time to join              | Only a successful book in `claim` sets the first boundary                                           | Idle reads, a queue join and a failed booking leave the clock stopped                            |
| Respect the exact deadline      | `createStore` saves due ticks before the command and reports a conflict after commit                | A late check-in fails and the promotion remains visible even with the injected clock rolled back |
| Handle long gaps                | `reconcileLive` applies each boundary in order through closing on the next read or write            | Rebooking after two expiries and reading past closing preserve all twelve automatic ticks        |
| Share one clock across replicas | `lockBoard` serializes reconciliation and `persist` appends activity before truncating the response | Four simultaneous readers see the same board and SQL retains all 33 events                       |

## Evening requests and receipts

`openEvening(id, shared)` creates a fresh Court 2 session at 5:20 PM with the slots, requests and activity from `eveningBoard(shared)`. The two-phone room starts empty. The sample starts at revision four. The warden publishes to move the demo clock to 5:30 PM, then advances it manually. Reusing any session ID raises `Conflict`. The migration adds tables under the existing advisory lock and leaves regular and timed sessions intact.

Under the session lock, [the store](../server/store.ts) reads the current revision before calling `applyCommand`. If two valid commands require the same revision, the first commits and the second receives a conflict. The sender must review the new board before retrying. Each accepted command advances the revision, including a closure or a tick.

| Stored fact            | Implementation in [the evening adapter](../server/store/evening.ts) and [schema](../server/store/schema.ts)                                                                                                                                                 | Verification                                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room and posting state | `evening_rooms` stores shared mode, revision and a publication flag. An empty result stays distinguishable from a pending list even when every slot is closed.                                                                                              | [Opening, migration and empty lists](../tests/store-evening.test.ts)                                                                                           |
| Order and hours        | A request edit replaces the four-person roster's current list. `evening_requests` has unique student and position keys per room. `evening_choices` links each request to distinct slots, read by start time.                                                | [Amendments, withdrawals and simultaneous requests](../tests/store-evening.test.ts)                                                                            |
| Original result        | `evening_open_hours` records every playable slot at posting. `evening_receipts` stores the assignment, first-come comparison and standby hour for each student. Reads return receipts in request order. Each non-null hour must be both open and requested. | [Competing publications, closures and check-in](../tests/store-evening.test.ts) and [SQL constraints and saved comparison](../tests/store-evening-sql.test.ts) |

Publication saves the clock, claims, activity, revision, hours and receipts in one transaction. [The rollback test](../tests/store-evening-sql.test.ts) rejects one receipt with a PostgreSQL check constraint, verifies the original board and retries the same revision. Later play changes the claims while the stored [matching result](adr/0004-evening.md) stays fixed. Deferred slot and open-hour references let session deletion finish cascading before PostgreSQL checks those links.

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
