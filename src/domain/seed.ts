import { checkInDeadline } from "./claims.js";
import { applyCommand } from "./booking.js";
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

/** The sample uses the same actions as a new, empty two-phone evening. */
export function eveningBoard(shared: boolean): Board {
  const board: Board = {
    minute: 17 * 60 + 20,
    slots: [opening, opening + duration, opening + duration * 2].map((start) =>
      slot(2, start),
    ),
    events: [],
    evening: { shared, revision: 0, entries: [], result: null },
  };
  if (shared) return board;
  const a = applyCommand(board, "A", {
    kind: "request",
    choices: ["c2-18", "c2-19"],
    revision: 0,
  });
  const walkIn = applyCommand(a, "warden", {
    kind: "walkin",
    student: "Mira",
    choices: ["c2-19", "c2-20"],
    revision: 1,
  });
  const b = applyCommand(walkIn, "B", {
    kind: "request",
    choices: ["c2-18"],
    revision: 2,
  });
  return applyCommand(b, "warden", {
    kind: "walkin",
    student: "Dev",
    choices: ["c2-18"],
    revision: 3,
  });
}
