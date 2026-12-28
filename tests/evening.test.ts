import { expect, it } from "vitest";
import { applyCommand } from "../src/domain/booking.js";
import {
  BookingConflict,
  command,
  type Board,
  type Command,
  type Role,
} from "../src/domain/contract.js";
import { eveningBoard, initialBoard } from "../src/domain/seed.js";

const sample = eveningBoard(false);
const publish = { kind: "publish", revision: 4 } as const;
const posted = applyCommand(sample, "warden", publish);
const six = "c2-18",
  seven = "c2-19",
  eight = "c2-20";
const close = { kind: "close", slot: six, reason: "Loose net" } as const;
const desk = {
  kind: "desk",
  operation: "checkin",
  student: "Dev",
  revision: 9,
} as const;

it("publishes at the advertised time with a receipt for the group who must wait", () => {
  expect(sample.minute).toBe(1040);
  expect(sample.slots.every((s) => !s.holder)).toBe(true);
  expect(posted.minute).toBe(1050);
  expect(posted.evening?.result).toEqual({
    open: [six, seven, eight],
    decisions: [
      { student: "A", slot: seven, firstFree: six, standby: null },
      { student: "Mira", slot: eight, firstFree: seven, standby: null },
      { student: "B", slot: six, firstFree: null, standby: null },
      { student: "Dev", slot: null, firstFree: null, standby: six },
    ],
  });
  expect(posted.slots.map((s) => [s.holder, s.queue, s.deadline])).toEqual([
    ["B", ["Dev"], 1090],
    ["A", [], 1150],
    ["Mira", [], 1210],
  ]);
  expect(posted.events.at(-1)?.minute).toBe(posted.minute);
});

it("starts shared evenings empty, normalizes hours, and puts amended entries at the end", () => {
  const empty = eveningBoard(true);
  const a = applyCommand(empty, "A", {
    kind: "request",
    choices: [eight, six],
    revision: 0,
  });
  expect(a.evening?.entries).toEqual([{ student: "A", choices: [six, eight] }]);
  const b = applyCommand(a, "B", {
    kind: "request",
    choices: [eight],
    revision: 1,
  });
  const amended = applyCommand(b, "A", {
    kind: "request",
    choices: [eight],
    revision: 2,
  });
  const withdrawn = applyCommand(amended, "A", {
    kind: "request",
    choices: [],
    revision: 3,
  });
  expect(amended.evening?.entries.map((e) => e.student)).toEqual(["B", "A"]);
  expect(withdrawn.evening?.entries).toEqual([
    { student: "B", choices: [eight] },
  ]);
  const back = applyCommand(withdrawn, "A", {
    kind: "request",
    choices: [eight],
    revision: 4,
  });
  expect(back.evening?.entries).toEqual(amended.evening?.entries);
  expect(() =>
    applyCommand(back, "warden", { kind: "publish", revision: 3 }),
  ).toThrow(/list changed/);
});

it("keeps the original receipt when a court closes and excludes earlier closures", () => {
  const before = applyCommand(sample, "warden", close);
  const fewer = applyCommand(before, "warden", {
    kind: "publish",
    revision: 5,
  });
  expect(fewer.evening?.result?.open).toEqual([seven, eight]);
  expect(fewer.slots[0]).toMatchObject({
    holder: null,
    closed: "Loose net",
    queue: [],
  });
  const after = applyCommand(posted, "warden", close);
  expect(after.evening?.result).toEqual(posted.evening?.result);
  expect(after.slots.map((s) => s.holder)).toEqual([null, "A", "Mira"]);
});

it("lets a walk-in play after a missed check-in without rewriting the publication", () => {
  let board = posted;
  for (let n = 0; n < 4; n++)
    board = applyCommand(board, "warden", { kind: "advance" });
  expect(board.slots[0]).toMatchObject({ holder: "Dev", deadline: 1100 });
  board = applyCommand(board, "warden", desk);
  expect(board.slots[0]?.checkedIn).toBe(true);
  const gone = applyCommand(board, "warden", {
    ...desk,
    operation: "cancel",
    revision: 10,
  });
  expect(gone.slots[0]?.holder).toBeNull();
  expect(gone.evening?.result).toEqual(posted.evening?.result);
});

it("serializes the waiting list and allows a walk-in to leave it", () => {
  const gone = applyCommand(posted, "warden", {
    ...desk,
    operation: "cancel",
    revision: 5,
  });
  expect(gone.slots[0]).toMatchObject({ holder: "B", queue: [] });
});

it("refuses invalid, stale and unauthorized commands without changing any snapshot", () => {
  const bad: [Board, Role, Command][] = [
    [initialBoard(), "warden", publish],
    [sample, "A", publish],
    [sample, "warden", { kind: "request", choices: [six], revision: 4 }],
    [
      sample,
      "B",
      { kind: "walkin", choices: [], student: "Mira", revision: 4 },
    ],
    [sample, "B", { kind: "book", slot: six }],
    [sample, "warden", { kind: "advance" }],
    [sample, "A", { kind: "request", choices: [six, six], revision: 4 }],
    [sample, "A", { kind: "request", choices: ["missing"], revision: 4 }],
    [eveningBoard(true), "B", { kind: "request", choices: [], revision: 0 }],
    [sample, "warden", { ...desk, revision: 4 }],
    [posted, "B", { ...desk, revision: 5 }],
    [posted, "warden", { ...desk, revision: 5 }],
    [posted, "warden", { kind: "publish", revision: 5 }],
    [posted, "A", { kind: "request", choices: [], revision: 5 }],
  ];
  for (const [board, role, input] of bad) {
    const original = structuredClone(board);
    expect(() => applyCommand(board, role, input)).toThrow(BookingConflict);
    expect(board).toEqual(original);
  }
});

it("accepts only the two walk-ins, one group of choices, and the observed revision", () => {
  for (const invalid of [
    { ...desk, student: "A" },
    { kind: "walkin", choices: [], student: "B", revision: 1 },
    { kind: "request", student: "B", revision: 0, choices: [six] },
    { kind: "request", revision: 1, choices: [six, seven, eight, six] },
    { kind: "publish", revision: -1 },
    { kind: "publish" },
    { ...publish, revision: 2.5 },
  ])
    expect(command.safeParse(invalid).success).toBe(false);
});
