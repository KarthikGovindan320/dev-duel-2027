import { randomUUID } from "node:crypto";
import { pool } from "./store-database.js";
import { describe, expect, it } from "vitest";
import { createStore } from "../server/store.js";
import { historyLimit } from "../server/store/rows.js";
import { Conflict } from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";
import { memoryStore } from "./store-memory.js";

const slot = "c2-18";
const book = { kind: "book", slot } as const;
const queue = { kind: "queue", slot } as const;
const advance = { kind: "advance" } as const;

describe.each([
  { name: "memory", create: memoryStore },
  { name: "PostgreSQL", create: () => createStore(pool) },
])("$name store", ({ create }) => {
  it("seeds once, keeps sessions private and returns detached snapshots", async () => {
    const store = create();
    const id = randomUUID();
    const start = await store.read(id);
    expect(start).toEqual(initialBoard());
    start.slots.splice(0);
    const booked = await store.act(id, "A", book);
    expect(booked.slots[1]?.holder).toBe("A");
    expect(await store.read(randomUUID())).toEqual(initialBoard());
    expect(await store.read(id)).toEqual(booked);
  });

  it("persists a handoff and check-in, with no trace of rejected actions", async () => {
    const store = create();
    const id = randomUUID();
    await store.act(id, "A", book);
    await store.act(id, "B", queue);
    const promoted = await store.act(id, "warden", advance);
    expect(promoted.slots[1]).toMatchObject({
      holder: "B",
      deadline: 1100,
      queue: [],
    });
    expect(await store.read(id)).toEqual(promoted);
    await expect(store.act(id, "A", { kind: "checkin", slot })).rejects.toThrow(
      Conflict,
    );
    const checked = await store.act(id, "B", { kind: "checkin", slot });
    expect(checked.events.slice(0, -1)).toEqual(promoted.events);
    const later = await store.act(id, "warden", advance);
    expect(later.slots[1]).toMatchObject({
      holder: "B",
      deadline: null,
      checkedIn: true,
    });
    expect(await store.read(id)).toEqual(later);
  });

  it("keeps queue order across reads, withdrawals and promotion", async () => {
    const store = create();
    const id = randomUUID();
    const join = { ...queue, slot: "c2-19" };
    await store.act(id, "B", join);
    await store.act(id, "A", join);
    expect((await store.read(id)).slots[3]?.queue).toEqual(["Isha", "B", "A"]);
    await store.act(id, "B", { kind: "cancel", slot: join.slot });
    for (let i = 0; i < 7; i++) await store.act(id, "warden", advance);
    expect((await store.read(id)).slots[3]).toMatchObject({
      holder: "Isha",
      queue: ["A"],
      deadline: 1160,
    });
  });

  it("retains the reason after closure and releases both participants", async () => {
    const store = create();
    const id = randomUUID();
    const reason = "Walk-ins at 6 — desk's request 🏸";
    await store.act(id, "A", book);
    await store.act(id, "B", queue);
    const closed = await store.act(id, "warden", {
      kind: "close",
      slot,
      reason,
    });
    expect(closed.slots[1]).toMatchObject({
      closed: reason,
      holder: null,
      queue: [],
    });
    expect(closed.events.at(-1)?.text).toContain(reason);
    expect(await store.read(id)).toEqual(closed);
    await store.act(id, "B", { ...book, slot: "c1-19" });
    await store.act(id, "A", { ...queue, slot: "c1-19" });
  });
});

it("commits one winner across concurrent first access and same-student races", async () => {
  for (const [actor, otherSlot] of [
    ["B", slot],
    ["A", "c1-19"],
  ] as const) {
    const id = randomUUID();
    const results = await Promise.allSettled([
      createStore(pool).act(id, "A", book),
      createStore(pool).act(id, actor, { kind: "book", slot: otherSlot }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const loser = results.find((r) => r.status === "rejected");
    expect(loser?.reason).toBeInstanceOf(Conflict);
    const saved = await createStore(pool).read(id);
    expect(saved.events).toHaveLength(1);
    expect(saved).toEqual(results.find((r) => r.status === "fulfilled")?.value);
  }
});

it("serializes simultaneous ticks without losing a deadline or duplicating an event", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.act(id, "A", book);
  await store.act(id, "B", queue);
  await Promise.all([
    store.act(id, "warden", advance),
    store.act(id, "warden", advance),
  ]);
  const saved = await store.read(id);
  expect(saved.minute).toBe(1100);
  expect(saved.slots[1]).toMatchObject({ holder: null, queue: [] });
  expect(saved.events.map((event) => event.minute)).toEqual([
    1080, 1080, 1090, 1090, 1090, 1100, 1100,
  ]);
});

it("enforces unique claims, places, fixed slots and scoped references in SQL", async () => {
  const id = randomUUID();
  await createStore(pool).act(id, "A", book);
  const insert =
    "INSERT INTO court_claims (session_id,slot_id,student,place,deadline) VALUES ($1,$2,$3,$4,$5)";
  for (const [target, student, place, deadline, code] of [
    ["c1-19", "A", 0, 1150, "23505"],
    [slot, "B", 0, 1090, "23505"],
    [slot, "B", 1, 1090, "23514"],
    ["unknown", "B", 0, 1090, "23503"],
    ["c1-19", "B", 1, null, "23503"],
    [slot, "B", 2, null, "23503"],
  ]) {
    await expect(
      pool.query(insert, [id, target, student, place, deadline]),
    ).rejects.toMatchObject({ code });
  }
  await expect(
    pool.query(
      "INSERT INTO court_slots (session_id,id,court,starts,ends) VALUES ($1,'another','Court 2',1080,1140)",
      [id],
    ),
  ).rejects.toMatchObject({ code: "23505" });
});

it("rolls back the booking if the event insert fails", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.read(id);
  await pool.query(
    "ALTER TABLE court_events ADD CONSTRAINT reject_event CHECK (false) NOT VALID",
  );
  try {
    await expect(store.act(id, "A", book)).rejects.toMatchObject({
      code: "23514",
    });
    expect(await store.read(id)).toEqual(initialBoard());
  } finally {
    await pool.query("ALTER TABLE court_events DROP CONSTRAINT reject_event");
  }
});

it("bounds the returned activity without overwriting older events", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  for (let i = 0; i < historyLimit; i++)
    await store.act(id, "A", i % 2 === 0 ? book : { kind: "cancel", slot });
  const next = await store.act(id, "A", book);
  expect(next.events).toHaveLength(historyLimit);
  expect(next.events[0]?.text).toContain("cancelled");
  expect(await store.read(id)).toEqual(next);
  const all = await pool.query(
    "SELECT id FROM court_events WHERE session_id=$1",
    [id],
  );
  expect(all.rowCount).toBe(historyLimit + 1);
});
