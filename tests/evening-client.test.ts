import { it, expect, vi } from "vitest";
import { eveningBoard } from "../src/domain/seed.js";
import { applyCommand } from "../src/domain/booking.js";
import { isBoard } from "../src/snapshot.js";
import { change } from "../src/live/changes.js";
import { roomClient } from "../src/live/rooms.js";

const sample = eveningBoard(false);
const posted = applyCommand(sample, "warden", { kind: "publish", revision: 4 });
it("checks the evening envelope before displaying server results", () => {
  expect(isBoard(sample)).toBe(true);
  expect(isBoard(posted)).toBe(true);
  const original = posted.evening;
  for (const evening of [
    null,
    {},
    { ...original, revision: "2" },
    { ...original, entries: [null] },
    { ...original, entries: [{ student: "A", choices: [1] }] },
    {
      ...original,
      result: { open: ["slot"], decisions: [{ student: "A", slot: 1 }] },
    },
    { ...original, result: { open: null } },
  ]) {
    expect(isBoard({ ...posted, evening })).toBe(false);
  }
});
it("retains the warden's invitations on a shared evening and omits them for a solo sample", async () => {
  const send = vi.fn<typeof fetch>();
  const connect = roomClient(send);
  const board = eveningBoard(true);
  const invites = { A: "a", B: "b" };
  send.mockResolvedValueOnce(Response.json({ board: sample, role: "warden" }));
  expect(await connect("evening")).toEqual({ board: sample, actor: "warden" });
  for (const access of ["host", "resume"] as const) {
    send.mockResolvedValueOnce(
      Response.json({ board, role: "warden", invites }),
    );
    expect(await connect(access)).toEqual({ board, actor: "warden", invites });
  }
});
it("announces publication on another phone and waits for the actual check-in window", () => {
  expect(change({ actor: "B", board: sample }, posted)?.message).toContain(
    "5:30 PM",
  );
  const a = applyCommand(eveningBoard(true), "A", {
    kind: "request",
    choices: ["c2-18"],
    revision: 0,
  });
  const b = applyCommand(a, "B", {
    kind: "request",
    choices: ["c2-18"],
    revision: 1,
  });
  const board = applyCommand(b, "warden", { kind: "publish", revision: 2 });
  const next = applyCommand(board, "A", { kind: "cancel", slot: "c2-18" });
  expect(change({ actor: "B", board }, next)?.message).toContain(
    "Check in at 6:00 PM",
  );
});
