import assert from "node:assert/strict";
import type { Pool, PoolClient } from "pg";
import type { Board, Command, Role, Store } from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";
import { applyCommand } from "../src/domain/booking.js";
import { schema } from "./store/schema.js";
import {
  appendEvents,
  historyLimit,
  insertSlots,
  loadBoard,
  saveSlots,
} from "./store/rows.js";

async function transaction<T>(
  pool: Pool,
  run: (client: PoolClient) => Promise<T>,
) {
  const client = await pool.connect();
  let discard = true;
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    discard = false;
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    discard = false;
    throw error;
  } finally {
    client.release(discard);
  }
}

/** Serialize schema creation across replicas starting against an empty database. */
export async function migrate(pool: Pool): Promise<void> {
  await transaction(pool, async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('court-relay-schema'))",
    );
    await client.query(schema);
  });
}

async function lockBoard(client: PoolClient, session: string) {
  const board = initialBoard();
  const created = await client.query(
    "INSERT INTO demo_sessions (id, minute) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [session, board.minute],
  );
  if (created.rowCount === 1) {
    await insertSlots(client, session, board.slots);
    await saveSlots(client, session, board.slots);
    return board;
  }
  // A competing first insert must commit before we take this fresh snapshot.
  const locked = await client.query<{ minute: number }>(
    "SELECT minute FROM demo_sessions WHERE id = $1 FOR UPDATE",
    [session],
  );
  const row = locked.rows[0];
  assert(row, "Demo session disappeared");
  return loadBoard(client, session, row.minute);
}

interface Action {
  actor: Role;
  input: Command;
}

async function update(
  client: PoolClient,
  session: string,
  action?: Action,
): Promise<Board> {
  const before = await lockBoard(client, session);
  if (!action) return before;
  const { actor, input } = action;
  const after = applyCommand(before, actor, input);
  const slots =
    input.kind === "advance"
      ? after.slots
      : after.slots.filter((slot) => slot.id === input.slot);
  await saveSlots(client, session, slots);
  if (input.kind === "advance") {
    await client.query("UPDATE demo_sessions SET minute = $2 WHERE id = $1", [
      session,
      after.minute,
    ]);
  }
  if (input.kind === "close") {
    await client.query(
      "UPDATE court_slots SET closed = $3 WHERE session_id = $1 AND id = $2",
      [session, input.slot, input.reason.trim()],
    );
  }
  await appendEvents(client, session, after.events.slice(before.events.length));
  after.events = after.events.slice(-historyLimit);
  return after;
}

/** Run every read and command under the same session lock, including first access. */
export function createStore(pool: Pool): Store {
  return {
    read: (session) => transaction(pool, (client) => update(client, session)),
    act: (session, actor, input) =>
      transaction(pool, (client) => update(client, session, { actor, input })),
  };
}
