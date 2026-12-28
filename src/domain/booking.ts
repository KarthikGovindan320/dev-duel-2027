import {
  command,
  BookingConflict,
  type Board,
  type Command,
  type Role,
  type Slot,
} from "./contract.js";

import { playerName, time } from "../format.js";
import { applyEntry, currentEvening } from "./evening.js";
import { assign, clear } from "./claims.js";
const step = 10;

const tickIntervalMs = 20_000;

function record(board: Board, slot: Slot, message: string) {
  board.events.push({
    minute: board.minute,
    text: `${slot.court} (${time(slot.start)}) — ${message}`,
  });
}

function release(board: Board, slot: Slot) {
  const next = slot.queue.shift();
  assign(slot, next ?? null, board.minute);
  if (next)
    record(board, slot, `${playerName(next)} was promoted from the queue.`);
}

function close(board: Board, slot: Slot, reason: string) {
  reason = reason.trim();
  if (
    reason.includes("\0") ||
    !command.safeParse({ kind: "close", slot: slot.id, reason }).success
  )
    throw new BookingConflict("Invalid closure reason.");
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
  if (ended(board)) throw new BookingConflict("All slots have ended.");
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
      record(
        board,
        slot,
        `${playerName(String(slot.holder))} missed check-in.`,
      );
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
    throw new BookingConflict(
      "Cancel your existing booking or queue spot first.",
    );
  const { slot, kind } = input;
  if (kind === "book") {
    if (slot.holder !== null)
      throw new BookingConflict("Already booked. Join the queue instead.");
    if (board.live?.nextTickAt === null)
      board.live.nextTickAt = board.live.serverNow + tickIntervalMs;
    assign(slot, actor, board.minute);
    record(board, slot, `${playerName(actor)} booked the slot.`);
  } else {
    if (slot.holder === null)
      throw new BookingConflict("The slot is free. Book it directly.");
    slot.queue.push(actor);
    record(board, slot, `${playerName(actor)} joined the queue.`);
  }
}

function cancel(board: Board, slot: Slot, actor: string) {
  if (slot.holder === actor) {
    record(board, slot, `${playerName(actor)} cancelled the booking.`);
    release(board, slot);
    return;
  }
  const index = slot.queue.indexOf(actor);
  if (index < 0)
    throw new BookingConflict("You have no booking or queue spot here.");
  slot.queue.splice(index, 1);
  record(board, slot, `${playerName(actor)} left the queue.`);
}

function checkIn(board: Board, slot: Slot, actor: string) {
  if (
    slot.holder !== actor ||
    slot.deadline === null ||
    board.minute < slot.start ||
    board.minute >= slot.deadline
  )
    throw new BookingConflict(
      "Check in during your booking before the deadline.",
    );
  slot.checkedIn = true;
  slot.deadline = null;
  record(board, slot, `${playerName(actor)} checked in.`);
}

function openSlot(board: Board, id: string) {
  const slot = board.slots.find((item) => item.id === id);
  if (slot?.closed !== null || slot.end <= board.minute)
    throw new BookingConflict("This slot is unavailable.");
  return slot;
}

function assertAvailable(board: Board, actor: Role, kind: Command["kind"]) {
  const staffAction = kind === "advance" || kind === "close";
  if ((actor === "warden") !== staffAction)
    throw new BookingConflict("This action is unavailable for your role.");
  if (board.evening?.result === null && kind !== "close")
    throw new BookingConflict("The warden must post the evening list first.");
}

function ordinary(
  board: Board,
  actor: Role,
  input: Exclude<Command, { revision: number }>,
) {
  assertAvailable(board, actor, input.kind);
  if (input.kind === "advance") {
    if (board.live)
      throw new BookingConflict("The live clock advances automatically.");
    advance(board);
    return;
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
}

function desk(
  board: Board,
  actor: Role,
  input: Extract<Command, { kind: "desk" }>,
) {
  currentEvening(board, input.revision);
  const slot = board.slots.find(
    (s) => s.holder === input.student || s.queue.includes(input.student),
  );
  if (actor !== "warden" || !slot)
    throw new BookingConflict(
      "Choose a walk-in with a current place on the board.",
    );
  if (input.operation === "checkin") checkIn(board, slot, input.student);
  else cancel(board, slot, input.student);
}

/** Apply one validated command without mutating the last committed board. */
export function applyCommand(
  previous: Board,
  actor: Role,
  input: Command,
): Board {
  const board = structuredClone(previous);
  if (input.kind === "desk") desk(board, actor, input);
  else if ("revision" in input) applyEntry(board, actor, input);
  else ordinary(board, actor, input);
  if (board.evening) board.evening.revision++;
  return board;
}
