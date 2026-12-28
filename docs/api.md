# Court Relay HTTP API

| Requirement                                                 | Implementation                                       | Loopback evidence                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Pick a demo role and keep the same sandbox when switching   | `server/http/routes.ts` and `server/http/session.ts` | `tests/http-session.test.ts` switches roles and starts a separate browser                  |
| Read a private board with a signed, expiring cookie         | `GET /api/board` and `server/http/session.ts`        | `tests/http-session.test.ts` checks missing, changed, malformed and expired cookies        |
| Require same-origin JSON, strict input and bounded requests | `server/app.ts` and `server/http/routes.ts`          | `tests/http-boundary.test.ts` exercises the parser, origin and limiter                     |
| Return only board fields and safe errors                    | `server/http/board.ts` and `server/http/errors.ts`   | `tests/http-boundary.test.ts` checks nested fields and failed reads                        |
| Authorize commands and report booking and conflict outcomes | `POST /api/action` in `server/http/routes.ts`        | `tests/http-action.test.ts` covers all 30 role and command combinations and store failures |
| Require a store and reject anonymous reads                  | `createApp(config, store)`                           | `tests/server.test.ts` uses an in-memory store                                             |
| Create a fresh room and bind each invite to one student     | `server/http/routes.ts` and `server/http/invites.ts` | `tests/http-room.test.ts` checks room isolation, audience, tampering and expiry            |
| Keep polling independent of writes                          | `GET /api/board` route limiter                       | `tests/http-room.test.ts` polls from three clients and submits an action                   |

## Choosing a role

Send `POST /api/login` with `{"role":"A"}`, `{"role":"B"}` or `{"role":"warden"}`. The response is **200** with the [Board](../src/domain/contract.ts) directly in the body. A valid solo cookie keeps its sandbox UUID across role changes. Logging in with any shared cookie starts a fresh solo sandbox, even for the same role. Missing, malformed, expired or incorrectly signed cookies start a new sandbox on login. Role selection uses fictional identities and provides no proof of student or staff identity.

A successful login sets the host-only `relay` cookie for `/api` with `HttpOnly`, `SameSite=Strict` and a one-hour lifetime. The configured HTTPS origin enables `Secure` even behind TLS termination. The signature covers the UUID, role and expiration time. Logging in renews the lifetime. A previously issued cookie remains valid until its own expiry.

Send `GET /api/board` with the cookie for the current board (**200**). Board responses use `Cache-Control: no-store`. The server selects public fields at every level before sending JSON.

## Posting an evening

- `POST /api/evening` with `{}` opens a new solo sample as the warden and returns **201** with `{board, role}`. Switch roles through the normal login endpoint to use the same sample.
- `POST /api/host` with `{}` requires a signed warden. It creates a fresh, empty evening and returns **201** with `{board, role, invites}`. Join with the same signed tokens as a timed room. The warden sets the demo clock by posting the results and then advancing through check-in. An evening never starts the accelerated timer.
- `board.evening` contains `shared`, `revision`, the ordered `entries`, and a nullable `result`. The result freezes the open hours and the actual, first-free and standby decisions at posting. Read current holders from `board.slots` after any subsequent release or closure.

Send the current `revision` with every evening-specific command. A stale request returns **409** and must be reviewed against a fresh board. Send all accepted hours in one request. An empty list withdraws an existing request. A replacement joins the end of the line. An ordinary booking before posting is a conflict. The warden can close hours with a reason before or after posting.

| Role   | Command example                                                       | Status |
| ------ | --------------------------------------------------------------------- | ------ |
| A or B | `{"kind":"request","choices":["c2-18","c2-19"],"revision":0}`         | 200    |
| Warden | `{"kind":"walkin","student":"Mira","choices":["c2-20"],"revision":1}` | 200    |
| Warden | `{"kind":"publish","revision":2}`                                     | 200    |
| Warden | `{"kind":"desk","student":"Mira","operation":"cancel","revision":3}`  | 200    |

