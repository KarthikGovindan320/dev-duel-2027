import type { PoolClient } from "pg";
import type { Board, Slot } from "../../src/domain/contract.js";

// Only the response is bounded. The full history remains available in court_events.
export const historyLimit = 30;

/** Reassemble the locked session in display order, preserving FIFO and equal-time events. */
export async function loadBoard(
  client: PoolClient,
  session: string,
  minute: number,
): Promise<Board> {
  const slots = await client.query<Slot>(
    `
    SELECT s.id, s.court, s.starts AS start, s.ends AS "end", s.closed,
           h.student AS holder, coalesce(h.checked_in, false) AS "checkedIn", h.deadline,
           ARRAY(
             SELECT q.student FROM court_claims q
             WHERE q.session_id = s.session_id AND q.slot_id = s.id AND q.place > 0
             ORDER BY q.place
           ) AS queue
    FROM court_slots s
    LEFT JOIN court_claims h
      ON h.session_id = s.session_id AND h.slot_id = s.id AND h.place = 0
    WHERE s.session_id = $1 ORDER BY s.starts, s.court
  `,
    [session],
  );
  const events = await client.query<Board["events"][number]>(
    `
    SELECT minute, text FROM court_events
    WHERE session_id = $1 ORDER BY id DESC LIMIT $2
  `,
    [session, historyLimit],
  );
  return { minute, slots: slots.rows, events: events.rows.reverse() };
}

/** Insert fixed hourly slots once, inside the session creation transaction. */
export async function insertSlots(
  client: PoolClient,
  session: string,
  slots: Slot[],
): Promise<void> {
  await client.query(
    `
    INSERT INTO court_slots (session_id, id, court, starts, ends)
    SELECT $1, id, court, start, "end"
    FROM jsonb_to_recordset($2) AS s(id text, court text, start integer, "end" integer)
  `,
    [session, JSON.stringify(slots)],
  );
}

function claims(slot: Slot) {
  if (slot.holder === null) return [];
  return [slot.holder, ...slot.queue].map((student, place) => ({
    slot: slot.id,
    student,
    place,
    checked: place === 0 && slot.checkedIn,
    deadline: place === 0 ? slot.deadline : null,
  }));
}

/** Replace the affected queues together so promotion cannot collide with a stale claim. */
export async function saveSlots(
  client: PoolClient,
  session: string,
  slots: Slot[],
): Promise<void> {
  await client.query(
    "DELETE FROM court_claims WHERE session_id = $1 AND slot_id = ANY($2)",
    [session, slots.map((slot) => slot.id)],
  );
  await client.query(
    `
    INSERT INTO court_claims (session_id, slot_id, student, place, checked_in, deadline)
    SELECT $1, slot, student, place, checked, deadline
    FROM jsonb_to_recordset($2) AS c(slot text, student text, place integer, checked boolean, deadline integer)
  `,
    [session, JSON.stringify(slots.flatMap(claims))],
  );
}

/** Keep command activity in insertion order even when a single tick causes several handoffs. */
export async function appendEvents(
  client: PoolClient,
  session: string,
  events: Board["events"],
): Promise<void> {
  await client.query(
    `
    INSERT INTO court_events (session_id, minute, text)
    SELECT $1, minute, text
    FROM unnest($2::integer[], $3::text[]) WITH ORDINALITY AS e(minute, text, seq)
    ORDER BY seq
  `,
    [session, events.map((e) => e.minute), events.map((e) => e.text)],
  );
}
