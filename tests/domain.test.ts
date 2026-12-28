import { expect, it } from "vitest";
import * as fc from "fast-check";
import { applyCommand } from "../src/domain/booking.js";
import {
  Conflict,
  type Board,
  type Command,
  type Role,
} from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";

const slot = "c2-18";
const book = { kind: "book", slot } as const;
const queue = { kind: "queue", slot } as const;
const cancel = { kind: "cancel", slot } as const;
const checkin = { kind: "checkin", slot } as const;
const close = { kind: "close", slot, reason: "Wet floor" } as const;
const advance = { kind: "advance" } as const;

function tick(board: Board, count = 1): Board {
  for (let i = 0; i < count; i++)
    board = applyCommand(board, "warden", advance);
  return board;
}

function waiting() {
  return applyCommand(applyCommand(initialBoard(), "A", book), "B", queue);
}

it("starts independent demos with a free Court 2 at 6 pm", () => {
  const start = initialBoard();
  const booked = applyCommand(start, "A", book);
  expect(start.minute).toBe(1080);
  expect(start.slots[1]).toEqual({
    id: slot,
    court: "Court 2",
    start: 1080,
    end: 1140,
    holder: null,
    checkedIn: false,
    deadline: null,
    queue: [],
    closed: null,
  });
  expect(booked.slots[1]).toMatchObject({ holder: "A", deadline: 1090 });
  expect(start).toEqual(initialBoard());
});

it("promotes the first student and releases an unanswered offer ten minutes later", () => {
  const promoted = tick(waiting());
  expect(promoted.slots[1]).toMatchObject({
    holder: "B",
    queue: [],
    deadline: 1100,
  });
  expect(promoted.events.slice(-2)).toEqual([
    { minute: 1090, text: "Court 2 (18:00) — A missed check-in." },
    { minute: 1090, text: "Court 2 (18:00) — B was promoted from the queue." },
  ]);
  const released = tick(promoted);
  expect(released.slots[1]).toMatchObject({ holder: null, deadline: null });
  expect(applyCommand(released, "A", book).slots[1]?.deadline).toBe(1110);
});

it("keeps FIFO order across a withdrawal, rejoin and cancellation during play", () => {
  const current = "c1-18";
  let board = applyCommand(initialBoard(), "A", { ...queue, slot: current });
  board = applyCommand(board, "B", { ...queue, slot: current });
  board = applyCommand(board, "A", { ...cancel, slot: current });
  expect(board.slots[0]?.queue).toEqual(["B"]);
  board = applyCommand(board, "A", { ...queue, slot: current });
  expect(board.slots[0]?.queue).toEqual(["B", "A"]);
  const checked = applyCommand(waiting(), "A", checkin);
  const after = applyCommand(tick(checked, 2), "A", cancel);
  expect(after.slots[1]).toMatchObject({
    holder: "B",
    checkedIn: false,
    deadline: 1110,
  });
  expect(after.events.at(-1)?.text).toContain("B was promoted");
});

it("offers a future slot in join order across three missed check-ins", () => {
  const join = { ...queue, slot: "c2-19" };
  const full = applyCommand(applyCommand(initialBoard(), "B", join), "A", join);
  const first = tick(full, 7);
  expect(first.slots[3]).toMatchObject({ holder: "Isha", queue: ["B", "A"] });
  const second = tick(first);
  expect(second.slots[3]).toMatchObject({ holder: "B", queue: ["A"] });
  expect(tick(second).slots[3]).toMatchObject({ holder: "A", queue: [] });
});

it("holds future bookings through the start and checked-in bookings until play ends", () => {
  const future = "c1-19";
  const booked = applyCommand(initialBoard(), "A", { ...book, slot: future });
  expect(booked.slots[2]?.deadline).toBe(1150);
  expect(() => applyCommand(booked, "A", { ...checkin, slot: future })).toThrow(
    Conflict,
  );
  const checked = applyCommand(tick(booked, 6), "A", {
    ...checkin,
    slot: future,
  });
  expect(tick(checked).slots[2]).toMatchObject({
    holder: "A",
    checkedIn: true,
    deadline: null,
  });
  const ended = tick(checked, 6);
  expect(ended.slots[2]).toMatchObject({ holder: null, checkedIn: false });
  expect(() => tick(ended)).toThrow(Conflict);
});

