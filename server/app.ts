import fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import files from "@fastify/static";
import { resolve } from "node:path";
import type { loadConfig } from "./config.js";
import type { Store } from "../src/domain/contract.js";
import { HttpError, sendError } from "./http/errors.js";
import { registerRoutes } from "./http/routes.js";

const bodyLimit = 4096;
const writesPerMinute = 120;
const assetReadsPerMinute = 1200;

/** Serve the compiled client under the same origin as the API. */
export function createApp(
  config: ReturnType<typeof loadConfig>,
  store: Store,
): FastifyInstance {
  const app = fastify({ bodyLimit, frameworkErrors: sendError });
  app.setErrorHandler(sendError);
  app.setNotFoundHandler(() => {
    throw new HttpError("missing");
  });
  void app.register(cookie, { secret: config.COOKIE_SECRET });
  void app.register(rateLimit, {
    max: (request) =>
      request.method === "GET" ? assetReadsPerMinute : writesPerMinute,
    keyGenerator: (request) => request.ip + "/" + request.method,
    timeWindow: "1 minute",
    errorResponseBuilder: () => new HttpError("limited"),
  });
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
    if (req.url.startsWith("/api/"))
      void res.header("cache-control", "no-store");
    const { origin } = req.headers;
    if (
      (req.method === "POST" || origin !== undefined) &&
      origin !== config.ORIGIN
    )
      throw new HttpError("origin");
  });
  app.get("/api/health", () => ({ ok: true }));
  // The limiter installs an onRoute hook, so these routes must register after it.
  void app.register((api, _options, done) => {
    registerRoutes(api, store, config.ORIGIN.startsWith("https://"));
    done();
  });
  void app.register(files, { root: resolve("dist/web") });
  return app;
}
