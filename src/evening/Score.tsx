import type { ReactElement } from "react";
import type { Publication } from "../domain/allocation.js";
import type { Role, Slot } from "../domain/contract.js";
import { playerName } from "../format.js";

interface Receipt {
  result: Publication;
  actor: Role;
  hours: Map<string, string>;
  slots: Slot[];
}

function headline({ result, actor, hours, slots }: Receipt) {
  if (actor === "warden") return "Players booked";
  const own = result.decisions.find((d) => d.student === actor);
  if (!own) return "You didn’t request an hour";
  const hour = own.slot ?? own.standby;
  if (!hour) return "Your hours were closed";
  const current = slots.some(
    (s) =>
      s.id === hour &&
      (own.slot ? s.holder === actor : s.queue.includes(actor)),
  );
  if (!current) return "Original bookings";
  const label = own.slot ? "You got " : "You joined standby for ";
  return label + String(hours.get(hour));
}

function explanation({ result, actor, hours }: Receipt) {
  const alternatives = result.decisions.flatMap(
    ({ student, firstFree, slot }) => {
      if (!slot || slot === firstFree) return [];
      const start = String(hours.get(slot));
      if (!firstFree)
        return [start + " opened up for " + playerName(student) + "."];
      const name = student === actor ? "You" : playerName(student);
      return [name + " also picked " + start + "."];
    },
  );
  if (!alternatives.length)
    return "Both methods fit the same number of players.";
  return alternatives.join(" ");
}

/** Distinguish an immutable receipt from the live booking above it. */
export function Score(props: Receipt): ReactElement {
  const { decisions } = props.result;
  return (
    <>
      <h2 id="evening-title">{headline(props)}</h2>
      <div className="evening-score">
        <span>
          First free{" "}
          <strong>{decisions.filter((d) => d.firstFree).length}</strong>
        </span>
        <span aria-hidden="true">→</span>
        <span>
          Posted <strong>{decisions.filter((d) => d.slot).length}</strong>
        </span>
      </div>
      <p>{explanation(props)}</p>
      <small>
        First free assigns the earliest available choice in request order.
      </small>
    </>
  );
}
