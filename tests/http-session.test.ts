import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { z } from "zod";
import { board, boot, cookieOf, expectError } from "./http-helpers.js";

it("keeps one UUID while changing roles and isolates a fresh browser", async () => {
  const { login, read, store } = await boot();
  const first = await login("A");
  expect(first.status).toBe(200);
  expect(await first.json()).toEqual(board);
  expect(first.headers.get("cache-control")).toBe("no-store");
  const header = first.headers.get("set-cookie");
  for (const flag of [
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=3600",
    "Path=/api",
  ])
    expect(header).toContain(flag);
  expect(header).not.toContain("Secure");
  expect(header).not.toContain("Domain=");
  const second = await login("B", cookieOf(first));
  const third = await login("warden", cookieOf(second));
  expect(cookieOf(second)).not.toBe(cookieOf(first));
  expect(cookieOf(third)).not.toBe(cookieOf(second));
  const current = await read(cookieOf(third));
  expect(current.status).toBe(200);
  expect(current.headers.get("cache-control")).toBe("no-store");
  expect(await current.json()).toEqual(board);
  await login("A");
  const ids = store.read.mock.calls.map(([id]) => z.uuidv4().parse(id));
  expect(ids).toHaveLength(5);
  expect(new Set(ids.slice(0, 4)).size).toBe(1);
  expect(ids[0]).not.toBe(ids[4]);
});

it("uses Secure for an HTTPS origin even behind TLS termination", async () => {
  const { login } = await boot("https://example.org");
  expect((await login("A")).headers.get("set-cookie")).toContain("Secure");
});

it("requires a valid signed session and ignores invalid cookies on fresh login", async () => {
  const { app, login, read, store } = await boot();
  const original = cookieOf(await login("A"));
  const signed = (payload: string) =>
    "relay=" + encodeURIComponent(app.signCookie(payload));
  const expired = signed([randomUUID(), "B", Date.now() - 1].join(":"));
  for (const cookie of [
    "",
    original + "x",
    "relay=unverified",
    signed("broken"),
    signed([randomUUID(), "admin", Date.now() + 60000].join(":")),
    expired,
  ]) {
    await expectError(await read(cookie), 401, "Choose a role to continue");
  }
  expect(store.read).toHaveBeenCalledTimes(1);
  await login("B", original + "x");
  await login("B", expired);
  expect(new Set(store.read.mock.calls.map(([id]) => id)).size).toBe(3);
});
