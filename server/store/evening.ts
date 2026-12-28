import assert from "node:assert/strict";
import type { PoolClient } from "pg";
import type { Board, Command } from "../../src/domain/contract.js";
import type {
  Entry,
  Evening,
  Publication,
} from "../../src/domain/allocation.js";

interface Room {
  shared: boolean;
  revision: number;
  published: boolean;
  open: string[];
}

/** Read after the session lock so a waiting replica sees the committed revision. */
export async function loadEvening(
  client: PoolClient,
  session: string,
): Promise<Evening> {
  const rooms = await client.query<Room>(
    `SELECT shared, revision, published, ARRAY(
       SELECT h.slot_id FROM evening_open_hours h
       JOIN court_slots s ON s.session_id = h.session_id AND s.id = h.slot_id
       WHERE h.session_id = $1 ORDER BY s.starts
     ) AS open
     FROM evening_rooms WHERE session_id = $1`,
    [session],
  );
  const room = rooms.rows[0];
  assert(room, "Evening room disappeared");
  const entries = await client.query<Entry>(
    `SELECT r.student, array_agg(c.slot_id ORDER BY s.starts) AS choices
     FROM evening_requests r
     JOIN evening_choices c USING (session_id, student)
     JOIN court_slots s ON s.session_id = c.session_id AND s.id = c.slot_id
     WHERE r.session_id = $1 GROUP BY r.position, r.student ORDER BY r.position`,
    [session],
  );
  const evening: Evening = {
    shared: room.shared,
    revision: room.revision,
    entries: entries.rows,
    result: null,
  };
  if (room.published) {
    const decisions = await client.query<Publication["decisions"][number]>(
      `SELECT student, slot_id AS slot, first_free AS "firstFree", standby
       FROM evening_receipts JOIN evening_requests USING (session_id, student)
       WHERE session_id = $1 ORDER BY position`,
      [session],
    );
    evening.result = { open: room.open, decisions: decisions.rows };
  }
  return evening;
}

// The desk has four names. Replace the short list in domain order on edits only.
async function insertRequests(
  client: PoolClient,
  session: string,
  entries: Entry[],
) {
  await client.query(
    `INSERT INTO evening_requests (session_id, student, position)
     SELECT $1, student, position FROM unnest($2::text[]) WITH ORDINALITY AS r(student, position)`,
    [session, entries.map((entry) => entry.student)],
  );
  await client.query(
    `INSERT INTO evening_choices (session_id, student, slot_id)
     SELECT $1, student, unnest(choices)
     FROM jsonb_to_recordset($2) AS r(student text, choices text[])`,
    [session, JSON.stringify(entries)],
  );
}

/** Seed the list and revision from the same domain snapshot as the opening activity. */
export async function insertEvening(
  client: PoolClient,
  session: string,
  evening: Evening,
): Promise<void> {
  await client.query(
    "INSERT INTO evening_rooms (session_id, shared, revision) VALUES ($1, $2, $3)",
    [session, evening.shared, evening.revision],
  );
  await insertRequests(client, session, evening.entries);
}

async function publish(
  client: PoolClient,
  session: string,
  result: Publication,
) {
  await client.query(
    `INSERT INTO evening_open_hours (session_id, slot_id)
     SELECT $1, unnest($2::text[])`,
    [session, result.open],
  );
  await client.query(
    `INSERT INTO evening_receipts (session_id, student, slot_id, first_free, standby)
     SELECT $1, student, slot, "firstFree", standby FROM jsonb_to_recordset($2)
     AS d(student text, slot text, "firstFree" text, standby text)`,
    [session, JSON.stringify(result.decisions)],
  );
}

/** Request changes affect the ordered list alone, leaving all claims untouched. */
export function editsRequests(input?: Command): boolean {
  return input?.kind === "request" || input?.kind === "walkin";
}

/** Advance every revision, writing the original decisions only at publication. */
export async function saveEvening(
  client: PoolClient,
  session: string,
  { after, input }: { after: Board; input?: Command },
): Promise<void> {
  const evening = after.evening;
  if (!evening) return;
  await client.query(
    "UPDATE evening_rooms SET revision = $2, published = $3 WHERE session_id = $1",
    [session, evening.revision, evening.result !== null],
  );
  if (input?.kind === "publish") {
    assert(evening.result, "Missing publication");
    await publish(client, session, evening.result);
  } else if (editsRequests(input)) {
    await client.query("DELETE FROM evening_requests WHERE session_id = $1", [
      session,
    ]);
    await insertRequests(client, session, evening.entries);
  }
}
