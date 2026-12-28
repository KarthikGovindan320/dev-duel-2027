# Verification

The December 28 application build (`64c3485`) passed 141 Vitest tests. Playwright passed all 18 scenarios locally and again against the [Mumbai deployment](https://court-relay-639026421453.asia-south1.run.app). The same 18 scenarios also passed against a fresh [Compose rehearsal](compose.demo.yml). Each browser run covers six scenarios across three profiles. All players are fictional.

## Run the gates

Use the [setup instructions](README.md#local-setup) and a disposable PostgreSQL database. The test user needs permission to create schemas. Keep the app running for the browser commands.

```sh
npm run check
npx playwright install chromium
npm run e2e
```

The [V8 gate](vite.config.ts) includes TypeScript under `src` and `server`, excluding declarations and the two startup files `src/main.tsx` and `server/index.ts`. Measured statements, branches, functions and lines all reached the required 100%. The browser tests exercise the compiled application separately. Coverage alone cannot establish that a matcher is correct or a transaction is atomic.

## Who gets six?

Run `npx vitest run tests/allocation.test.ts`. The [independent oracle](tests/allocation.test.ts) enumerates every legal assignment for each set of requests. It maximizes the number admitted, then breaks admission ties in favor of earlier requests. It checks both the count and the identity of the admitted players, eligible hours, unique occupancy and standby placement. A separate replay removes the earliest free acceptable hour as each request arrives.

Four ordered players can each choose any subset of three hours. That gives 8⁴ = 4,096 inputs including empty choices. Requiring at least one choice per player leaves 7⁴ = 2,401 lists.

| Compared with first free on the same list | Lists |
| ----------------------------------------- | ----: |
| One more booking                          |   293 |
| Same number of bookings                   | 2,108 |
| Fewer bookings                            |     0 |

These are synthetic counts. A real desk could see a different mix of requests. The test makes no prediction about attendance.

## What happens under contention?

Run `npx vitest run tests/relay.test.ts tests/store-evening.test.ts tests/store-evening-sql.test.ts` against the test database.

| Question                          | Check                                                                                                                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two wardens both post version 4   | [Independent HTTP servers](tests/relay.test.ts) return 200 and 409. One post event, version 5, and B, A, Mira in time order persist.                                                                                  |
| Two phones submit at once         | [Store race](tests/store-evening.test.ts) accepts one edit and allows the other player to review the current revision and retry.                                                                                      |
| Writing a receipt fails           | [SQL tests](tests/store-evening-sql.test.ts) force a write failure and verify rollback of the minute, revision, claims, events and open hours. They also check constraints and reload the receipt from another store. |
| A warden closes one hour mid-edit | [UI tests](tests/evening-ui.test.tsx) preserve the still-open choices. [Evening rules](tests/evening.test.ts) keep the original posted result distinct from later changes.                                            |
| Multiple people share one network | [Room tests](tests/http-room.test.ts) check invitation expiry, seat isolation and independent read and action quotas.                                                                                                 |
| A player misses a deadline        | [Live storage](tests/store-live.test.ts), [generated action sequences](tests/domain.property.test.ts) and [repeated handoffs](tests/changes.test.ts) check time and occupancy invariants.                             |

## See the same result from two phones

The [evening scenarios](e2e/evening.spec.ts) collect student and walk-in requests, disconnect B before posting and verify the result after reconnection. A separate run lets B miss check-in, checks Dev in, reloads the original receipt, then replays with 8 PM closed. [Open play](e2e/handoff.spec.ts) races independent browser contexts for one slot, takes the winner offline and verifies the handoff and staff closure. See [accessibility coverage](ACCESSIBILITY.md) for the device limits.

Run `npm run screenshots` for the [capture script](scripts/capture-screenshots.mjs). Set `ORIGIN` to an instance you operate and `SHOTS` to an empty output directory. It creates fresh sample rooms, asserts the result and writes desktop and phone PNGs plus `evidence.json` under `reports/screenshots` by default. `RECORD=1` adds paced WebM captures. Keep raw captures private because the host stream includes temporary invitations.
