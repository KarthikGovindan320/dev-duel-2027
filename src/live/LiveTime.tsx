import type { ReactElement } from "react";
import type { Board } from "../domain/contract.js";
/** Display server time rather than trusting the handset's wall clock. */
export function LiveTime({
  board,
  clock,
}: {
  board: Board;
  clock: NonNullable<Board["live"]>;
}): ReactElement {
  const message =
    clock.nextTickAt === null
      ? board.slots.every((slot) => slot.end <= board.minute)
        ? "Play ended."
        : "First booking starts the clock."
      : "Next 10-minute step in " +
        String(
          Math.max(0, Math.ceil((clock.nextTickAt - clock.serverNow) / 1000)),
        ) +
        "s.";
  return (
    <p className="notice">Live demo · 20 seconds = 10 minutes. {message}</p>
  );
}
