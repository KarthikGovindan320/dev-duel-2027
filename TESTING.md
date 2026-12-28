# Verification

Run `npm run check` for the local gate. Vitest measures all TypeScript in src and server except declarations and the two startup files src/main.tsx and server/index.ts. Each metric must reach 100%.

| Suite                              | Evidence                                                       |
| ---------------------------------- | -------------------------------------------------------------- |
| tests/server.test.ts               | Loopback HTTP, config validation and generated closure reasons |
| tests/login.test.tsx               | Keyboard role selection and jsdom axe                          |
| tests/quality/architecture.test.ts | Domain isolation and tracked file hygiene                      |
| e2e/entry.spec.ts                  | Run npm run e2e against the built server for browser checks    |

Coverage measures the current scaffold. It cannot establish database concurrency correctness.
