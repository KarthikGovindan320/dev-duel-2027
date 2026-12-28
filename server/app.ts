import fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import files from "@fastify/static";
import { resolve } from "node:path";
import type { loadConfig } from "./config.js";
/** Serve the compiled client under the same origin as the API. */
export function createApp(
  config: ReturnType<typeof loadConfig>,
): FastifyInstance {
  const app = fastify({ bodyLimit: 4096 });
  void app.register(cookie, { secret: config.COOKIE_SECRET });
  void app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  app.addHook("onRequest", async (req, res) => {
    res.headers({
      "content-security-policy":
        "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-resource-policy": "same-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "strict-transport-security":
        "max-age=63072000; includeSubDomains; preload",
    });
    if (req.method === "POST" && req.headers.origin !== config.ORIGIN)
      return res.code(403).send({ error: "Invalid origin" });
  });
  app.get("/api/health", () => ({ ok: true }));
  void app.register(files, { root: resolve("dist/web") });
  return app;
}
