# Court Relay

Two groups can each leave a WhatsApp thread believing they have Court 2. A form can record both requests and still leave the court empty when the winner stays home. Court Relay gives a campus badminton desk one shared booking record and a queue to recover missed check-ins.

**Build status** — Foundation only. The role picker and health endpoint run locally. Booking, public deployment and the submission video are pending.

| Review                            | Evidence                                |
| --------------------------------- | --------------------------------------- |
| [Workflow](PROBLEM_ALIGNMENT.md)  | One campus sports desk                  |
| [Engineering](CODE_QUALITY.md)    | Strict TypeScript and module checks     |
| [Tests](TESTING.md)               | Four coverage thresholds at 100%        |
| [Security](SECURITY.md)           | Same-origin POST and a 4 KiB body limit |
| [Accessibility](ACCESSIBILITY.md) | Three browser profiles                  |
| [Efficiency](EFFICIENCY.md)       | 80,000 byte compressed entry budget     |

## Local setup

Use Node 24 and an empty local PostgreSQL database. Set DATABASE_URL to its PostgreSQL URI, ORIGIN to the exact browser origin (default local address http://localhost:8080) and COOKIE_SECRET to a fresh random value of at least 32 characters.

```sh
npm ci
npm run check
npm start
```

Run `npm run e2e` against the running server with Playwright Chromium installed.

```mermaid
flowchart LR
  Browser[React + TypeScript] --> API[Fastify on Node]
  API --> DB[(PostgreSQL)]
```

## Credits and disclosure

OpenAI Codex (GPT-6.3 Astra) assisted with planning, code, documentation and tests. Claude Opus 5.5 and Gemini 4 Neon reviewed workflow and architecture options. The application does not call a model.

Built with React, Vite, Fastify and its cookie, static and rate-limit plugins, node-postgres, qrcode.react and Zod. Verification uses Vitest, fast-check, Testing Library, axe-core, Playwright, ESLint, Prettier and Knip. See [the lockfile](package-lock.json) for exact dependencies. All example identities are fictional.
