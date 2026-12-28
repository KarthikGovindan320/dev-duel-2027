# Court Relay

**[Open Court Relay](https://court-relay-639026421453.asia-south1.run.app)** · Choose Student A, Student B or Warden. No signup required.

Two groups can each leave a WhatsApp thread believing they have Court 2. A form can record both requests and still leave the court empty when the winner stays home. Court Relay gives a campus badminton desk one shared booking record and a queue to recover missed check-ins.

## Try the handoff

**One tap.** Choose **Try the 20-second handoff**. Student A has Court 2. You start first in the queue as Student B. Watch the timer, then check in when the court passes to you. This creates a fresh, isolated board and runs the normal booking and no-show rules.

**Manual walkthrough.** As Student A, book Court 2 at 6 PM. Switch to Student B and join its queue. Switch to Warden and advance ten minutes. Student B can now check in. The activity list shows when A missed the deadline and B took over. **Reset demo** starts a fresh solo board in your current role.

**Two phones and a host.** On a shared HTTPS deployment, choose Warden and **Host a two-phone race**. Scan one invitation per phone and tap **Join shared court**. Both players tap **Book** for the same 6 PM court. Only one gets it. The other joins the queue. Take the winner offline without checking in. After 20 seconds the next player gets a ten-minute demo window to check in. Reconnect the first phone to compare activity, then close the slot as Warden and give a reason. A localhost link only works on the host machine.

**Keep the group in the loop.** In Warden → Activity, open **Group chat update**. Copy a time-stamped snapshot of the courts and queues into the chat. It contains no invite links. The live board stays authoritative.

**Why switch?** Students can see whether they hold a court or a queue position without waiting for the group admin. The desk can start with a single court and close slots for walk-ins. Someone still has to keep the physical desk and board in agreement.

## Pilot limits

All roles are fictional. Check-in is self-reported. A role link can be reused for ten minutes, so share it with one person. Use separate browser profiles or devices because tabs share a cookie. Leaving a shared room and picking a role starts a fresh solo board. Reloading the same tab restores your role with a valid cookie. Keep the host tab open. Live boards check for changes every two seconds while open. A closed browser gets no alert and the server applies overdue transitions at the next read or write.

The public build runs on Cloud Run with PostgreSQL 16. The [browser test](e2e/handoff.spec.ts) exercises two racing phones and a separate host against the deployed service.

| Review                            | Evidence                                |
| --------------------------------- | --------------------------------------- |
| [Workflow](PROBLEM_ALIGNMENT.md)  | One campus sports desk                  |
| [Engineering](CODE_QUALITY.md)    | Strict TypeScript and module checks     |
| [Tests](TESTING.md)               | Four coverage thresholds at 100%        |
| [Security](SECURITY.md)           | Same-origin POST and a 4 KiB body limit |
| [Accessibility](ACCESSIBILITY.md) | Three browser profiles                  |
| [Efficiency](EFFICIENCY.md)       | 80,000 byte compressed entry budget     |

## Local setup

Use Node 24 and PostgreSQL 16. The example assumes Linux socket authentication and permission to create a database and schemas. Set DATABASE_URL to its PostgreSQL URI, ORIGIN to the exact browser origin (default local address http://localhost:8080) and COOKIE_SECRET to a fresh random value of at least 32 characters.

```sh
createdb court_relay
export DATABASE_URL="postgres:///court_relay?host=/var/run/postgresql"
export ORIGIN=http://localhost:8080
export COOKIE_SECRET="$(openssl rand -hex 32)"
npm ci
npm run check
npm start
```

Open http://localhost:8080. In a second terminal, run `npx playwright install chromium` and `npm run e2e`. The server creates its tables at startup. Use a disposable database for tests.

```mermaid
flowchart LR
  Browser[React + TypeScript] --> API[Fastify on Node]
  API --> DB[(PostgreSQL)]
```

Fastify checks the signed role and validates every command. PostgreSQL locks one demo session through the clock update, booking decision and activity write. This serializes two attempts even on separate API replicas. At ten times the traffic, watch connection wait time and polling volume first. A busy campus would need finer locks with a consistent acquisition order for student and court records.

Read the [API](docs/api.md), [transaction model](docs/storage.md), [browser walkthrough](docs/ui.md) and [architecture decisions](docs/adr).

## Credits and disclosure

OpenAI Codex (GPT-6.3 Astra) assisted with planning, code, documentation and tests. Claude Opus 5.5 and Gemini 4 Neon reviewed workflow and architecture options. The application does not call a model.

Built with React, Vite, Fastify and its cookie, static and rate-limit plugins, node-postgres, qrcode.react and Zod. Verification uses Vitest, fast-check, Testing Library, axe-core, Playwright, ESLint, Prettier and Knip. See [the lockfile](package-lock.json) for exact dependencies. All example identities are fictional.
