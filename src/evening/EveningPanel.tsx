import type { ReactElement } from "react";
import { playerName } from "../format.js";
import { hour, type PanelProps } from "./panel.js";
import { RequestAction, WalkInRequests } from "./Requests.js";
import { Score } from "./Score.js";
import { Outcomes, WalkInDesk } from "./Results.js";
import "./evening.css";

function Availability({ evening, board, actor }: PanelProps) {
  return (
    <>
      <table className="evening-hours">
        <caption className="evening-hidden">Hours each player can make</caption>
        <thead>
          <tr>
            <th scope="col">Request order</th>
            {board.slots.map((s) => (
              <th scope="col" key={s.id}>
                {hour(s.start)}
                {s.closed && <small>Closed</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {evening.entries.map(({ student, choices }, i) => (
            <tr key={student}>
              <th scope="row">
                <span className="evening-order">{i + 1} </span>
                {playerName(student)}
                {actor === student && " (you)"}
              </th>
              {board.slots.map((s) => {
                const listed = choices.includes(s.id);
                return (
                  <td key={s.id} data-listed={listed && !s.closed}>
                    <span className="evening-hidden">
                      {listed ? "Listed" : "Not listed"}
                    </span>
                    <span aria-hidden="true">{listed ? "✓" : "–"}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {evening.entries.length === 0 ? (
        <p>
          No requests yet.{" "}
          {actor === "warden"
            ? "Add a walk-in or invite students before posting."
            : "Choose your hours to join the list."}
        </p>
      ) : (
        <p>✓ Listed by the player. Closed hours don’t count.</p>
      )}
    </>
  );
}

/** Show the list being reviewed or the immutable publication, with role-specific actions. */
export default function EveningPanel(props: PanelProps): ReactElement {
  const { actor, evening, board } = props;
  const { result } = evening;
  const hours = new Map(board.slots.map((s) => [s.id, hour(s.start)]));
  return (
    <section className="evening" aria-labelledby="evening-title">
      <div className="evening-sheet">
        <div className="evening-lead">
          <span className="kicker">
            Court 2 · {result ? "5:30 PM receipt" : "Requests open"}
          </span>
          {result ? (
            <Score
              result={result}
              actor={actor}
              hours={hours}
              slots={board.slots}
            />
          ) : (
            <RequestAction {...props} />
          )}
        </div>
        <div className="evening-list">
          {result ? (
            <Outcomes result={result} actor={actor} hours={hours} />
          ) : (
            <Availability {...props} />
          )}
        </div>
      </div>
      {actor === "warden" &&
        (result ? <WalkInDesk {...props} /> : <WalkInRequests {...props} />)}
    </section>
  );
}
