import type { Board, Slot } from "../domain/contract.js";
import { playerName } from "../format.js";
import type { Room } from "./rooms.js";

function loss(prior: Slot, current: Slot, minute: number) {
  if (current.closed)
    return { message: `${prior.court} closed. ${current.closed}`, error: true };
  if (minute >= prior.end)
    return { message: `Play ended on ${prior.court}.`, error: false };
  if (prior.deadline === null || minute < prior.deadline) return;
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
function displaced(prior: Slot, current: Slot, actor: string) {
  return (
    current.closed !== null ||
    (prior.holder === actor && current.holder !== actor)
  );
}

/** Compare roles on the two confirmed snapshots, including after a disconnect. */
export function change(
  { actor, board }: Room,
  next: Board,
): { message: string; error: boolean } | null | undefined {
  const prior = board.slots.find(
    (s) => s.holder === actor || s.queue.includes(actor),
  );
  const current = next.slots.find((s) => s.id === prior?.id);
  if (prior && current) {
    if (prior.holder !== actor && current.holder === actor)
      return {
        message: prior.court + " is yours. Check in now.",
        error: false,
      };
    if (displaced(prior, current, actor))
      return loss(prior, current, next.minute);
  }
  if (latest(next) !== latest(board)) return null;
  return undefined;
}
