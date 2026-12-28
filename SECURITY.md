# Security boundary

| Risk                    | Control                                       | Evidence                                  |
| ----------------------- | --------------------------------------------- | ----------------------------------------- |
| Inline script injection | Same-origin CSP, no inline or eval exceptions | server/app.ts and tests/server.test.ts    |
| Foreign writes          | Exact POST Origin match                       | tests/server.test.ts                      |
| Missing secret          | Refuse invalid startup settings               | server/config.ts and tests/server.test.ts |
| Private files in git    | Tracked file policy                           | tests/quality/architecture.test.ts        |

Role selection is for fictional data only. Real deployment to a campus requires verified identity and staff authorization. The rate limiter is per process. Cloud IAM is pending. Please report security concerns privately to the repository owner.

## Deployment boundary

The Dockerfile builds the client and server in a separate stage. Only production dependencies and compiled assets run under the node user. Both upload manifests allow only build inputs. Before deploying, inspect `gcloud meta list-files-for-upload` and verify the image user with `docker image inspect court-relay:boot --format '{{.Config.User}}'`. Supply DATABASE_URL and COOKIE_SECRET from Secret Manager at runtime. Set ORIGIN to the exact HTTPS service origin.