The only walk-ins are Mira and Dev. For an edit or post, send the version the player actually saw. On a 409, refresh and let the player decide how to proceed. Polling never retries a write. [The two-server test](../tests/relay.test.ts) posts revision 4 twice and verifies one 200, one 409, one event and a single result at revision 5. Desk operations include `checkin` during the player's window and `cancel` for a current booking or queue place. See [HTTP tests](../tests/http-evening.test.ts) and [the signed role matrix](../tests/http-action.test.ts).

## Sharing a room

1. As warden, send `POST /api/room` with `{}`. Each request creates a new room, replaces the caller’s cookie with a shared warden session and returns **201** with `{board, invites: {A: string, B: string}}`. A student gets **403**. Stores without `openLive` return **404**.
2. Give each student only their own token. Anyone holding it can join as that student repeatedly for ten minutes. The URL-safe tokens are signed, not encrypted. Keep them out of query strings and logs.
3. Send `POST /api/join` with `{"token":"…"}`. No prior cookie is needed. Success returns **200** with `{board, role}` and sets a shared cookie for the signed role. An invalid or expired invite returns **401**. Neither endpoint accepts a client-selected UUID or role.

Shared cookies carry a signed room marker and use the same flags and one-hour lifetime as solo cookies. Invite expiry does not end a joined session. Use separate browser profiles or devices for separate roles because tabs share cookies. Board reads and actions use the same endpoints in both modes.

## Practice and recovery

- `POST /api/practice` with `{}` creates an isolated live room and returns **201** with `{board, role: "B"}`. One PostgreSQL transaction applies A’s booking and B’s queue command. The ordinary live clock handles the rest.
- `POST /api/resume` with `{}` checks the signed session and returns **200** with `{board, role}`. Only a shared warden also receives a fresh set of invitations. This read does not extend the cookie. A tab stores only a hint to request recovery on reload. Opening an invitation takes precedence.
- `POST /api/reset` with `{}` starts a new solo board under the current signed role and returns **200** with `{board, role}`. Shared sessions receive **403**. Existing rooms and other devices are unchanged.

## Taking an action

Send `POST /api/action` with the session cookie and one [Command](../src/domain/contract.ts) as the entire JSON body. The signed cookie supplies the actor and sandbox. A successful response contains the updated Board.

| Role   | Command example                                          | Status |
| ------ | -------------------------------------------------------- | ------ |
| A or B | `{"kind":"book","slot":"c2-18"}`                         | 201    |
| A or B | `{"kind":"queue","slot":"c2-18"}`                        | 200    |
| A or B | `{"kind":"checkin","slot":"c2-18"}`                      | 200    |
| A or B | `{"kind":"cancel","slot":"c2-18"}`                       | 200    |
| warden | `{"kind":"advance"}`                                     | 200    |
| warden | `{"kind":"close","slot":"c2-18","reason":"Maintenance"}` | 200    |

Use the slot ID from the board. IDs have 1–40 characters. Closure reasons have 3–120 characters after trimming. A disallowed role receives **403** before the store runs. A domain `Conflict` returns **409**. Refresh the board before deciding whether to retry.

## Request limits and failures

Set `ORIGIN` to the exact browser origin, including any non-default port and no trailing slash. POST requires that Origin header, `Content-Type: application/json` and at most 4,096 bytes. Reads may omit Origin. Any supplied origin must match. Sandbox routes accept no query parameters or extra JSON fields.

Each signed role in a room gets 180 board reads and 60 actions per minute, counted separately on each server process. Every open shared screen polls about 30 times a minute. More screens using the same invitation share that role's limits. Unsigned reads or actions fall back to the socket peer IP and still require authentication before storage access.

Login, sample and room creation, join, reset and resume share a budget of 120 requests per minute per peer IP. Static GETs have a separate budget of 1,200. Clients behind a proxy may share these budgets. The service does not assume a forwarded address belongs to a client. Health checks are separate.

Failures return only `{"error":"…"}`. Clients can handle **400** for bad input, **401** for missing or invalid sessions, **403** for an origin mismatch, **404** for absent routes, **413** for oversized bodies, **415** for unsupported media and **429** for rate limits (see `Retry-After` in seconds). Unexpected failures return **500** without internal details.
