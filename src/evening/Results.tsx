import type { ReactElement } from "react";
import type { Publication } from "../domain/allocation.js";
import type { Role, Slot } from "../domain/contract.js";
import { playerName } from "../format.js";
import { hour, walkIns, type PanelProps, type WalkIn } from "./panel.js";

interface Posted {
  result: Publication;
  actor: Role;
  hours: Map<string, string>;
}

function Standby({ result, hours, actor }: Posted) {
  const waiting = result.decisions.filter((d) => d.standby);
  const first = waiting.find((d) => d.student === actor) ?? waiting[0];
  if (!first?.standby) return null;
  const winner = result.decisions.find((d) => d.slot === first.standby);
  return (
    <p>
      {winner && (
        <>
          {playerName(winner.student)} asked for {hours.get(first.standby)}{" "}
          before {playerName(first.student)}.{" "}
        </>
      )}
      Standby goes in request order.
    </p>
  );
}

/** Use only hours open at posting for the comparison and standby explanation. */
export function Outcomes({ result, actor, hours }: Posted): ReactElement {
  const closed = Array.from(hours)
    .filter(([id]) => !result.open.includes(id))
    .map(([, label]) => label);

  return (
    <>
      <table className="evening-results">
        <caption className="evening-hidden">
          Bookings in request order at 5:30 PM
        </caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">First free</th>
            <th scope="col">Posted</th>
          </tr>
        </thead>
        <tbody>
          {result.decisions.map(({ student, slot, firstFree, standby }, i) => (
            <tr key={student}>
              <th scope="row">
                <span className="evening-order">{i + 1} </span>
                {playerName(student)}
                {actor === student && " (you)"}
              </th>
              <td>{firstFree ? hours.get(firstFree) : "None"}</td>
              <td>
                {slot ? (
                  <strong>{hours.get(slot)}</strong>
                ) : standby ? (
                  <>
                    Standby <b>{hours.get(standby)}</b>
                  </>
                ) : (
                  "Closed"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!result.decisions.length && <p>No requests at posting.</p>}
      {!!closed.length && <p>Closed at posting · {closed.join(", ")}</p>}
      <Standby result={result} actor={actor} hours={hours} />
    </>
  );
}

function DeskButtons({
  student,
  slot,
  evening,
  board,
  onAction,
  busy,
}: PanelProps & { student: WalkIn; slot: Slot }) {
  const { revision } = evening;
  const booked = slot.holder === student;
  const canCheckIn =
    booked &&
    slot.deadline !== null &&
    board.minute >= slot.start &&
    board.minute < slot.deadline;
  return (
    <div className="actions">
      <strong>
        {student} · {hour(slot.start)} ·{" "}
        {booked ? (slot.checkedIn ? "Checked in" : "Booked") : "Standby"}
      </strong>
      {canCheckIn && (
        <button
          className="book"
          disabled={busy}
          onClick={() => {
            onAction({ kind: "desk", operation: "checkin", student, revision });
          }}
        >
          Check in {student}
        </button>
      )}
      <button
        disabled={busy}
        onClick={() => {
          onAction({ kind: "desk", operation: "cancel", student, revision });
        }}
      >
        Release {student}
      </button>
    </div>
  );
}

/** A walk-in can leave standby or release a booking, even after checking in. */
export function WalkInDesk(props: PanelProps): ReactElement | null {
  const controls = walkIns.flatMap((student) => {
    const slot = props.board.slots.find(
      (s) => s.holder === student || s.queue.includes(student),
    );
    return slot
      ? [<DeskButtons key={student} slot={slot} student={student} {...props} />]
      : [];
  });
  if (!controls.length) return null;
  return (
    <div className="evening-desk">
      <h3>Walk-ins now</h3>
      {controls}
    </div>
  );
}
