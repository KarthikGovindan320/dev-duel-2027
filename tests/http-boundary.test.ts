import { expect, it } from "vitest";
import { board, boot, cookieOf, expectError } from "./http-helpers.js";

it("rejects foreign and missing origins and unknown login or query fields", async () => {
  const { url, post, store } = await boot();
  for (const headers of [{}, { origin: "https://example.org" }]) {
    await expectError(
      await fetch(url + "/api/login", { method: "POST", headers }),
      403,
      "Invalid origin",
    );
  }
  await expectError(
    await fetch(url + "/api/board", { headers: { origin: "null" } }),
    403,
    "Invalid origin",
  );
  for (const input of [
    null,
    [],
    {},
    { role: "admin" },
    { role: "A", session: "client-selected" },
  ]) {
    await expectError(await post("/api/login", input), 400, "Invalid request");
  }
  await expectError(
    await post("/api/login?actor=B", { role: "A" }),
    400,
    "Invalid request",
  );
  expect(store.read).not.toHaveBeenCalled();
});

it("uses safe errors for unknown paths, malformed requests, unsupported media and oversized JSON", async () => {
  const { url, origin, store } = await boot();
  function send(body: string, type = "application/json") {
    return fetch(url + "/api/login", {
      method: "POST",
      headers: { origin, "content-type": type },
      body,
    });
  }
  await expectError(await fetch(url + "/api/private"), 404, "Not found");
  await expectError(await fetch(url + "/api/%ZZ"), 400, "Invalid request");
  await expectError(await send("{"), 400, "Invalid request");
  await expectError(await send(""), 400, "Invalid request");
  await expectError(
    await send('{"role":"A"}', "text/plain"),
    415,
    "Expected application/json",
  );
  await expectError(
    await send("x".repeat(4097)),
    413,
    "Request body too large",
  );
  expect(store.read).not.toHaveBeenCalled();
});

it("returns only public board fields and never leaks storage errors or grants failed logins", async () => {
  const { store, login, read } = await boot();
  const privateBoard = {
    ...board,
    session: "private",
    events: board.events.map((entry) => ({ ...entry, userId: 42 })),
    slots: board.slots.map((slot) => ({ ...slot, internalId: 32 })),
  };
  store.read.mockResolvedValue(privateBoard);
  const response = await login("A");
  expect(await response.json()).toEqual(board);
  expect(await (await read(cookieOf(response))).json()).toEqual(board);
  const failure = Object.assign(new Error("database failure"), {
    statusCode: 400,
    headers: { "x-private": "secret" },
  });
  store.read.mockRejectedValue(failure);
  const failed = await login("A");
  await expectError(failed, 500, "Internal server error");
  expect(failed.headers.has("x-private")).toBe(false);
  await expectError(
    await read(cookieOf(response)),
    500,
    "Internal server error",
  );
});

it("bounds session creation across API routes per IP and returns Retry-After", async () => {
  const { url, login, post, store } = await boot();
  const asset = await fetch(url + "/missing-asset");
  expect(asset.headers.get("x-ratelimit-limit")).toBe("1200");
  await asset.body?.cancel();
  const cookie = cookieOf(await login("A"));
  for (let index = 1; index < 120; index++) {
    const response = await login("A", cookie);
    expect(response.status).toBe(200);
    await response.body?.cancel();
  }
  const limited = await post("/api/join", { token: "invalid" }, cookie);
  await expectError(limited, 429, "Too many requests");
  expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(store.read).toHaveBeenCalledTimes(120);
  const action = await post(
    "/api/action",
    { kind: "checkin", slot: "2" },
    cookie,
  );
  expect(action.status).toBe(200);
});

it("keeps check-ins available to other signed roles and rooms on one network", async () => {
  const { login, post, store } = await boot();
  const first = cookieOf(await login("A"));
  const sameRoom = cookieOf(await login("B", first));
  const second = cookieOf(await login("A"));
  const submit = (cookie: string) =>
    post("/api/action", { kind: "checkin", slot: "2" }, cookie);
  for (let index = 0; index < 60; index++) {
    const response = await submit(first);
    expect(response.status).toBe(200);
    await response.body?.cancel();
  }
  await expectError(await submit(first), 429, "Too many requests");
  for (const cookie of [sameRoom, second])
    expect((await submit(cookie)).status).toBe(200);
  expect(store.act).toHaveBeenCalledTimes(62);
});
