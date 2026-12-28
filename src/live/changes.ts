import type { Board, Slot } from "../domain/contract.js";
import { playerName } from "../format.js";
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

/** Compare roles on the two confirmed snapshots, including after a disconnect. */
export function change(
  { actor, board }: Room,
  next: Board,
): { message: string; error: boolean } | null | undefined {
  const prior = board.slots.find((slot) => hasSpot(slot, actor));
  const current = next.slots.find((s) => s.id === prior?.id);
  if (prior && current) {
    if (prior.holder !== actor && current.holder === actor)
      return {
        message: prior.court + " is yours. Check in now.",
        error: false,
      };
    // The phone can sleep through both a promotion and its deadline.
    if (!hasSpot(current, actor))
      return loss(prior, current, { minute: next.minute, actor });
  }
  if (latest(next) !== latest(board)) return null;
  return undefined;
}
