# Court Relay

**[Try the live app](https://court-relay-639026421453.asia-south1.run.app)** · [Watch the 2:36 demo](https://storage.googleapis.com/court-relay-639026421453-demo/court-relay.mp4) · [Download the film, captions and slides](https://github.com/KarthikGovindan320/dev-duel-2027/releases/tag/dev-duel-2027)

Choose **Try the 5:30 list** → **Post 5:30 results**. You start at the warden’s desk with four sample requests. No account required.

## Who gets 6 PM?

Two students are waiting for the only badminton court while it sits empty at eight. In the group chat, Student A took six and Mira took seven. Nobody asked whether either of them could play later.

Court Relay lets students mark every hour they can attend. The warden adds walk-ins at the desk and posts one list at 5:30 PM. The desk can keep using the chat for announcements. The app keeps the live queue and handles missed check-ins.

![The 5:30 receipt. First free books two. Court Relay books B at six, A at seven and Mira at eight. Dev waits for six.](docs/receipt.png)

| Request order         | Can play  | First free | Posted           |
| --------------------- | --------- | ---------- | ---------------- |
| 1 · Student A         | 6 or 7 PM | 6 PM       | 7 PM             |
| 2 · Mira, at the desk | 7 or 8 PM | 7 PM       | 8 PM             |
| 3 · Student B         | 6 PM      | —          | 6 PM             |
| 4 · Dev, at the desk  | 6 PM      | —          | Standby for 6 PM |

**Why B gets six.** The first-free comparison gives each person the earliest listed hour still available when they ask. Court Relay considers the same requests together before confirming anything. Mira can take eight, so A can take seven. B asked before Dev. Earlier requests win ties over who gets to play, without a guarantee of their earliest hour.

In [2,401 simulated lists](TESTING.md#who-gets-six) where each of four players offered at least one hour, Court Relay booked one more player on 293 lists and tied on 2,108. These figures count bookings. Attendance would need a campus pilot.

## Try the evening list

- **Miss check-in.** After posting, choose **Advance +10 min** three times to reach 6 PM. Switch to B to check in, or stay at the desk and advance once more. At 6:10, Dev gets the court. Select **Check in Dev** before 6:20. The activity log changes and the 5:30 receipt stays put.
- **Change a choice.** Select **Replay sample**. Before posting, switch to Student A, clear 7 PM, save and return to Warden. An edited request moves to the back. Or close 8 PM with a reason before posting. With two hours left, both methods book two.
- **Start from an empty list.** From the sample desk, choose **Host a new list**. Have A and B join through separate invitations and request their hours. Use **Manage walk-ins** to enter Mira and Dev. Disconnect B after saving, post, then reconnect B to see the booking.
- **Report back.** In Activity, open **Group chat update**. The warden can copy a time-stamped summary without invitation links. Anyone with a current seat can check the board for changes.

## Try open play

For courts that are booked as people arrive, choose **Open play** or start from the home page. Student A, Student B and Warden each have a one-click demo login.

- **Solo.** Choose **Try the 20-second handoff**. A holds Court 2 and you are B, first in line. Check in when the timer expires. For manual control, book Court 2 at 6 PM as A, switch to B and join its queue. Advance ten minutes as Warden, switch to B and check in.
- **Two phones.** On the live HTTPS app choose Warden → **Host a two-phone race**. Have each player scan a different invitation and tap **Join shared court**. Both tap **Book** on the same court. One wins and the other can join the queue. Let the first phone go offline without checking in. After 20 seconds, the next player gets a fresh check-in window. Reconnect the winner to compare activity. Close the slot as Warden and give a reason.

## How a booking commits

```mermaid
flowchart LR
  Student[Student phone] --> UI[React + TypeScript]
  Desk[Warden desk] --> UI
  UI --> API[Fastify on Node 24]
  API --> Rules[TypeScript court rules]
  API --> PG[(PostgreSQL 16)]
```

The browser sends commands to a custom [Fastify API](docs/api.md) on Cloud Run. It validates the signed role and command, then [locks one room](docs/storage.md) in PostgreSQL. The [matcher](src/domain/allocation.ts) follows chains of acceptable hours. The transaction commits claims, queues, activity and the original receipt together. Only one of two servers posting the same revision can succeed. The other returns HTTP 409 so the desk can review the new board.

The [allocation decision](docs/adr/0004-evening.md) explains why an earlier player keeps a place. The [race test](tests/relay.test.ts) runs two independent servers. The [rollback test](tests/store-evening-sql.test.ts) forces a failed receipt write. The [independent search](tests/allocation.test.ts) checks all 4,096 combinations, including empty requests.

## Pilot limits

All four players are fictional. Check-in is self-reported. A pilot needs campus sign-in, staff verification at the court and rules for repeated no-shows. A role invitation is reusable for ten minutes. Share it privately with one person. Use separate browser profiles or devices because tabs share a cookie.

The evening desk posts and advances an explicitly labelled demo clock. Timed open play advances from server time. Open shared boards and the timed handoff poll about every two seconds. With all browsers closed, overdue automatic handoffs take effect on the next request. There are no background alerts. Reloading with a valid cookie restores a seat. Leaving a shared room and choosing a role starts a new solo board.

## Local setup

### Rehearse with Docker

Install Docker with Compose and OpenSSL. Prepare the images online. The next command starts the app and a temporary PostgreSQL 16 database without pulling images.

```sh
scripts/demo-local.sh prepare
scripts/demo-local.sh up
```

Open [the local desk](http://127.0.0.1:4877). Only this computer can reach it. Running `scripts/demo-local.sh down` removes the rehearsal containers and discards the data.

### Develop with Node and PostgreSQL

Use Node 24 and PostgreSQL 16. The example assumes Linux socket authentication with permission to create a database and schemas. Use a disposable database. Set `ORIGIN` to the exact browser origin and supply a fresh random `COOKIE_SECRET`. The server creates its tables at startup.

```sh
createdb court_relay
export DATABASE_URL="postgres:///court_relay?host=/var/run/postgresql"
export ORIGIN=http://localhost:8080
export COOKIE_SECRET="$(openssl rand -hex 32)"
npm ci
npm run check
npm start
```

Open [localhost](http://localhost:8080). In a second terminal, run `npx playwright install chromium` and `npm run e2e`. See [verification](TESTING.md) for the coverage scope, screenshots and browser profiles.

## Review the project

[Problem and evidence map](PROBLEM_ALIGNMENT.md) · [Demo script and Q&A](DEMO_SCRIPT.md) · [Interface](docs/ui.md) · [Design decisions](docs/adr) · [Code quality](CODE_QUALITY.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) · [Performance and scaling](EFFICIENCY.md)

## Credits and disclosure

OpenAI Codex (GPT-6.3 Astra) assisted with planning, implementation, documentation, test cases and release preparation. Claude Opus 5.5 and Gemini 4 Neon reviewed product, architecture and interface decisions. OpenAI audio tools generated the narration and music for the demo. Court Relay makes booking decisions with deterministic TypeScript rules. The application does not call an AI service.

The app uses React, Vite, Fastify and its cookie, static and rate-limit plugins, node-postgres, qrcode.react and Zod. Verification uses Vitest, fast-check, Testing Library, axe-core, Playwright, ESLint, Prettier and Knip. See the [lockfile](package-lock.json) for exact dependencies. The presentation uses live Chromium captures, Inter (SIL Open Font License, included with the downloads), Python, Pillow, CairoSVG, OpenCV, FFmpeg, qrcode, ZXing, python-pptx and PyMuPDF.
