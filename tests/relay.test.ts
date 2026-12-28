import { randomBytes } from "node:crypto";
import { expect, it, onTestFinished } from "vitest";
import { createStore } from "../server/store.js";
import { createApp } from "../server/app.js";
import { loadConfig } from "../server/config.js";
import { publicBoard } from "../server/http/board.js";
import { cookieOf } from "./http-helpers.js";
import { pool } from "./store-database.js";

async function replicas() {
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
  return Promise.all([replica(), replica()]);
}

it("serializes two HTTP servers racing for Court 2 and hands off the missed booking", async () => {
  const [left, right] = await replicas();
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

it("commits exactly one version of a contested evening across independent servers", async () => {
  const [desk, phone] = await replicas();
  const created = await desk("evening", {});
  const cookie = cookieOf(created);
  const snapshot = publicBoard.parse(
    ((await created.json()) as { board: unknown }).board,
  );
  const revision = snapshot.evening?.revision;
  expect(revision).toBe(4);
  const publish = { kind: "publish", revision };
  const race = await Promise.all([
    desk("action", publish, cookie),
    phone("action", publish, cookie),
  ]);
  expect(race.map((response) => response.status).sort()).toEqual([200, 409]);
  const read = async () =>
    publicBoard.parse(
      ((await (await phone("resume", {}, cookie)).json()) as { board: unknown })
        .board,
    );
  const board = await read();
  expect(board.evening?.revision).toBe(5);
  expect(
    board.events.filter((event) =>
      event.text.includes("posted the evening list"),
    ),
  ).toHaveLength(1);
  expect(board.slots.map((s) => s.holder)).toEqual(["B", "A", "Mira"]);
  const frozen = board.evening?.result;
  expect(
    frozen?.decisions.filter((decision) => decision.firstFree),
  ).toHaveLength(2);
  expect(frozen?.decisions.filter((decision) => decision.slot)).toHaveLength(3);
  const close = await desk(
    "action",
    { kind: "close", slot: "c2-18", reason: "Net post loose" },
    cookie,
  );
  expect(close.status).toBe(200);
  const later = await read();
  expect(later.slots.map((s) => s.holder)).toEqual([null, "A", "Mira"]);
  expect(later.evening?.result).toEqual(frozen);
});
