import { memoryStore } from "./store-memory.js";
import { it, expect } from "vitest";
import * as fc from "fast-check";
import { createApp } from "../server/app.js";
import { loadConfig } from "../server/config.js";
import { command, role, Conflict } from "../src/domain/contract.js";
const env = {
  COOKIE_SECRET: "x".repeat(32),
  DATABASE_URL: "postgres://localhost/relay",
  ORIGIN: "http://localhost:8080",
};
it("requires a signing secret and defaults to Cloud Run port", () => {
  expect(() => loadConfig({})).toThrow();
  expect(loadConfig(env).PORT).toBe(8080);
  for (const override of [
    { COOKIE_SECRET: " ".repeat(32) },
    { COOKIE_SECRET: "s".repeat(31) },
    { ORIGIN: "https://example.org/path" },
    { ORIGIN: "https://user@example.org" },
    { ORIGIN: "ftp://example.org" },
  ])
    expect(() => loadConfig({ ...env, ...override })).toThrow();
});
it("restricts roles and normalizes closure reasons", async () => {
  expect(role.safeParse("admin").success).toBe(false);
  expect(new Conflict("Taken")).toBeInstanceOf(Error);
  await fc.assert(
    fc.property(fc.string(), (reason) => {
      expect(
        command.safeParse({ kind: "close", slot: "2", reason }).success,
      ).toBe(reason.trim().length >= 3 && reason.trim().length <= 120);
    }),
  );
});
it("serves health with strict headers and rejects foreign writes", async () => {
  const app = createApp(loadConfig(env), memoryStore());
  try {
    const url = await app.listen({ port: 0, host: "127.0.0.1" });
    const response = await fetch(url + "/api/health");
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("content-security-policy")).toContain(
      "script-src 'self'",
    );
    expect((await fetch(url + "/api", { method: "POST" })).status).toBe(403);
    const anonymous = await fetch(url + "/api/board");
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual({
      error: "Choose a role to continue",
    });
    expect(
      (
        await fetch(url + "/api", {
          method: "POST",
          headers: { origin: env.ORIGIN },
        })
      ).status,
    ).toBe(404);
  } finally {
    await app.close();
  }
});
import { expectTypeOf } from "vitest";
import type { Store, Command, Board, Slot } from "../src/domain/contract.js";
it("shares a single validated wire contract with storage", () => {
  expectTypeOf<Store["act"]>().parameter(2).toEqualTypeOf<Command>();
  expectTypeOf<Store["read"]>().returns.resolves.toEqualTypeOf<Board>();
  expectTypeOf<Board["slots"]>().toEqualTypeOf<Slot[]>();
});
