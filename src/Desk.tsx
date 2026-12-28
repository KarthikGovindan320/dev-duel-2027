import { lazy, Suspense } from "react";
import type { Invites } from "./live/rooms.js";
import { LiveTime } from "./live/LiveTime.js";
import { Personal } from "./Personal.js";
import { DeskUpdate } from "./DeskUpdate.js";
import type { ReactElement } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { Badge } from "./Login.js";
import { playerName, time } from "./format.js";
import { Courts } from "./Courts.js";
import "./desk.css";

const Invitations = lazy(() => import("./live/Invitations.js"));
interface Props {
  invites?: Invites;
  onHost: () => void;
  onReset: () => void;
  board: Board;
  actor: Role;
  busy: boolean;
  feedback: ReactElement | null;
  onSwitch: () => void;
  onAction: (command?: Command) => void;
}

function Activity({ board, actor, busy, onReset }: Props) {
  const { events, live } = board;
  return (
    <section id="activity" tabIndex={-1} className="panel">
      <h2>Activity</h2>
      {actor === "warden" && <DeskUpdate board={board} />}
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
      {!live && (
        <button disabled={busy} onClick={onReset}>
          Reset demo
        </button>
      )}
    </section>
  );
}

function Header({ board, actor, onSwitch, busy }: Props) {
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
          {board.live ? "Leave room" : "Switch role"}
        </button>
      </div>
    </header>
  );
}

function Toolbar({ board, busy, onAction }: Props) {
  return (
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
        <Toolbar {...props} />
        {feedback}
        {board.live && (
          <LiveTime
            board={board}
            clock={board.live}
            active={active}
            actor={actor}
          />
        )}
        {props.invites && (
          <Suspense fallback={<p>Preparing invites…</p>}>
            <Invitations
              invites={props.invites}
              expanded={board.events.length === 0}
            />
          </Suspense>
        )}
        <div className="layout">
          <Personal active={active} {...props} />
          <Courts
            board={board}
            active={active}
            actor={actor}
            busy={busy}
            onAction={onAction}
          />
          <Activity {...props} />
        </div>
      </main>
    </>
  );
}
