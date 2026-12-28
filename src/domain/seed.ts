import { checkInDeadline } from "./booking.js";
import type { Board, Slot } from "./contract.js";

const opening = 18 * 60;
const duration = 60;

function slot(court: number, start: number): Slot {
  return {
    id: `c${String(court)}-${String(start / 60)}`,
    court: `Court ${String(court)}`,
    start,
    end: start + duration,
    holder: null,
    checkedIn: false,
    deadline: null,
    queue: [],
    closed: null,
  };
}

/** Give each demo the same opening, leaving both student roles available. */
export function initialBoard(): Board {
  const next = opening + duration;
  const reserved = slot(2, next);
  return {
    minute: opening,
    slots: [
      { ...slot(1, opening), holder: "Mira", checkedIn: true },
      slot(2, opening),
      slot(1, next),
      {
        ...reserved,
        holder: "Dev",
        deadline: checkInDeadline(reserved, opening),
        queue: ["Isha"],
      },
    ],
    events: [],
  };
}
