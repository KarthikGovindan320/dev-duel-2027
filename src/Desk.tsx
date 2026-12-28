import { lazy, Suspense } from "react";
import type { Invites } from "./live/rooms.js";
import { LiveTime } from "./live/LiveTime.js";
import { Personal } from "./Personal.js";
import { DeskUpdate } from "./DeskUpdate.js";
import type { ReactElement } from "react";
import type { Board, Command, Role, Slot } from "./domain/contract.js";
import { Badge } from "./Login.js";
import { playerName, time } from "./format.js";
import { Maintenance } from "./Maintenance.js";
import { Courts } from "./Courts.js";
import "./desk.css";

const Invitations = lazy(() => import("./live/Invitations.js"));
const EveningPanel = lazy(() => import("./evening/EveningPanel.js"));
interface Props {
  invites?: Invites;
  onHost: () => void;
  onNewList: () => void;
  onSample: () => void;
  onReset: () => void;
  board: Board;
  actor: Role;
  busy: boolean;
  feedback: ReactElement | null;
  onSwitch: () => void;
  onAction: (command?: Command) => void;
}

function DemoActions({ board, busy, onSample, onReset }: Props) {
  if (board.live || board.evening?.shared) return null;
  return (
    <div className="actions">
      {board.evening && (
        <button disabled={busy} onClick={onSample}>
          Replay sample
        </button>
      )}
      <button disabled={busy} onClick={onReset}>
        {board.evening ? "Open play" : "Reset demo"}
      </button>
    </div>
  );
}

function Activity(props: Props) {
  const { board, actor } = props;
  const { events, evening } = board;
  return (
    <section id="activity" tabIndex={-1} className="panel">
      <h2>Activity</h2>
      {actor === "warden" && evening?.result !== null && (
        <DeskUpdate board={board} />
      )}
      {events.length === 0 ? (
        <p>
          {evening
            ? "Requests and results will appear here."
            : "Bookings, queue changes and missed check-ins will appear here."}
        </p>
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
      <DemoActions {...props} />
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
          {board.live || board.evening?.shared ? "Leave room" : "Switch role"}
        </button>
      </div>
    </header>
  );
}

function Toolbar({ board, busy, onAction, onNewList, actor }: Props) {
  return (
    <div className="toolbar">
      <h1>{board.evening ? "Evening list" : "Court board"}</h1>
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
      {board.evening?.shared === false && actor === "warden" && (
        <button className="host-list" disabled={busy} onClick={onNewList}>
          Host a new list
        </button>
      )}
    </div>
  );
}

function Schedule({ active, ...props }: Props & { active: Slot | undefined }) {
  if (props.board.evening?.result === null) return <Maintenance {...props} />;
  return (
    <>
      {!props.board.evening && <Personal active={active} {...props} />}
      <Courts active={active} {...props} />
    </>
  );
}

function showInvites(board: Board) {
  return board.evening ? !board.evening.result : board.events.length === 0;
}

function Evening(props: Props & { active: Slot | undefined }) {
  const { board, actor } = props;
  if (!board.evening) return null;
  const current = board.evening.result && (
    <div className="current">
      <Personal {...props} />
    </div>
  );
  return (
    <>
      {actor !== "warden" && current}
      <Suspense fallback={<p>Loading the list…</p>}>
        <EveningPanel {...props} evening={board.evening} />
      </Suspense>
      {actor === "warden" && current}
    </>
  );
}

/** Keep the current reservation and demo clock accessible above the mobile schedule. */
export function Desk(props: Props): ReactElement {
  const { board, actor, busy, feedback } = props;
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
              expanded={showInvites(board)}
              evening={!!board.evening}
            />
          </Suspense>
        )}
        <Evening {...props} active={active} />
        <div
          className={
            board.evening?.result === null ? "layout pending" : "layout"
          }
        >
          <Schedule active={active} {...props} />
          <Activity {...props} />
        </div>
      </main>
    </>
  );
}
