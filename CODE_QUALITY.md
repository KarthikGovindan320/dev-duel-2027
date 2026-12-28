# Finding a decision in the code

Follow one 5:30 posting from the warden’s screen to the database and back.

| Boundary                                                               | Responsibility                                                                                | Verification                                                                             |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Panel](src/evening/EveningPanel.tsx)                                  | Send the version of the list the warden saw                                                   | [Interaction tests](tests/evening-ui.test.tsx)                                           |
| [Routes](server/http/routes.ts) and [contract](src/domain/contract.ts) | Validate the command, authorize the signed actor, constrain the response                      | [HTTP matrix](tests/http-action.test.ts)                                                 |
| [PostgreSQL store](server/store.ts)                                    | Borrow one client, lock the session and commit the clock, claims, receipt and events together | [Race](tests/relay.test.ts) and [rollback](tests/store-evening-sql.test.ts)              |
| [Evening rules](src/domain/evening.ts)                                 | Enforce the phase, current revision and request order                                         | [State transitions](tests/evening.test.ts)                                               |
| [Matcher](src/domain/allocation.ts)                                    | Compare a maximum matching with the earliest free choice on the same input                    | [Independent enumeration](tests/allocation.test.ts)                                      |
| [Client](src/client.ts) and [live updates](src/live/useSync.ts)        | Validate incoming data and discard reads superseded by a write                                | [Browser contract](tests/evening-client.test.ts) and [reconnection](e2e/evening.spec.ts) |

## Guardrails

- `npm run check` runs formatting, lint, both TypeScript projects, Knip, V8 coverage, a production build and the compressed asset budget. Run the [database and browser checks](TESTING.md) before shipping.
- The [lint policy](eslint.config.js) applies strict typed rules to TypeScript. Application modules require explicit boundary types and documentation for public functions. Limits are eight for complexity, three for nesting depth and parameters, 60 lines per function and 200 per file, excluding comments and blank lines. React hooks and JSX accessibility rules cover the client.
- [Architecture tests](tests/quality/architecture.test.ts) keep I/O outside the domain and check tracked files for private material and unsafe markup. The [CI workflow](.github/workflows/ci.yml) uses a disposable PostgreSQL service and a fresh cookie secret. [CodeQL](.github/workflows/codeql.yml) is a separate check.
- Four [decision records](docs/adr) explain fixed hours, demo roles, the two clocks and the choice to assign hours before confirming any of them.