it("ends a slot before processing a simultaneous no-show and clears the queue", () => {
  const late = applyCommand(tick(initialBoard(), 5), "A", book);
  const ended = tick(applyCommand(late, "B", queue));
  expect(ended.slots[1]).toMatchObject({
    holder: null,
    deadline: null,
    queue: [],
  });
  expect(ended.events.some((event) => event.text.includes("promoted"))).toBe(
    false,
  );
  expect(() => applyCommand(ended, "B", book)).toThrow(Conflict);
});

it("preserves a warden's reason and frees everyone displaced by closure", () => {
  const closed = applyCommand(waiting(), "warden", close);
  expect(closed.slots[1]).toMatchObject({
    holder: null,
    checkedIn: false,
    deadline: null,
    queue: [],
    closed: "Wet floor",
  });
  expect(closed.events.at(-1)?.text).toContain("Wet floor");
  expect(() => applyCommand(closed, "A", book)).toThrow(Conflict);
  expect(
    applyCommand(closed, "B", { ...book, slot: "c1-19" }).slots[2]?.holder,
  ).toBe("B");
});

it("rejects illegal transitions without changing activity or claims", () => {
  const taken = applyCommand(initialBoard(), "A", book);
  const checked = applyCommand(taken, "A", checkin);
  const cases: [Board, Role, Command][] = [
    [initialBoard(), "warden", book],
    [taken, "A", advance],
    [taken, "B", close],
    [taken, "warden", { ...close, reason: "  " }],
    [taken, "warden", { ...close, reason: "bad\0reason" }],
    [initialBoard(), "A", { ...book, slot: "unknown" }],
    [initialBoard(), "A", queue],
    [taken, "B", book],
    [taken, "A", queue],
    [waiting(), "B", { ...book, slot: "c1-19" }],
    [taken, "B", cancel],
    [taken, "B", checkin],
    [checked, "A", checkin],
    [{ ...taken, minute: 1090 }, "A", checkin],
  ];
  for (const [board, actor, input] of cases) {
    const before = structuredClone(board);
    expect(() => applyCommand(board, actor, input)).toThrow(Conflict);
    expect(board).toEqual(before);
  }
});

it("keeps claims unique and time windows valid across generated command sequences", async () => {
  const action = fc.record({
    actor: fc.constantFrom("A", "B", "warden"),
    kind: fc.constantFrom(
      "book",
      "queue",
      "cancel",
      "checkin",
      "close",
      "advance",
    ),
    slot: fc.constantFrom(...initialBoard().slots.map((s) => s.id)),
  } as const);
  await fc.assert(
    fc.property(
      fc.array(action, { minLength: 10, maxLength: 40 }),
      (actions) => {
        let board = initialBoard();
        for (const { actor, kind, slot } of actions) {
          try {
            board = applyCommand(board, actor, {
              kind,
              slot,
              reason: "Maintenance",
            });
          } catch (error) {
            expect(error).toBeInstanceOf(Conflict);
          }
          const claims = board.slots.flatMap((s) =>
            s.holder === null ? [] : [s.holder, ...s.queue],
          );
          expect(new Set(claims).size).toBe(claims.length);
          for (const s of board.slots) {
            if (s.closed !== null || board.minute >= s.end)
              expect(s.holder).toBeNull();
            if (s.holder === null) expect(s.queue).toHaveLength(0);
            expect(s.deadline !== null).toBe(s.holder !== null && !s.checkedIn);
            if (s.deadline !== null)
              expect(s.deadline > board.minute && s.deadline <= s.end).toBe(
                true,
              );
          }
        }
      },
    ),
  );
});
