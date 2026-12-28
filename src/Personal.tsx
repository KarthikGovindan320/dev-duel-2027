import type { ReactElement } from "react";
import type { Board, Command, Role, Slot } from "./domain/contract.js";
import { time, playerName } from "./format.js";

interface Props {
  board: Board;
  actor: Role;
  busy: boolean;
  onHost: () => void;
  onAction: (command: Command) => void;
}
function SpotInfo({
  slot,
  actor,
  minute,
}: {
  slot: Slot;
  actor: Role;
  minute: number;
}) {
  if (slot.holder !== actor)
    return (
      <p>
        Queue position {slot.queue.indexOf(actor) + 1}.{" "}
        {slot.checkedIn
          ? "You’ll move up only if the player cancels."
          : `If ${playerName(String(slot.holder))} misses check-in, ${slot.queue[0] === actor ? "the court is yours" : "you move up"}.`}
      </p>
    );
  if (slot.checkedIn) return <p>Checked in. Enjoy your game!</p>;
  if (slot.deadline === null || minute >= slot.deadline)
    return <p>Check-in unavailable. Refresh the board.</p>;
  return (
    <p>
      {minute < slot.start && `Check-in opens at ${time(slot.start)}. `}Check in
      before {time(slot.deadline)}.
    </p>
  );
}

function Spot({ slot, actor, board, busy, onAction }: Props & { slot: Slot }) {
  const canCheckIn =
    slot.holder === actor &&
    slot.deadline !== null &&
    board.minute >= slot.start &&
    board.minute < slot.deadline;
  return (
    <section id="spot" tabIndex={-1} className="panel spot">
      <h2>{slot.holder === actor ? "Your booking" : "Your queue spot"}</h2>
      <strong>
        {slot.court} · {time(slot.start)} – {time(slot.end)}
      </strong>
      <SpotInfo slot={slot} actor={actor} minute={board.minute} />
      <div className="actions">
        {canCheckIn && (
          <button
            className="book"
            disabled={busy}
            onClick={() => {
              onAction({ kind: "checkin", slot: slot.id });
            }}
          >
            Check in
          </button>
        )}
        <button
          disabled={busy}
          onClick={() => {
            onAction({ kind: "cancel", slot: slot.id });
          }}
        >
          {slot.holder === actor ? "Cancel booking" : "Leave queue"}
        </button>
      </div>
    </section>
  );
}

/** Put the next permitted action alongside the current role’s instructions. */
export function Personal({
  active,
  ...props
}: Props & { active: Slot | undefined }): ReactElement {
  if (active) return <Spot {...props} slot={active} />;
  const { actor, board, busy, onAction } = props;
  if (actor === "warden" && board.live)
    return (
      <section className="panel">
        <h2>Live desk</h2>
        <p>
          Players move up automatically after a missed check-in. Close a slot
          below to reserve it for walk-ins.
        </p>
      </section>
    );
  if (actor === "warden")
    return (
      <section className="panel warden">
        <h2>Warden controls</h2>
        {!board.evening && (
          <button className="book" disabled={busy} onClick={props.onHost}>
            Host a two-phone race
          </button>
        )}
        <p>Miss a check-in and the next player gets the court.</p>
        {board.slots.some((slot) => slot.end > board.minute) ? (
          <button
            className="book"
            disabled={busy}
            onClick={() => {
              onAction({ kind: "advance" });
            }}
          >
            Advance +10 min
          </button>
        ) : (
          <strong>All slots have ended.</strong>
        )}
      </section>
    );
  return (
    <section className="panel guide">
      <h2>
        {board.evening ? "No current booking or queue spot" : "Your spot"}
      </h2>
      <p>
        One booking or queue spot at a time. Miss check-in and the next player
        gets the court.
      </p>
    </section>
  );
}
