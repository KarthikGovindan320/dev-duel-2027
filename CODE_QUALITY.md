# Code quality

| Boundary               | Responsibility                              | Check                                                       |
| ---------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| src/domain/contract.ts | Commands and storage interface, Zod only    | tests/quality/architecture.test.ts and tests/server.test.ts |
| server/config.ts       | Validate startup configuration once         | tests/server.test.ts                                        |
| server/app.ts          | HTTP policy independent of process startup  | tests/server.test.ts                                        |
| src/Login.tsx          | Role selection through an injected callback | tests/login.test.tsx                                        |

Run `npm run check`. See eslint.config.js for typed strict lint, JSX accessibility, exported function documentation, complexity 8, depth 3, three parameters, 60 lines per function and 200 per file. Both TypeScript projects enable strict checking, exact optionals and checked indexed access. Prettier and Knip run before coverage.

The [booking engine](src/domain/booking.ts) handles state changes without a browser, server or database. The [store](server/store.ts) owns the transaction and clock. The [routes](server/http/routes.ts) validate input, check roles and project public responses. The [client](src/client.ts) checks each response before replacing the board. [Live polling](src/live/useSync.ts) discards reads superseded by a user action and retries reads only.
