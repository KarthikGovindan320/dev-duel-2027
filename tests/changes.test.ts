import { expect, it } from "vitest";
import { change } from "../src/live/changes.js";
import { applyCommand } from "../src/domain/booking.js";
import { initialBoard } from "../src/domain/seed.js";

const slot = "c2-18";
const booked = applyCommand(initialBoard(), "A", { kind: "book", slot });
const queued = applyCommand(booked, "B", { kind: "queue", slot });
const tick = { kind: "advance" } as const;
it("explains a missed deadline on reconnect, with or without a replacement", () => {
  expect(
    change({ actor: "A", board: queued }, applyCommand(queued, "warden", tick))
      ?.message,
  ).toBe("You missed check-in. Court 2 passed to Student B.");
  expect(
    change({ actor: "A", board: booked }, applyCommand(booked, "warden", tick))
      ?.message,
  ).toBe("You missed check-in. Court 2 is available again.");
});
it("notifies the booking holder and queue of a closure", () => {
  const closed = applyCommand(queued, "warden", {
    kind: "close",
    slot,
    reason: "Roof leak",
  });
  for (const actor of ["A", "B"] as const)
    expect(change({ actor, board: queued }, closed)).toEqual({
      message: "Court 2 closed. Roof leak",
      error: true,
    });
});
it("explains a promotion and missed check-in between two reads", () => {
  const promoted = applyCommand(queued, "warden", tick);
  const missed = applyCommand(promoted, "warden", tick);
  expect(change({ actor: "B", board: queued }, missed)?.message).toBe(
    "You missed check-in. Court 2 is available again.",
  );
  expect(change({ actor: "B", board: queued }, queued)).toBeUndefined();
});
it("distinguishes the end of play and voluntary cancellation from a no-show", () => {
  const playing = applyCommand(booked, "A", { kind: "checkin", slot });
  const cancelled = applyCommand(playing, "A", { kind: "cancel", slot });
  expect(
    change({ actor: "A", board: playing }, { ...cancelled, minute: 1140 })
      ?.message,
  ).toBe("Play ended on Court 2.");
  for (const board of [playing, booked])
    expect(change({ actor: "A", board }, cancelled)).toBeUndefined();
  expect(change({ actor: "warden", board: booked }, booked)).toBeUndefined();
});
it("explains a missed promotion after the checked-in holder cancels", () => {
  const playing = applyCommand(queued, "A", { kind: "checkin", slot });
  const promoted = applyCommand(playing, "A", { kind: "cancel", slot });
  const missed = applyCommand(promoted, "warden", tick);
  expect(change({ actor: "B", board: playing }, missed)?.message).toBe(
    "You missed check-in. Court 2 is available again.",
  );
});
