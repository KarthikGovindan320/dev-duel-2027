import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createStore, migrate } from "../server/store.js";
import { applyCommand } from "../src/domain/booking.js";
import {
  BookingConflict,
  Conflict,
  type Board,
} from "../src/domain/contract.js";
import { eveningBoard } from "../src/domain/seed.js";
import { pool } from "./store-database.js";

const six = "c2-18";
const seven = "c2-19";
const eight = "c2-20";
const sample = eveningBoard(false);
const publish = { kind: "publish", revision: 4 } as const;
const posted = applyCommand(sample, "warden", publish);
const advance = { kind: "advance" } as const;
const close = { kind: "close", slot: six, reason: "Broken net" } as const;

it.each([false, true])(
  "seeds shared=%s once with ordered events and no automatic clock",
  async (shared) => {
    const id = randomUUID();
    const store = createStore(pool, () => 0);
    const expected = eveningBoard(shared);
    const opened = await store.openEvening?.(id, shared);
    expect(opened).toStrictEqual(expected);
    opened?.evening?.entries.splice(0);
    const replica = createStore(pool, () => 1_000_000);
    await expect(replica.openEvening?.(id, !shared)).rejects.toThrow(Conflict);
    await expect(replica.openLive?.(id)).rejects.toThrow(Conflict);
    await expect(replica.act(id, "warden", advance)).rejects.toThrow(
      BookingConflict,
    );
    expect(await replica.read(id)).toStrictEqual(expected);
  },
);

it("leaves regular and timed bookings intact across migration and refused conversion", async () => {
  const store = createStore(pool, () => 0);
  for (const live of [false, true]) {
    const id = randomUUID();
    if (live) await store.openLive?.(id);
    const booked = await store.act(id, "A", { kind: "book", slot: six });
    await migrate(pool);
    await expect(store.openEvening?.(id, true)).rejects.toThrow(Conflict);
    expect(await store.read(id)).toStrictEqual(booked);
  }
});

it("persists normalized hours, amended priority and withdrawal even after a stale retry", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, true);
  await store.act(id, "A", {
    kind: "request",
    choices: [eight, six],
    revision: 0,
  });
  await store.act(id, "warden", {
    kind: "walkin",
    student: "Dev",
    choices: [six],
    revision: 1,
  });
  await store.act(id, "A", {
    kind: "request",
    choices: [seven, six],
    revision: 2,
  });
  expect((await store.read(id)).evening?.entries).toEqual([
    { student: "Dev", choices: [six] },
    { student: "A", choices: [six, seven] },
  ]);
  const withdrawn = await store.act(id, "warden", {
    kind: "walkin",
    student: "Dev",
    choices: [],
    revision: 3,
  });
  await expect(
    store.act(id, "warden", { ...publish, revision: 3 }),
  ).rejects.toThrow(/list changed/);
  expect(await store.read(id)).toStrictEqual(withdrawn);
  expect(withdrawn.evening?.entries).toEqual([
    { student: "A", choices: [six, seven] },
  ]);
  await store.act(id, "A", { kind: "request", choices: [], revision: 4 });
  expect((await store.read(id)).evening?.entries).toEqual([]);
});

async function race(id: string, actions: Promise<Board>[]) {
  const results = await Promise.allSettled(actions);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(
    BookingConflict,
  );
  const saved = await createStore(pool).read(id);
  expect(saved).toStrictEqual(
    results.find((r) => r.status === "fulfilled")?.value,
  );
  return saved;
}

it("accepts one simultaneous request per revision and lets the other phone retry", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, true);
  const request = { kind: "request" as const, choices: [six], revision: 0 };
  const first = await race(id, [
    store.act(id, "A", request),
    createStore(pool).act(id, "B", request),
  ]);
  expect(first.events).toHaveLength(1);
  const winner = first.evening?.entries[0]?.student;
  const next = winner === "A" ? "B" : "A";
  await store.act(id, next, { ...request, revision: 1 });
  await store.act(id, "warden", { ...publish, revision: 2 });
  expect((await store.read(id)).slots[0]).toMatchObject({
    holder: winner,
    queue: [next],
  });
});

it("posts once across replicas and keeps the receipts through promotion, desk check-in and closure", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, false);
  expect(
    await race(id, [
      store.act(id, "warden", publish),
      createStore(pool).act(id, "warden", publish),
    ]),
  ).toStrictEqual(posted);
  await expect(
    store.act(id, "warden", { ...publish, revision: 5 }),
  ).rejects.toThrow(/already/);
  for (let i = 0; i < 4; i++) await store.act(id, "warden", advance);
  const checked = await store.act(id, "warden", {
    kind: "desk",
    student: "Dev",
    operation: "checkin",
    revision: 9,
  });
  expect(checked.slots[0]).toMatchObject({ holder: "Dev", checkedIn: true });
  expect(await store.read(id)).toStrictEqual(checked);
  const closed = await store.act(id, "warden", close);
  expect(closed.slots[0]).toMatchObject({ holder: null, closed: close.reason });
  await expect(store.openEvening?.(id, false)).rejects.toThrow(Conflict);
  const saved = await createStore(pool).read(id);
  expect(saved).toStrictEqual(closed);
  expect(saved.evening).toEqual({ ...posted.evening, revision: 11 });
});

it("retains closed choices but excludes them at posting, including an unplaced receipt", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, false);
  await store.act(id, "warden", close);
  const posted = await store.act(id, "warden", { ...publish, revision: 5 });
  expect(posted.evening?.entries).toEqual(sample.evening?.entries);
  expect(posted.evening?.result?.open).toEqual([seven, eight]);
  expect(posted.evening?.result?.decisions[2]).toEqual({
    student: "B",
    slot: null,
    standby: null,
    firstFree: null,
  });
  expect(await store.read(id)).toStrictEqual(posted);
});

it.each([[], [six, seven, eight]].map((hours) => ({ hours })))(
  "distinguishes publication with no requests from an unposted list after closing $hours",
  async ({ hours }) => {
    const id = randomUUID();
    const store = createStore(pool);
    await store.openEvening?.(id, true);
    for (const slot of hours) await store.act(id, "warden", { ...close, slot });
    await store.act(id, "warden", { ...publish, revision: hours.length });
    const saved = await store.read(id);
    expect(saved.evening?.result).toEqual({
      open: hours.length ? [] : [six, seven, eight],
      decisions: [],
    });
    await expect(
      store.act(id, "warden", { ...publish, revision: hours.length + 1 }),
    ).rejects.toThrow(/already/);
  },
);
