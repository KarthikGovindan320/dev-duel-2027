# Verification

Run `npm run check` for the local gate. Vitest measures all TypeScript in src and server except declarations and the two startup files src/main.tsx and server/index.ts. Each metric must reach 100%.

| Suite                              | Evidence                                                       |
| ---------------------------------- | -------------------------------------------------------------- |
| tests/server.test.ts               | Loopback HTTP, config validation and generated closure reasons |
| tests/login.test.tsx               | Keyboard role selection and jsdom axe                          |
| tests/quality/architecture.test.ts | Domain isolation and tracked file hygiene                      |
| e2e/entry.spec.ts                  | Run npm run e2e against the built server for browser checks    |

## What proves the handoff

- `tests/domain.property.test.ts` generates action sequences. The [storage guide](docs/storage.md) covers database constraints, deadline boundaries and rollback.
- `tests/relay.test.ts` races two HTTP servers connected to PostgreSQL. Exactly one booking succeeds. The other gets HTTP 409.
- `tests/changes.test.ts` exercises two missed deadlines in a single update, including when the original player cancels after checking in.
- `tests/update.test.tsx` checks the exact desk copy and clipboard fallback.
- `tests/http-room.test.ts` checks signed invites, expiry, isolation and independent polling quotas.
- `e2e/handoff.spec.ts` runs both solo and shared workflows against the compiled app. Two independent mobile browser contexts race. Playwright takes the winner offline until the promoted player checks in, then verifies recovery and closure on both boards. The test uses the invite tokens returned by the server. A physical QR scan still needs a device check.

Use a disposable PostgreSQL database as described in [the setup guide](README.md#local-setup). Run the server and browser checks separately from the coverage gate.
