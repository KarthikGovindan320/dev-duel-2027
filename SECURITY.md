# Security boundary

| Risk                    | Control                                       | Evidence                                  |
| ----------------------- | --------------------------------------------- | ----------------------------------------- |
| Inline script injection | Same-origin CSP, no inline or eval exceptions | server/app.ts and tests/server.test.ts    |
| Foreign writes          | Exact POST Origin match                       | tests/server.test.ts                      |
| Missing secret          | Refuse invalid startup settings               | server/config.ts and tests/server.test.ts |
| Private files in git    | Tracked file policy                           | tests/quality/architecture.test.ts        |

Role selection is for fictional data only. Real deployment to a campus requires verified identity and staff authorization. The rate limiter is per process. The Cloud Run service uses a dedicated identity. Its database connection permission is restricted to the Court Relay instance, with access to two individual secrets. Please report security concerns privately to the repository owner.

## Deployment boundary

The API separates high-frequency reads from actions. Per minute on each process, each signed role in a room gets 180 board reads and 60 actions in separate buckets. Login, room creation, join and resume share a limit of 120 requests per server-observed IP. An unsigned action falls back to an IP bucket and still needs a valid cookie to touch storage. This keeps unrelated players on the same Wi-Fi from spending each other’s check-in allowance. A shared proxy can still exhaust the login budget. Limits reset on restart and do not coordinate across replicas.

The Dockerfile builds the client and server in a separate stage. Only production dependencies and compiled assets run under the node user. Both upload manifests allow only build inputs. Before deploying, inspect `gcloud meta list-files-for-upload` and verify the image user with `docker image inspect court-relay:boot --format '{{.Config.User}}'`. Supply DATABASE_URL and COOKIE_SECRET from Secret Manager at runtime. Set ORIGIN to the exact HTTPS service origin.

## Demo access

See the [HTTP contract](docs/api.md) for cookie lifetime, invitation scope and quotas. A signed invite grants a particular demo seat to its holder for joining. It can be shared again until expiry. The link uses a URL fragment and the browser removes it after a successful join. Previously issued sessions can still be used until expiry. Role selection does not authenticate a campus identity or prove physical attendance.

PostgreSQL commands use bound parameters. Room creation, student actions and staff actions check the server-issued role. The browser never supplies a room identifier with a booking command. The [storage tests](docs/storage.md) verify rollback and isolation.
