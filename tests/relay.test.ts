import { randomBytes } from "node:crypto";
import { expect, it, onTestFinished } from "vitest";
import { createStore } from "../server/store.js";
import { createApp } from "../server/app.js";
import { loadConfig } from "../server/config.js";
import { publicBoard } from "../server/http/board.js";
import { cookieOf } from "./http-helpers.js";
import { pool } from "./store-database.js";

it("serializes two HTTP servers racing for Court 2 and hands off the missed booking", async () => {
  const origin = "https://relay.example";
  const config = loadConfig({
    ORIGIN: origin,
    COOKIE_SECRET: randomBytes(32).toString("hex"),
    DATABASE_URL: "postgres://localhost/test",
  });
  async function replica() {
    const app = createApp(config, createStore(pool));
    onTestFinished(() => app.close());
    const url = await app.listen({ host: "127.0.0.1", port: 0 });
    return (path: string, body: unknown, cookie = "") =>
      fetch(url + "/api/" + path, {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
  }
  const [left, right] = await Promise.all([replica(), replica()]);
  const a = cookieOf(await left("login", { role: "A" }));
  const b = cookieOf(await right("login", { role: "B" }, a));
  const staff = cookieOf(await left("login", { role: "warden" }, b));
  const slot = "c2-18";
  const book = { kind: "book", slot };
  const [first, second] = await Promise.all([
    left("action", book, a),
    right("action", book, b),
  ]);
  expect([first.status, second.status].sort()).toEqual([201, 409]);
  const [waiting, actor] =
    first.status === 201 ? ([b, "B"] as const) : ([a, "A"] as const);
  const queued = await left("action", { kind: "queue", slot }, waiting);
  expect(queued.status).toBe(200);
  const tick = await right("action", { kind: "advance" }, staff);
  const after = publicBoard.parse(await tick.json());
  expect(after.slots.find((s) => s.id === slot)).toMatchObject({
    holder: actor,
    queue: [],
    deadline: 1100,
  });
  const checked = await left("action", { kind: "checkin", slot }, waiting);
  const board = publicBoard.parse(await checked.json());
  expect(board.slots.find((s) => s.id === slot)).toMatchObject({
    holder: actor,
    checkedIn: true,
  });
  expect(
    board.events.filter((e) => e.text.includes("booked the slot")),
  ).toHaveLength(1);
  const closure = await right(
    "action",
    { kind: "close", slot, reason: "Roof leak" },
    staff,
  );
  expect(
    publicBoard.parse(await closure.json()).slots.find((s) => s.id === slot),
  ).toMatchObject({ holder: null, closed: "Roof leak" });
});
