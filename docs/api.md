# Court Relay HTTP API

| Requirement                                                 | Implementation                                | Loopback evidence                                                                   |
| ----------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------- |
| Pick a demo role and keep the same sandbox when switching   | `server/http/routes.ts` and `session.ts`      | `tests/http-session.test.ts` switches roles and starts a separate browser           |
| Read a private board with a signed, expiring cookie         | `GET /api/board` and `server/http/session.ts` | `tests/http-session.test.ts` checks missing, changed, malformed and expired cookies |
| Require same-origin JSON, strict input and bounded requests | `server/app.ts` and `server/http/routes.ts`   | `tests/http-boundary.test.ts` exercises the parser, origin and limiter              |
| Return only board fields and safe errors                    | `server/http/board.ts` and `errors.ts`        | `tests/http-boundary.test.ts` checks nested fields and failed reads                 |
| Keep the health and static shell usable without storage     | `createApp(config, store?)`                   | `tests/server.test.ts` runs the shell without a store                               |

## Choosing a role

Send `POST /api/login` with `{"role":"A"}`, `{"role":"B"}` or `{"role":"warden"}`. The response is **200** with the [Board](../src/domain/contract.ts) directly in the body. A valid cookie keeps its sandbox UUID across role changes. Missing, malformed, expired or incorrectly signed cookies start a new sandbox on login. Role selection uses fictional identities and provides no proof of student or staff identity.

A successful login sets the host-only `relay` cookie for `/api` with `HttpOnly`, `SameSite=Strict` and a one-hour lifetime. The configured HTTPS origin enables `Secure` even behind TLS termination. The signature covers the UUID, role and expiration time. Logging in renews the lifetime. A previously issued cookie remains valid until its own expiry.

Send `GET /api/board` with the cookie for the current board (**200**). Board responses use `Cache-Control: no-store`. The server selects public fields at every level before sending JSON.

## Request limits and failures

Set `ORIGIN` to the exact browser origin, including any non-default port and no trailing slash. POST requires that Origin header, `Content-Type: application/json` and at most 4,096 bytes. Reads may omit Origin. Any supplied origin must match. Sandbox routes accept no query parameters or extra JSON fields.

The Fastify limiter shares 120 requests per minute across sandbox routes and static assets for each peer IP per process. It uses the socket peer, so clients behind a proxy may share a quota. Health checks are separate.

Failures return only `{"error":"…"}`. Clients can handle **400** for bad input, **401** for missing or invalid sessions, **403** for an origin mismatch, **404** for absent routes, **413** for oversized bodies, **415** for unsupported media and **429** for rate limits (see `Retry-After` in seconds). Unexpected failures return **500** without internal details.
