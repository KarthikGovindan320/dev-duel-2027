import { expect, it } from "vitest";
import { allocate, type Entry } from "../src/domain/allocation.js";

const hours = ["6", "7", "8"];
const groups = ["A", "Mira", "B", "Dev"];

// This oracle enumerates legal seatings, independently of the path search.
// Higher cardinality wins. With equally many seats, an earlier admission wins.
function best(entries: Entry[], used: string[] = [], admitted = ""): string {
  const [current, ...rest] = entries;
  if (!current) return String(used.length) + admitted;
  let result = best(rest, used, admitted + "0");
  for (const slot of current.choices) {
    if (used.includes(slot)) continue;
    const contender = best(rest, [...used, slot], admitted + "1");
    if (contender > result) result = contender;
  }
  return result;
}

it("maximizes bookings and preserves arrival priority for every 4-group, 3-hour input", () => {
  const comparison = { extra: 0, tied: 0 };
  for (let mask = 0; mask < 4096; mask++) {
    const entries = groups.map((student, i) => ({
      student,
      choices: hours.filter((_, j) => mask & (1 << (3 * i + j))),
    }));
    const { decisions } = allocate(entries, hours);
    const seats = decisions.flatMap((d) => (d.slot ? [d.slot] : []));
    // Independently replay the baseline on a shrinking list of open hours.
    const remaining = [...hours];
    for (const entry of entries) {
      const index = remaining.findIndex((hour) => entry.choices.includes(hour));
      const expected = index < 0 ? null : remaining.splice(index, 1)[0];
      if (
        expected !==
        decisions.find((d) => d.student === entry.student)?.firstFree
      )
        throw new Error("Invalid baseline for " + JSON.stringify(entries));
    }
    if (entries.every((entry) => entry.choices.length > 0)) {
      const gain = seats.length - (hours.length - remaining.length);
      if (gain === 1) comparison.extra++;
      if (gain === 0) comparison.tied++;
    }
    const actual =
      String(seats.length) +
      decisions.map((d) => (d.slot ? "1" : "0")).join("");
    const valid = decisions.every(({ slot, student, standby }, i) => {
      const e = entries[i];
      return (
        e?.student === student &&
        (slot
          ? e.choices.includes(slot) && standby === null
          : standby === (e.choices[0] ?? null))
      );
    });
    if (
      !valid ||
      new Set(seats).size !== seats.length ||
      actual !== best(entries)
    )
      throw new Error("Invalid allocation for " + JSON.stringify(entries));
  }
  // Seven nonempty choices per player. These are input counts, not demand estimates.
  expect(comparison).toEqual({ extra: 293, tied: 2108 });
});

it("compares the same entries after a closure and does not move a provisional group needlessly", () => {
  const entries = [
    { student: "A", choices: ["8", "6", "7"] },
    { student: "B", choices: ["6", "7"] },
    { student: "Mira", choices: ["8"] },
  ];
  expect(allocate(entries, ["6", "7"]).decisions).toEqual([
    { student: "A", slot: "6", firstFree: "6", standby: null },
    { student: "B", slot: "7", firstFree: "7", standby: null },
    { student: "Mira", slot: null, firstFree: null, standby: null },
  ]);
});
