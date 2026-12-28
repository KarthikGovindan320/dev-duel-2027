import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createStore } from "../server/store.js";
import { publicBoard } from "../server/http/board.js";
import { Conflict } from "../src/domain/contract.js";
import { pool } from "./store-database.js";
import { memoryStore } from "./store-memory.js";

const slot = "c2-18";
const book = { kind: "book", slot } as const;
const checkin = { kind: "checkin", slot } as const;
const start = 1_800_000_000_000;

describe.each([
  { name: "memory", create: memoryStore },
  { name: "PostgreSQL", create: (now: () => number) => createStore(pool, now) },
])("$name live clock", ({ create }) => {
  function room() {
    let time = start;
    const store = create(() => time);
    const id = randomUUID();
    return {
      store,
      id,
      setTime: (offset: number) => {
        time = start + offset;
      },
    };
  }

  it("waits through joins and rejected bookings, strips private fields and refuses manual ticks", async () => {
    const { store, id, setTime } = room();
    const opened = await store.openLive?.(id);
    expect(opened?.live).toEqual({ serverNow: start, nextTickAt: null });
    expect(
      publicBoard.parse({
        ...opened,
        live: { ...opened?.live, private: true },
      }),
    ).toEqual(opened);
    await expect(store.openLive?.(id)).rejects.toThrow(Conflict);
    await expect(store.act(id, "warden", { kind: "advance" })).rejects.toThrow(
      Conflict,
    );
    await expect(
      store.act(id, "A", { ...book, slot: "c1-18" }),
    ).rejects.toThrow(Conflict);
    await store.act(id, "B", { kind: "queue", slot: "c2-19" });
    setTime(500_000);
    expect(await store.read(id)).toMatchObject({
      minute: 1080,
      live: { serverNow: start + 500_000, nextTickAt: null },
    });
    expect((await store.act(id, "A", book)).live?.nextTickAt).toBe(
      start + 520_000,
    );
    setTime(519_999);
    expect((await store.read(id)).minute).toBe(1080);
  });

  it("commits the promotion before rejecting the expired holder at the exact deadline", async () => {
    const { store, id, setTime } = room();
    await store.openLive?.(id);
    await store.act(id, "A", book);
    await store.act(id, "B", { kind: "queue", slot });
    setTime(20_000);
    await expect(store.act(id, "A", checkin)).rejects.toThrow(Conflict);
    // Moving the clock back exposes a rollback that a second catch-up would hide.
    setTime(19_999);
    const saved = await store.read(id);
    expect(saved.minute).toBe(1090);
    expect(saved.slots[1]).toMatchObject({ holder: "B", deadline: 1100 });
    expect(saved.events).toHaveLength(5);
    setTime(21_000);
    await store.act(id, "B", checkin);
    setTime(40_000);
    expect((await store.read(id)).slots[1]).toMatchObject({
      holder: "B",
      checkedIn: true,
    });
  });

  it("catches up all deadlines on a successful write and ends even after a long gap", async () => {
    const { store, id, setTime } = room();
    await store.openLive?.(id);
    await store.act(id, "A", book);
    await store.act(id, "B", { kind: "queue", slot });
    setTime(45_000);
    const again = await store.act(id, "A", book);
    expect(again.minute).toBe(1100);
    expect(again.live?.nextTickAt).toBe(start + 60_000);
    expect(again.events.map((e) => e.minute)).toEqual([
      1080, 1080, 1090, 1090, 1090, 1100, 1100, 1100,
    ]);
    setTime(1_000_000);
    const end = await store.read(id);
    expect(end.minute).toBe(1200);
    expect(end.live?.nextTickAt).toBeNull();
    expect(end.events.filter((e) => e.text.includes("Automatic"))).toHaveLength(
      12,
    );
    expect(await store.read(id)).toEqual(end);
  });
});

it("serializes late readers across replicas and keeps every event beyond the response limit", async () => {
  const id = randomUUID();
  const writer = createStore(pool, () => start);
  await writer.openLive?.(id);
  for (let i = 0; i < 30; i++)
    await writer.act(id, "A", i % 2 === 0 ? book : { kind: "cancel", slot });
  const readers = await Promise.all(
    Array.from({ length: 4 }, () =>
      createStore(pool, () => start + 60_000).read(id),
    ),
  );
  for (const board of readers) {
    expect(board).toEqual(readers[0]);
    expect(board.minute).toBe(1110);
    expect(board.events).toHaveLength(30);
  }
  expect(
    (await pool.query("SELECT id FROM court_events WHERE session_id=$1", [id]))
      .rowCount,
  ).toBe(33);
});

it("seeds the one-phone demo in a single transaction and uses the normal clock and check-in rules", async () => {
  let time = start;
  const id = randomUUID();
  const store = createStore(pool, () => time);
  const rehearsal = await store.openLive?.(id, "handoff");
  expect(rehearsal?.slots[1]).toMatchObject({
    holder: "A",
    queue: ["B"],
    deadline: 1090,
  });
  expect(rehearsal?.events).toHaveLength(2);
  expect(rehearsal?.live?.nextTickAt).toBe(start + 20_000);
  const otherReplica = createStore(pool, () => time);
  expect(await otherReplica.read(id)).toEqual(rehearsal);
  await expect(otherReplica.act(id, "B", checkin)).rejects.toThrow(Conflict);
  time += 20_000;
  const result = await otherReplica.act(id, "B", checkin);
  expect(result.slots[1]).toMatchObject({
    holder: "B",
    queue: [],
    checkedIn: true,
  });
  expect(result.events.slice(2).map(({ text }) => text)).toEqual([
    "Automatic timer advanced the clock by 10 minutes.",
    "Court 2 (6:00 PM) — Student A missed check-in.",
    "Court 2 (6:00 PM) — Student B was promoted from the queue.",
    "Court 2 (6:00 PM) — Student B checked in.",
  ]);
});
