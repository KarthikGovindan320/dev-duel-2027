import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createStore } from "../server/store.js";
import { applyCommand } from "../src/domain/booking.js";
import { Conflict } from "../src/domain/contract.js";
import { eveningBoard } from "../src/domain/seed.js";
import { pool } from "./store-database.js";

const publish = { kind: "publish", revision: 4 } as const;

it("rolls back the posting minute, revision, claims, activity and open hours if one receipt fails", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  const sample = eveningBoard(false);
  await store.openEvening?.(id, false);
  await pool.query(
    "ALTER TABLE evening_receipts ADD CONSTRAINT reject_dev CHECK (student <> 'Dev') NOT VALID",
  );
  try {
    await expect(store.act(id, "warden", publish)).rejects.toMatchObject({
      code: "23514",
      constraint: "reject_dev",
    });
    expect(await createStore(pool).read(id)).toStrictEqual(sample);
    const partial = await pool.query(
      `SELECT session_id FROM evening_open_hours WHERE session_id = $1
       UNION ALL SELECT session_id FROM evening_receipts WHERE session_id = $1`,
      [id],
    );
    expect(partial.rowCount).toBe(0);
  } finally {
    await pool.query("ALTER TABLE evening_receipts DROP CONSTRAINT reject_dev");
  }
  await store.act(id, "warden", publish);
  expect(await store.read(id)).toStrictEqual(
    applyCommand(sample, "warden", publish),
  );
});

it("enforces distinct requests, scoped choices and one winner per posted hour", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, false);
  await store.act(id, "warden", publish);
  for (const [sql, code] of [
    ["INSERT INTO evening_requests VALUES ($1, 'Extra', 1)", "23505"],
    ["INSERT INTO evening_requests VALUES ($1, 'A', 5)", "23505"],
    ["INSERT INTO evening_choices VALUES ($1, 'A', 'c1-18')", "23503"],
    ["INSERT INTO evening_choices VALUES ($1, 'A', 'c2-18')", "23505"],
    [
      "UPDATE evening_receipts SET slot_id = 'c2-18', standby = NULL WHERE session_id = $1 AND student = 'Dev'",
      "23505",
    ],
    [
      "UPDATE evening_receipts SET standby = 'c2-19' WHERE session_id = $1 AND student = 'Dev'",
      "23503",
    ],
    [
      "DELETE FROM evening_open_hours WHERE session_id = $1 AND slot_id = 'c2-18'",
      "23503",
    ],
  ] as const) {
    await expect(pool.query(sql, [id])).rejects.toMatchObject({ code });
  }
  await pool.query("DELETE FROM demo_sessions WHERE id = $1", [id]);
  expect(
    (
      await pool.query("SELECT * FROM evening_receipts WHERE session_id = $1", [
        id,
      ])
    ).rowCount,
  ).toBe(0);
});

it("reads the stored comparison after a restart without recalculating or replacing it", async () => {
  const id = randomUUID();
  const store = createStore(pool);
  await store.openEvening?.(id, false);
  await store.act(id, "warden", publish);
  // Simulate an older matcher whose comparison differed for this request.
  const changed = await pool.query(
    "UPDATE evening_receipts SET first_free = NULL WHERE session_id = $1 AND student = 'A' AND first_free = 'c2-18'",
    [id],
  );
  expect(changed.rowCount).toBe(1);
  await createStore(pool).act(id, "warden", { kind: "advance" });
  const saved = await createStore(pool).read(id);
  expect(saved.evening?.result?.decisions[0]).toEqual({
    student: "A",
    slot: "c2-19",
    firstFree: null,
    standby: null,
  });
});

it("creates one room and one history when sample and shared openings race", async () => {
  const id = randomUUID();
  const results = await Promise.allSettled([
    createStore(pool).openEvening?.(id, false),
    createStore(pool).openEvening?.(id, true),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(
    Conflict,
  );
  const saved = await createStore(pool).read(id);
  expect(saved).toStrictEqual(eveningBoard(results[1].status === "fulfilled"));
});
