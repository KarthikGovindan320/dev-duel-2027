import { assign } from "./claims.js";
import { time, playerName } from "../format.js";
import { allocate, type Evening, type Entry } from "./allocation.js";
import {
  BookingConflict,
  type Board,
  type EveningCommand,
  type Role,
} from "./contract.js";

const postingMinute = 17 * 60 + 30;

function freeHours(board: Board) {
  return board.slots.filter((slot) => !slot.closed).map((slot) => slot.id);
}

function update(board: Board, evening: Evening, { student, choices }: Entry) {
  const hours = freeHours(board).filter((id) => choices.includes(id));
  if (choices.length !== hours.length)
    throw new BookingConflict("Choose each open hour at most once.");
  const remaining = evening.entries.filter((e) => e.student !== student);
  if (!hours.length && remaining.length === evening.entries.length)
    throw new BookingConflict("There is no request to withdraw.");
  // Changing availability is a new request. Nobody can reserve priority with a placeholder.
  if (hours.length) remaining.push({ student, choices: hours });
  evening.entries = remaining;
  const label = hours.length ? "submitted hours" : "withdrew";
  board.events.push({
    minute: board.minute,
    text: `${playerName(student)} ${label} for the 5:30 PM list.`,
  });
}

function publish(board: Board, evening: Evening) {
  board.minute = postingMinute;
  const result = allocate(evening.entries, freeHours(board));
  evening.result = result;
  for (const slot of board.slots) {
    const winner = result.decisions.find((d) => d.slot === slot.id);
    if (!winner) continue;
    assign(slot, winner.student, board.minute);
    slot.queue = result.decisions
      .filter((d) => d.standby === slot.id)
      .map((d) => d.student);
    board.events.push({
      minute: board.minute,
      text: `${playerName(winner.student)} got ${slot.court} at ${time(slot.start)}.`,
    });
  }
  board.events.push({
    minute: board.minute,
    text: "Warden posted the evening list.",
  });
}

/** Review the exact list the sender saw, including withdrawals and re-entries. */
export function currentEvening(board: Board, revision: number): Evening {
  if (board.evening?.revision !== revision)
    throw new BookingConflict(
      "The list changed. Review the latest hours and try again.",
    );
  return board.evening;
}

/** Only the desk can enter walk-ins. Students can change only their own hours. */
export function applyEntry(
  board: Board,
  actor: Role,
  input: Exclude<EveningCommand, { kind: "desk" }>,
): void {
  const evening = currentEvening(board, input.revision);
  if ((actor === "warden") !== (input.kind !== "request"))
    throw new BookingConflict("This action is unavailable for your role.");
  if (evening.result)
    throw new BookingConflict("The evening list has already been posted.");
  if (input.kind === "publish") {
    publish(board, evening);
    return;
  }
  const student = input.kind === "request" ? actor : input.student;
  update(board, evening, { student, choices: input.choices });
}
