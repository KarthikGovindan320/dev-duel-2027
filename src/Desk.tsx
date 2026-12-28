import { Personal } from "./Personal.js";
import type { ReactElement } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { Badge, playerName } from "./Login.js";
import { time } from "./format.js";
import { Courts } from "./Courts.js";
import "./desk.css";

interface Props {
  board: Board;
  actor: Role;
  busy: boolean;
  feedback: ReactElement | null;
  onSwitch: () => void;
  onAction: (command?: Command) => void;
}

function Activity({ events }: Pick<Board, "events">) {
  return (
    <section id="activity" tabIndex={-1} className="panel">
      <h2>Activity</h2>
      {events.length === 0 ? (
        <p>Bookings, queue changes and missed check-ins will appear here.</p>
      ) : (
        <ol>
          {events.toReversed().map(({ minute, text }, index) => (
            <li key={events.length - index}>
              <span>{time(minute)}</span>
              {text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Header({ actor, onSwitch, busy }: Props) {
  return (
    <header>
      <a className="skip" href="#board">
        Skip to courts
      </a>
      <div className="wrap">
        <span className="brand">
          Court <span>Relay</span>
        </span>
        <span className="identity">
          <Badge actor={actor} />
          {playerName(actor)}
        </span>
        <button onClick={onSwitch} disabled={busy}>
          Switch role
        </button>
      </div>
    </header>
  );
}

/** Keep the current reservation and demo clock accessible above the mobile schedule. */
export function Desk(props: Props): ReactElement {
  const { board, actor, busy, onAction, feedback } = props;
  const active = board.slots.find(
    (slot) => slot.holder === actor || slot.queue.includes(actor),
  );
  return (
    <>
      <Header {...props} />
      <main className="wrap" id="board" tabIndex={-1} aria-busy={busy}>
        <div className="toolbar">
          <h1>Court board</h1>
          <p className="clock">
            Demo time <strong>{time(board.minute)}</strong>
          </p>
          <button
            disabled={busy}
            onClick={() => {
              onAction();
            }}
          >
            <svg
              width="18"
              height="18"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M21 4v7h-7M21 11a9 9 0 1 0-1 5" />
            </svg>
            Refresh
          </button>
          <a href="#activity">Activity ↓</a>
        </div>
        {feedback}
        <div className="layout">
          <Personal active={active} {...props} />
          <Courts
            board={board}
            active={active}
            actor={actor}
            busy={busy}
            onAction={onAction}
          />
          <Activity events={board.events} />
        </div>
      </main>
    </>
  );
}
