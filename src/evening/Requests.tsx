import { useState, type ReactElement } from "react";
import type { Role, Slot } from "../domain/contract.js";
import { hour, walkIns, type PanelProps, type WalkIn } from "./panel.js";

type Player = Exclude<Role, "warden"> | WalkIn;
type Editor = PanelProps & { player: Player };
function choicesFor(slots: Slot[], selected: string[]) {
  return slots
    .filter((s) => !s.closed && selected.includes(s.id))
    .map((s) => s.id);
}

function Options({
  slots,
  selected,
  setSelected,
}: {
  slots: Slot[];
  selected: string[];
  setSelected: (hours: string[]) => void;
}) {
  return (
    <div className="hour-options">
      {slots.map(({ id, start, closed }) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={selected.includes(id)}
            disabled={!!closed}
            onChange={(e) => {
              setSelected(
                e.target.checked
                  ? [...selected, id]
                  : selected.filter((choice) => choice !== id),
              );
            }}
          />
          {hour(start)}
          {closed && " closed"}
        </label>
      ))}
    </div>
  );
}

function saveLabel(player: Player, editing: boolean) {
  if (player === "A" || player === "B")
    return editing ? "Save changes" : "Request hours";
  return `Save ${player}’s hours`;
}

function Picker({
  player,
  board,
  evening,
  busy,
  onAction,
  saved,
}: Editor & { saved: string[] | undefined }) {
  const initial = choicesFor(board.slots, saved ?? []);
  const [selected, setSelected] = useState(initial);
  const choices = choicesFor(board.slots, selected);
  const unchanged = choices.join() === initial.join();
  const { revision } = evening;
  const personal = player === "A" || player === "B";
  function submit(hours: string[]) {
    onAction(
      personal
        ? { kind: "request", choices: hours, revision }
        : { kind: "walkin", student: player, choices: hours, revision },
    );
  }
  return (
    <fieldset disabled={busy} className="hour-picker">
      <legend className={personal ? "evening-hidden" : undefined}>
        {personal ? "Your hours" : player}
      </legend>
      <Options
        slots={board.slots}
        selected={selected}
        setSelected={setSelected}
      />
      <div className="actions">
        <button
          className="evening-save"
          disabled={!choices.length || unchanged}
          onClick={() => {
            submit(choices);
          }}
        >
          {saveLabel(player, !!saved)}
        </button>
        {saved && (
          <button
            onClick={() => {
              submit([]);
            }}
          >
            {personal ? "Withdraw request" : `Withdraw ${player}`}
          </button>
        )}
      </div>
    </fieldset>
  );
}

function Hours(props: Editor) {
  const saved = props.evening.entries.find(
    (e) => e.student === props.player,
  )?.choices;
  const open = props.board.slots.filter((s) => !s.closed).map((s) => s.id);
  // Keep drafts across unrelated polling updates, but discard superseded choices.
  return (
    <Picker
      key={JSON.stringify([props.player, saved, open])}
      saved={saved}
      {...props}
    />
  );
}

/** Invite the student to list hours or let staff post the reviewed revision once. */
export function RequestAction(props: PanelProps): ReactElement {
  const { actor, evening, board, busy, onAction } = props;
  const players = evening.entries.length;
  const available = board.slots.filter((s) => !s.closed).length;
  if (actor !== "warden")
    return (
      <>
        <h2 id="evening-title">When can you play?</h2>
        <p>
          Pick every hour you can make. At 5:30 PM, the warden posts up to one
          hour per player. Edits move you to the back of the line.
        </p>
        <Hours {...props} player={actor} />
      </>
    );
  return (
    <>
      <h2 id="evening-title">
        {players} {players === 1 ? "player" : "players"}, {available}{" "}
        {available === 1 ? "slot" : "slots"}
      </h2>
      <p>
        Give as many players as possible one hour each. Only listed hours count.
        Earlier requests win ties.
      </p>
      <button
        className="evening-save"
        disabled={busy}
        onClick={() => {
          onAction({ kind: "publish", revision: evening.revision });
        }}
      >
        Post 5:30 results <span aria-hidden="true">→</span>
      </button>
      <small>Posting ends requests and moves the clock to 5:30 PM.</small>
    </>
  );
}

/** Keep both desk entries independently editable without crowding the posting action. */
export function WalkInRequests(props: PanelProps): ReactElement {
  return (
    <details className="evening-walkins">
      <summary>Manage walk-ins</summary>
      <p>
        Choose every hour each player can make. Edits move them to the back of
        the line.
      </p>
      <div>
        {walkIns.map((player) => (
          <Hours key={player} {...props} player={player} />
        ))}
      </div>
    </details>
  );
}
