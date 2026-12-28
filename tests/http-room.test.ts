import { randomUUID } from "node:crypto";
import { expect, it, vi, onTestFinished } from "vitest";
import { z } from "zod";
import { board, boot, cookieOf, expectError } from "./http-helpers.js";

async function room() {
  const api = await boot();
  const solo = cookieOf(await api.login("warden"));
  const privateBoard = { ...board, internal: "hidden" };
  api.store.openLive.mockResolvedValue(privateBoard);
  api.store.read.mockResolvedValue(privateBoard);
  const created = await api.post("/api/room", {}, solo);
  expect(created.status).toBe(201);
  expect(created.headers.get("cache-control")).toBe("no-store");
  const body: unknown = await created.json();
  const { invites } = z
    .object({ invites: z.strictObject({ A: z.base64url(), B: z.base64url() }) })
    .parse(body);
  expect(body).toEqual({ board, invites });
  const id = z.uuidv4().parse(api.store.openLive.mock.calls[0]?.[0]);
  expect(id).not.toBe(api.store.read.mock.calls[0]?.[0]);
  const join = (token: string) => api.post("/api/join", { token });
  return { ...api, id, invites, warden: cookieOf(created), join };
}

it("binds all three cookies to one new board and keeps role selection solo", async () => {
  const { login, post, read, store, id, invites, warden, join } = await room();
  const advance = { kind: "advance" };
  await post("/api/action", advance, warden);
  expect(store.act).toHaveBeenCalledWith(id, "warden", advance);
  const cookies = [warden];
  for (const role of ["A", "B"] as const) {
    const joined = await join(invites[role]);
    expect(joined.status).toBe(200);
    expect(await joined.json()).toEqual({ board, role });
    expect(store.read).toHaveBeenLastCalledWith(id);
    const cookie = cookieOf(joined);
    cookies.push(cookie);
    const book = { kind: "book", slot: "2" };
    await post("/api/action", book, cookie);
    expect(store.act).toHaveBeenLastCalledWith(id, role, book);
    await expectError(
      await post("/api/action", advance, cookie),
      403,
      "This role cannot perform that action",
    );
  }
  for (const cookie of cookies) {
    await read(cookie);
    expect(store.read).toHaveBeenLastCalledWith(id);
    await login("warden", cookie);
    expect(store.read).not.toHaveBeenLastCalledWith(id);
  }
  await post("/api/room", {}, warden);
  expect(store.openLive).toHaveBeenCalledTimes(2);
  expect(store.openLive).not.toHaveBeenLastCalledWith(id);
});

it("requires a warden, an empty object and live storage to create a room", async () => {
  const { login, post, store } = await boot();
  const student = cookieOf(await login("A"));
  const host = cookieOf(await login("warden"));
  await expectError(
    await post("/api/room", {}),
    401,
    "Choose a role to continue",
  );
  await expectError(
    await post("/api/room", {}, student),
    403,
    "This role cannot perform that action",
  );
  await expectError(
    await post("/api/room", { id: randomUUID() }, host),
    400,
    "Invalid request",
  );
  expect(store.openLive).not.toHaveBeenCalled();
  store.openLive.mockRejectedValue(new Error("private"));
  await expectError(
    await post("/api/room", {}, host),
    500,
    "Internal server error",
  );
  Reflect.deleteProperty(store, "openLive");
  await expectError(await post("/api/room", {}, host), 404, "Not found");
});

it("rejects changed, wrong-audience and non-student claims before storage", async () => {
  const { app, post, store, warden, read, invites, join, id } = await room();
  const signed = Buffer.from(invites.A, "base64url").toString();
  await expectError(
    await read("relay=" + encodeURIComponent(signed)),
    401,
    "Choose a role to continue",
  );
  const encode = (value: string) => Buffer.from(value).toString("base64url");
  for (const token of [
    invites.A + "!",
    encode(signed.replace(":A:", ":B:")),
    encode(decodeURIComponent(warden.slice("relay=".length))),
    encode(app.signCookie(`invite:${id}:warden:${String(Date.now() + 60000)}`)),
  ])
    await expectError(await join(token), 401, "Invalid or expired invite");
  for (const body of [
    {},
    { token: 123 },
    { token: invites.A, role: "B" },
    { token: invites.A, id },
  ])
    await expectError(await post("/api/join", body), 400, "Invalid request");
  expect(store.read).toHaveBeenCalledTimes(1);
  store.read.mockRejectedValue(new Error("private"));
  await expectError(await join(invites.A), 500, "Internal server error");
});

it("allows reuse until ten minutes and preserves previously joined sessions", async () => {
  const start = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  onTestFinished(() => {
    clock.mockRestore();
  });
  const { join, invites, read } = await room();
  const cookie = cookieOf(await join(invites.A));
  clock.mockReturnValue(start + 599999);
  expect((await join(invites.A)).status).toBe(200);
  clock.mockReturnValue(start + 600000);
  await expectError(await join(invites.B), 401, "Invalid or expired invite");
  expect((await read(cookie)).status).toBe(200);
});

it("allows three clients behind one IP to poll twice the expected rate independently of writes", async () => {
  const { warden, join, invites, read, post, login } = await room();
  const cookies = [
    warden,
    cookieOf(await join(invites.A)),
    cookieOf(await join(invites.B)),
  ];
  for (let i = 0; i < 60; i++) {
    for (const cookie of cookies) {
      const response = await read(cookie);
      expect(response.status).toBe(200);
      await response.body?.cancel();
    }
  }
  await expectError(await read(warden), 429, "Too many requests");
  expect((await read(cookieOf(await login("A")))).status).toBe(200);
  expect((await post("/api/action", { kind: "advance" }, warden)).status).toBe(
    200,
  );
});
