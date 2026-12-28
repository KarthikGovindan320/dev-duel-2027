import { useState, type ReactElement } from "react";
import type { Board, Command, Role, Slot } from "./domain/contract.js";
import { time, playerName } from "./format.js";

interface Controls {
  onAction: (command: Command) => void;
  busy: boolean;
}
interface CourtProps extends Controls {
  actor: Role;
  minute: number;
  active: Slot | undefined;
  slot: Slot;
}
const minReason = 3;
const maxReason = 120;

/** Use a reasoned closure both before and after the evening is posted. */
export function Closure({
  slot,
  busy,
  onAction,
  pending,
}: Controls & { slot: Slot; pending?: boolean }): ReactElement {
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState(false);
  return (
    <>
      <button
        aria-expanded={editing}
        aria-describedby={`court-${slot.id} hour-${String(slot.start)}`}
        disabled={busy}
        onClick={() => {
          setEditing(!editing);
        }}
      >
        {editing ? "Back" : "Close slot"}
      </button>
      {editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onAction({ kind: "close", slot: slot.id, reason: reason.trim() });
          }}
        >
          <label htmlFor={slot.id}>Reason for closure</label>
          <p id={`hint-${slot.id}`}>
            {pending
              ? "This removes the hour from the list."
              : "This clears the booking and queue."}{" "}
            Enter {minReason}–{maxReason} characters.
          </p>
          <input
            id={slot.id}
            aria-describedby={`hint-${slot.id}`}
            value={reason}
            required
            minLength={minReason}
            maxLength={maxReason}
            disabled={busy}
            onChange={(event) => {
              setReason(event.currentTarget.value);
            }}
          />
          <button
            className="danger"
            disabled={busy || reason.trim().length < minReason}
          >
            Confirm closure
          </button>
        </form>
      )}
    </>
  );
}

function availability(slot: Slot, minute: number) {
  if (slot.end <= minute) return "Ended";
  if (slot.closed) return "Closed";
  if (slot.checkedIn) return "Checked in";
  return slot.holder ? "Booked" : "Available";
}

function Details({ slot, minute }: { slot: Slot; minute: number }) {
  if (slot.closed) return <p>{slot.closed}</p>;
  if (slot.end <= minute) return <p>Play ended</p>;
  if (!slot.holder) return <p>Open for booking</p>;
  return (
    <p>
      {playerName(slot.holder)}
      {slot.deadline !== null && ` · Check in before ${time(slot.deadline)}`}
      {slot.checkedIn && <span className="policy">Cancellations only</span>}
      {slot.queue.length > 0 && (
        <span className="waiting">
          Queue · {slot.queue.map(playerName).join(" → ")}
        </span>
      )}
    </p>
  );
}

function Options({ actor, minute, active, slot, busy, onAction }: CourtProps) {
  if (slot.end <= minute || slot.closed) return null;
  if (actor === "warden")
    return <Closure slot={slot} busy={busy} onAction={onAction} />;
  if (active)
    return active.id === slot.id ? <a href="#spot">Your spot ↑</a> : null;
  const kind = slot.holder ? "queue" : "book";
  return (
    <button
      className={kind}
      aria-describedby={`court-${slot.id} hour-${String(slot.start)}`}
      disabled={busy}
      onClick={() => {
        onAction({ kind, slot: slot.id });
      }}
    >
      {kind === "book" ? "Book" : "Join queue"}
    </button>
  );
}

function Court(props: CourtProps) {
  const { slot, minute } = props;
  const status = availability(slot, minute);
  return (
    <article
      className="court"
      aria-label={`${slot.court} at ${time(slot.start)}`}
      data-state={status}
    >
      <div className="court-name">
        <svg
          width="32"
          height="48"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 32 48"
        >
          <path d="M2 2h28v44H2zM2 6h28M2 42h28M6 2v44M26 2v44M16 2v15m0 14v15M2 17h28M2 31h28M0 24h32" />
        </svg>
        <div>
          <h3 id={`court-${slot.id}`}>{slot.court}</h3>
          <strong>{status}</strong>
        </div>
      </div>
      <Details slot={slot} minute={minute} />
      <Options {...props} />
    </article>
  );
}

/** Group the server's whole-hour slots without assuming a fixed court count. */
export function Courts({
  board,
  ...props
}: Controls & {
  board: Board;
  actor: Role;
  active: Slot | undefined;
}): ReactElement {
  const groups = new Map<
    number,
    { start: number; end: number; slots: Slot[] }
  >();
  for (const slot of board.slots) {
    const group = groups.get(slot.start);
    if (group) group.slots.push(slot);
    else
      groups.set(slot.start, {
        start: slot.start,
        end: slot.end,
        slots: [slot],
      });
  }
  return (
    <div className="schedule">
      {Array.from(groups.values(), ({ start, end, slots }) => {
        return (
          <section key={start}>
            <h2 id={`hour-${String(start)}`}>
              {time(start)} – {time(end)}
              {start <= board.minute && board.minute < end && (
                <span className="kicker">Now</span>
              )}
            </h2>
            <div className="courts">
              {slots.map((slot) => (
                <Court
                  key={slot.id}
                  {...props}
                  minute={board.minute}
                  slot={slot}
                />
              ))}
            </div>
          </section>
        );
      })}
      {board.slots.length === 0 && <p>No courts scheduled.</p>}
    </div>
  );
}
