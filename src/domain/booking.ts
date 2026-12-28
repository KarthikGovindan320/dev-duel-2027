import {
  command,
  Conflict,
  type Board,
  type Command,
  type Role,
  type Slot,
} from "./contract.js";

const step = 10;
const grace = 10;
const tickIntervalMs = 20_000;

/** Late bookings and promotions receive a fresh window, bounded by play time. */
export function checkInDeadline(slot: Slot, minute: number): number {
  return Math.min(slot.end, Math.max(slot.start, minute) + grace);
}

function record(board: Board, slot: Slot, message: string) {
  board.events.push({
    minute: board.minute,
    text: `${slot.court} (${String(slot.start / 60)}:00) — ${message}`,
  });
}

function assign(slot: Slot, student: string | null, minute: number) {
  slot.holder = student;
  slot.checkedIn = false;
  slot.deadline = student === null ? null : checkInDeadline(slot, minute);
}

function release(board: Board, slot: Slot) {
  const next = slot.queue.shift();
  assign(slot, next ?? null, board.minute);
  if (next) record(board, slot, `${next} was promoted from the queue.`);
}

function clear(slot: Slot) {
  slot.queue = [];
  slot.holder = null;
  slot.checkedIn = false;
  slot.deadline = null;
}

function close(board: Board, slot: Slot, reason: string) {
  reason = reason.trim();
  if (
    reason.includes("\0") ||
    !command.safeParse({ kind: "close", slot: slot.id, reason }).success
  )
    throw new Conflict("Invalid closure reason.");
  clear(slot);
  slot.closed = reason;
  record(board, slot, `Warden closed the slot — ${reason}`);
}

function ended(board: Board) {
  return board.slots.every((slot) => slot.end <= board.minute);
}

/** Catch up from scheduled boundaries so delayed reads never shift later deadlines. */
export function reconcileLive(previous: Board, serverNow: number): Board {
  const board = structuredClone(previous);
  const live = board.live;
  if (!live) return board;
  live.serverNow = serverNow;
  while (live.nextTickAt !== null && live.nextTickAt <= serverNow) {
    advance(board);
    live.nextTickAt = ended(board) ? null : live.nextTickAt + tickIntervalMs;
  }
  return board;
}

function advance(board: Board) {
  if (ended(board)) throw new Conflict("All slots have ended.");
  board.minute += step;
  board.events.push({
    minute: board.minute,
    text: `${board.live ? "Automatic timer" : "Warden"} advanced the clock by ${String(step)} minutes.`,
  });
  for (const slot of board.slots) {
    if (slot.end === board.minute) {
      clear(slot);
      record(board, slot, "Play ended.");
    } else if (slot.deadline !== null && slot.deadline <= board.minute) {
      record(board, slot, `${String(slot.holder)} missed check-in.`);
      release(board, slot);
    }
  }
}

function claim(
  board: Board,
  actor: Role,
  input: { kind: "book" | "queue"; slot: Slot },
) {
  if (
    board.slots.some(
      (slot) => slot.holder === actor || slot.queue.includes(actor),
    )
  )
    throw new Conflict("Cancel your existing booking or queue spot first.");
  const { slot, kind } = input;
  if (kind === "book") {
    if (slot.holder !== null)
      throw new Conflict("Already booked. Join the queue instead.");
    if (board.live?.nextTickAt === null)
      board.live.nextTickAt = board.live.serverNow + tickIntervalMs;
    assign(slot, actor, board.minute);
    record(board, slot, `${actor} booked the slot.`);
  } else {
    if (slot.holder === null)
      throw new Conflict("The slot is free. Book it directly.");
    slot.queue.push(actor);
    record(board, slot, `${actor} joined the queue.`);
  }
}

function cancel(board: Board, slot: Slot, actor: Role) {
  if (slot.holder === actor) {
    record(board, slot, `${actor} cancelled the booking.`);
    release(board, slot);
    return;
  }
  const index = slot.queue.indexOf(actor);
  if (index < 0) throw new Conflict("You have no booking or queue spot here.");
  slot.queue.splice(index, 1);
  record(board, slot, `${actor} left the queue.`);
}

function checkIn(board: Board, slot: Slot, actor: Role) {
  if (
    slot.holder !== actor ||
    slot.deadline === null ||
    board.minute < slot.start ||
    board.minute >= slot.deadline
  )
    throw new Conflict("Check in during your booking before the deadline.");
  slot.checkedIn = true;
  slot.deadline = null;
  record(board, slot, `${actor} checked in.`);
}

function openSlot(board: Board, id: string) {
  const slot = board.slots.find((item) => item.id === id);
  if (slot?.closed !== null || slot.end <= board.minute)
    throw new Conflict("This slot is unavailable.");
  return slot;
}

/** Apply one validated command without mutating the last committed board. */
export function applyCommand(
  previous: Board,
  actor: Role,
  input: Command,
): Board {
  const staffAction = input.kind === "advance" || input.kind === "close";
  if ((actor === "warden") !== staffAction)
    throw new Conflict("This action is unavailable for your role.");
  const board = structuredClone(previous);
  if (input.kind === "advance") {
    if (board.live)
      throw new Conflict("The live clock advances automatically.");
    advance(board);
    return board;
  }

  const slot = openSlot(board, input.slot);
  switch (input.kind) {
    case "close":
      close(board, slot, input.reason);
      break;
    case "cancel":
      cancel(board, slot, actor);
      break;
    case "checkin":
      checkIn(board, slot, actor);
      break;
    default:
      claim(board, actor, { kind: input.kind, slot });
  }
  return board;
}
