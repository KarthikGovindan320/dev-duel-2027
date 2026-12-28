import { useEffect, useState, type ReactElement } from "react";
import type { Board, Role, Slot } from "../domain/contract.js";
import { playerName, time } from "../format.js";

type Clock = NonNullable<Board["live"]>;
const step = 10;

function nextChange(minute: number, active?: Slot, actor?: Role) {
  if (active?.deadline !== minute + step) return time(minute + step) + " in";
  if (active.holder === actor) return "Your check-in closes in";
  return playerName(String(active.holder)) + " must check in within";
}

function Countdown({ remaining }: { remaining: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const ticker = window.setInterval(() => {
      setElapsed(performance.now() - start);
    }, 1000);
    return () => {
      window.clearInterval(ticker);
    };
  }, []);
  const seconds = Math.max(0, Math.ceil((remaining - elapsed) / 1000));
  return <strong className="countdown">{seconds}s</strong>;
}

/** Use the latest server interval to display time, never to decide a handoff. */
export function LiveTime({
  board,
  clock,
  active,
  actor,
}: {
  board: Board;
  clock: Clock;
  active?: Slot | undefined;
  actor?: Role;
}): ReactElement {
  const message =
    clock.nextTickAt === null ? (
      board.slots.every((slot) => slot.end <= board.minute) ? (
        "Play ended."
      ) : (
        "First booking starts the clock."
      )
    ) : (
      <>
        {nextChange(board.minute, active, actor)}{" "}
        <Countdown
          key={clock.serverNow}
          remaining={clock.nextTickAt - clock.serverNow}
        />
      </>
    );
  return (
    <p className="live-time">
      <span>{message}</span>
      20 seconds = 10 demo minutes
    </p>
  );
}
