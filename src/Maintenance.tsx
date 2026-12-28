import type { ReactElement } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { Closure } from "./Courts.js";
import { time } from "./format.js";

/** Let the desk remove an unusable hour without erasing previously submitted choices. */
export function Maintenance({
  board,
  actor,
  busy,
  onAction,
}: {
  board: Board;
  actor: Role;
  busy: boolean;
  onAction: (command: Command) => void;
}): ReactElement | null {
  if (actor !== "warden") return null;
  return (
    <details className="panel maintenance">
      <summary>Close an hour before posting</summary>
      <p>Closed hours won’t be assigned. You can’t reopen them on this list.</p>
      {board.slots.map((slot) => (
        <div className="actions" key={slot.id}>
          <strong id={"court-" + slot.id}>{slot.court}</strong>
          <span id={"hour-" + String(slot.start)}>{time(slot.start)}</span>
          {slot.closed ?? (
            <Closure slot={slot} busy={busy} onAction={onAction} pending />
          )}
        </div>
      ))}
    </details>
  );
}
