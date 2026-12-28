import assert from "node:assert/strict";
import type { Pool, PoolClient } from "pg";
import {
  Conflict,
  type Board,
  type Command,
  type Role,
  type Store,
} from "../src/domain/contract.js";
import { initialBoard, eveningBoard } from "../src/domain/seed.js";
import { applyCommand, reconcileLive } from "../src/domain/booking.js";
import {
  editsRequests,
  insertEvening,
  loadEvening,
  saveEvening,
} from "./store/evening.js";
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

async function lockBoard(
  client: PoolClient,
  session: string,
  opening?: "live" | { shared: boolean },
) {
  const live = opening === "live";
  const board =
    typeof opening === "object" ? eveningBoard(opening.shared) : initialBoard();
  const created = await client.query(
    "INSERT INTO demo_sessions (id, minute, live) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [session, board.minute, live],
  );
  if (created.rowCount === 1) {
    await insertSlots(client, session, board.slots);
    if (board.evening) {
      await insertEvening(client, session, board.evening);
      await appendEvents(client, session, board.events);
    } else await saveSlots(client, session, board.slots);
    return { board, live, nextTickAt: null };
  }
  if (opening) throw new Conflict("Demo already exists.");
  // A competing first insert must commit before we take this fresh snapshot.
  const locked = await client.query<{
    minute: number;
    live: boolean;
    evening: boolean;
    nextTickAt: number | null;
  }>(
    `SELECT minute, live, next_tick_at::float8 AS "nextTickAt",
            EXISTS (SELECT 1 FROM evening_rooms WHERE session_id = $1) AS evening
      FROM demo_sessions WHERE id = $1 FOR UPDATE`,
    [session],
  );
  const row = locked.rows[0];
  assert(row, "Demo session disappeared");
  const saved = await loadBoard(client, session, row.minute);
  if (row.evening) saved.evening = await loadEvening(client, session);
  return { board: saved, live: row.live, nextTickAt: row.nextTickAt };
}

interface Action {
  actor: Role;
  input: Command;
}

interface Change {
  before: Board;
  after: Board;
  input?: Command;
}

async function saveClock(
  client: PoolClient,
  session: string,
  { before, after }: Change,
) {
  if (
    before.minute !== after.minute ||
    before.live?.nextTickAt !== after.live?.nextTickAt
  ) {
    await client.query(
      "UPDATE demo_sessions SET minute = $2, next_tick_at = $3 WHERE id = $1",
      [session, after.minute, after.live?.nextTickAt ?? null],
    );
  }
}

async function persist(client: PoolClient, session: string, change: Change) {
  const { before, after, input } = change;
  const slots =
    !input || !("slot" in input)
      ? after.slots
      : after.slots.filter((slot) => slot.id === input.slot);
  if (!editsRequests(input)) await saveSlots(client, session, slots);
  await saveClock(client, session, change);
  if (input?.kind === "close") {
    await client.query(
      "UPDATE court_slots SET closed = $3 WHERE session_id = $1 AND id = $2",
      [session, input.slot, input.reason.trim()],
    );
  }
  await appendEvents(client, session, after.events.slice(before.events.length));
  await saveEvening(client, session, change);
  after.events = after.events.slice(-historyLimit);
  return after;
}

/** Sample time only after acquiring the lock, including when another replica was ahead. */
export function createStore(pool: Pool, now: () => number = Date.now): Store {
  function catchUp(board: Board, nextTickAt: number | null) {
    board.live = { nextTickAt, serverNow: now() };
    return reconcileLive(board, board.live.serverNow);
  }

  function openLive(session: string, scenario?: "handoff") {
    return transaction(pool, async (client) => {
      const { board } = await lockBoard(client, session, "live");
      const before = catchUp(board, null);
      if (!scenario) return before;
      const slot = "c2-18";
      const booked = applyCommand(before, "A", { kind: "book", slot });
      const after = applyCommand(booked, "B", { kind: "queue", slot });
      return persist(client, session, { before, after });
    });
  }

  async function run(session: string, action?: Action) {
    const result = await transaction(pool, async (client) => {
      const { board, live, nextTickAt } = await lockBoard(client, session);
      const before = live ? catchUp(board, nextTickAt) : board;
      const elapsed = before.minute !== board.minute;
      if (elapsed)
        await persist(client, session, { before: board, after: before });
      if (!action) return before;
      try {
        const after = applyCommand(before, action.actor, action.input);
        return await persist(client, session, {
          before,
          after,
          input: action.input,
        });
      } catch (error) {
        // Commit due ticks even if they invalidated the incoming command.
        if (elapsed && error instanceof Conflict) return error;
        throw error;
      }
    });
    if (result instanceof Conflict) throw result;
    return result;
  }
  return {
    openLive,
    openEvening: (session, shared) =>
      transaction(pool, async (client) => {
        const { board } = await lockBoard(client, session, { shared });
        return board;
      }),
    read: (session) => run(session),
    act: (session, actor, input) => run(session, { actor, input }),
  };
}
