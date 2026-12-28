import type { Board, Slot } from "../domain/contract.js";
import { playerName, time } from "../format.js";
import type { Room } from "./rooms.js";

function loss(
  prior: Slot,
  current: Slot,
  { minute, actor }: { minute: number; actor: string },
) {
  if (current.closed)
    return { message: `${prior.court} closed. ${current.closed}`, error: true };
  if (minute >= prior.end)
    return { message: `Play ended on ${prior.court}.`, error: false };
  // A queued player's own deadline starts after the old holder releases the court.
  if (
    prior.holder === actor &&
    (prior.deadline === null || minute < prior.deadline)
  )
    return;
  const result = current.holder
    ? "passed to " + playerName(current.holder)
    : "is available again";
  return {
    message: `You missed check-in. ${prior.court} ${result}.`,
    error: false,
  };
}

function latest(board: Board) {
  return board.events.at(-1)?.text;
}
function hasSpot(slot: Slot, actor: string) {
  return slot.holder === actor || slot.queue.includes(actor);
}

function nextStep(slot: Slot, minute: number) {
  return minute < slot.start
    ? "Check in at " + time(slot.start) + "."
    : "Check in now.";
}

function justPosted(board: Board, next: Board) {
  return board.evening?.result === null && next.evening?.result;
}

/** Compare roles on the two confirmed snapshots, including after a disconnect. */
export function change(
  { actor, board }: Room,
  next: Board,
): { message: string; error: boolean } | null | undefined {
  if (justPosted(board, next))
    return {
      message: "The 5:30 PM results are posted. Check the court board.",
      error: false,
    };
  const prior = board.slots.find((slot) => hasSpot(slot, actor));
  const current = next.slots.find((s) => s.id === prior?.id);
  if (prior && current) {
    if (prior.holder !== actor && current.holder === actor)
      return {
        message: prior.court + " is yours. " + nextStep(current, next.minute),
        error: false,
      };
    // The phone can sleep through both a promotion and its deadline.
    if (!hasSpot(current, actor))
      return loss(prior, current, { minute: next.minute, actor });
  }
  if (latest(next) !== latest(board)) return null;
  return undefined;
}
