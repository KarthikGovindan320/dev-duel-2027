import { useEffect, useState, type ReactElement } from "react";
import type { Board } from "../domain/contract.js";

type Clock = NonNullable<Board["live"]>;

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
}: {
  board: Board;
  clock: Clock;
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
        Next 10-minute step in{" "}
        <Countdown
          key={clock.serverNow}
          remaining={clock.nextTickAt - clock.serverNow}
        />
        .
      </>
    );
  return (
    <p className="live-time">Live demo · 20 seconds = 10 minutes. {message}</p>
  );
}
