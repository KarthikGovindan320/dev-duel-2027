# Court Relay HTTP API

| Requirement                                                 | Implementation                                       | Loopback evidence                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Pick a demo role and keep the same sandbox when switching   | `server/http/routes.ts` and `server/http/session.ts` | `tests/http-session.test.ts` switches roles and starts a separate browser                  |
| Read a private board with a signed, expiring cookie         | `GET /api/board` and `server/http/session.ts`        | `tests/http-session.test.ts` checks missing, changed, malformed and expired cookies        |
| Require same-origin JSON, strict input and bounded requests | `server/app.ts` and `server/http/routes.ts`          | `tests/http-boundary.test.ts` exercises the parser, origin and limiter                     |
| Return only board fields and safe errors                    | `server/http/board.ts` and `server/http/errors.ts`   | `tests/http-boundary.test.ts` checks nested fields and failed reads                        |
| Authorize commands and report booking and conflict outcomes | `POST /api/action` in `server/http/routes.ts`        | `tests/http-action.test.ts` covers all 18 role and command combinations and store failures |
| Require a store and reject anonymous reads                  | `createApp(config, store)`                           | `tests/server.test.ts` uses an in-memory store                                             |
| Create a fresh room and bind each invite to one student     | `server/http/routes.ts` and `server/http/invites.ts` | `tests/http-room.test.ts` checks room isolation, audience, tampering and expiry            |
| Keep polling independent of writes                          | `GET /api/board` route limiter                       | `tests/http-room.test.ts` polls from three clients and submits an action                   |

## Choosing a role

Send `POST /api/login` with `{"role":"A"}`, `{"role":"B"}` or `{"role":"warden"}`. The response is **200** with the [Board](../src/domain/contract.ts) directly in the body. A valid solo cookie keeps its sandbox UUID across role changes. Logging in with any shared cookie starts a fresh solo sandbox, even for the same role. Missing, malformed, expired or incorrectly signed cookies start a new sandbox on login. Role selection uses fictional identities and provides no proof of student or staff identity.

A successful login sets the host-only `relay` cookie for `/api` with `HttpOnly`, `SameSite=Strict` and a one-hour lifetime. The configured HTTPS origin enables `Secure` even behind TLS termination. The signature covers the UUID, role and expiration time. Logging in renews the lifetime. A previously issued cookie remains valid until its own expiry.

Send `GET /api/board` with the cookie for the current board (**200**). Board responses use `Cache-Control: no-store`. The server selects public fields at every level before sending JSON.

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

Each signed board gets 180 reads per minute per process. Unauthenticated reads use the peer IP. Three clients polling every two seconds use 90. Writes share a 120 request limit per minute per peer IP. Static GET requests have their own allowance of 1,200 requests per minute per peer IP to keep shared Wi-Fi reloads independent of writes. Fastify uses the socket peer, so clients behind a proxy may share a write quota. Health checks are separate.

Failures return only `{"error":"…"}`. Clients can handle **400** for bad input, **401** for missing or invalid sessions, **403** for an origin mismatch, **404** for absent routes, **413** for oversized bodies, **415** for unsupported media and **429** for rate limits (see `Retry-After` in seconds). Unexpected failures return **500** without internal details.
