// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "../src/App.js";
import { applyCommand } from "../src/domain/booking.js";
import { eveningBoard, initialBoard } from "../src/domain/seed.js";
import type { LoadBoard } from "../src/client.js";
import type { Connect } from "../src/live/rooms.js";

afterEach(cleanup);

function open() {
  const connect = vi
    .fn<Connect>()
    .mockResolvedValue({ actor: "warden", board: eveningBoard(false) });
  const load = vi.fn<LoadBoard>();
  const user = userEvent.setup();
  render(<App load={load} connect={connect} />);
  async function press(name: string) {
    const button = await screen.findByRole("button", { name });
    button.focus();
    await user.keyboard("{Enter}");
  }
  return { press, user, load, connect };
}

it("keeps the sample on role change and shows the booking controls only after posting", async () => {
  const { press, load, connect } = open();
  await press("Try the 5:30 list");
  expect(connect).toHaveBeenCalledWith("evening");
  await screen.findByText("4 players, 3 slots");
  expect(screen.queryByText("Advance +10 min")).toBeNull();
  await press("Switch role");
  expect(screen.getByText("Same list, different player")).toBeTruthy();
  const board = eveningBoard(false);
  load.mockResolvedValue(board);
  await press("Student B");
  await screen.findByText("When can you play?");
  expect(screen.queryByText("Book")).toBeNull();
  expect(screen.queryByText("Post 5:30 results")).toBeNull();
  expect(screen.queryByText("Close an hour before posting")).toBeNull();
  await press("Switch role");
  await press("Warden");
  load.mockResolvedValue(
    applyCommand(board, "warden", { kind: "publish", revision: 4 }),
  );
  await press("Post 5:30 results");
  await screen.findByText("Players booked");
  expect(screen.getByText("Advance +10 min")).toBeTruthy();
  expect(screen.queryByText("Host a two-phone race")).toBeNull();
  await press("Replay sample");
  expect(connect).toHaveBeenLastCalledWith("evening");
  await screen.findByText("4 players, 3 slots");
  connect.mockResolvedValue({ actor: "warden", board: initialBoard() });
  await press("Open play");
  expect(connect).toHaveBeenLastCalledWith("reset");
  await screen.findByText("Court board");
});

it("announces the current holder and fresh deadline when a walk-in takes over", async () => {
  let board = applyCommand(eveningBoard(false), "warden", {
    kind: "publish",
    revision: 4,
  });
  const load = vi.fn<LoadBoard>();
  const user = userEvent.setup();
  render(<App load={load} initial={{ room: { actor: "warden", board } }} />);
  const clock = await screen.findByText("Advance +10 min");
  for (const expected of [
    "Demo clock advanced by 10 minutes.",
    "Demo clock advanced by 10 minutes.",
    "Court 2 now · Student B · check in before 6:10 PM",
    "Court 2 now · Dev · check in before 6:20 PM",
  ]) {
    board = applyCommand(board, "warden", { kind: "advance" });
    load.mockResolvedValueOnce(board);
    await user.click(clock);
    expect(screen.getByRole("status").textContent).toBe(expected);
  }
  load.mockResolvedValueOnce(
    applyCommand(board, "warden", {
      kind: "desk",
      student: "Dev",
      operation: "checkin",
      revision: 9,
    }),
  );
  await user.click(screen.getByText("Check in Dev"));
  expect(screen.getByRole("status").textContent).toBe("Dev is checked in.");
});

it("provides a blank list, two player links and a pre-posting closure at the shared desk", async () => {
  const { press, load, connect, user } = open();
  await press("Try the 5:30 list");
  const board = eveningBoard(true);
  connect.mockResolvedValue({
    actor: "warden",
    board,
    invites: { A: "first", B: "second" },
  });
  await press("Host a new list");
  expect(connect).toHaveBeenLastCalledWith("host");
  await screen.findByText(/Each player picks their hours/);
  expect(
    screen.getByText("Requests and results will appear here."),
  ).toBeTruthy();
  expect(screen.queryByText("Replay sample")).toBeNull();
  expect(screen.queryByText("Reset demo")).toBeNull();
  await user.click(screen.getByText("Close an hour before posting"));
  const [first] = screen.getAllByText("Close slot");
  expect.assert(first);
  await user.click(first);
  expect(screen.getByText(/removes the hour from the list/)).toBeTruthy();
  await user.type(
    screen.getByRole("textbox", { name: "Reason for closure" }),
    "Damaged net",
  );
  const command = {
    kind: "close",
    slot: "c2-18",
    reason: "Damaged net",
  } as const;
  load.mockResolvedValue(applyCommand(board, "warden", command));
  await press("Confirm closure");
  expect(load).toHaveBeenLastCalledWith(command);
  expect(screen.getByText("0 players, 2 slots")).toBeTruthy();
  await press("Leave room");
  expect(screen.getByText("Who gets 6 PM?")).toBeTruthy();
});

it("shows the live place before a historic result even when a player has left", async () => {
  const board = applyCommand(eveningBoard(false), "warden", {
    kind: "publish",
    revision: 4,
  });
  const cancelled = applyCommand(board, "B", { kind: "cancel", slot: "c2-18" });
  const load = vi.fn<LoadBoard>().mockResolvedValue(cancelled);
  render(<App load={load} initial={{ room: { actor: "B", board } }} />);
  const result = await screen.findByText("You got 6 PM");
  const booking = screen.getByText("Your booking");
  expect(booking.compareDocumentPosition(result)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  await userEvent.setup().click(screen.getByText("Cancel booking"));
  await screen.findByText("No current booking or queue spot");
  expect(screen.queryByText("You got 6 PM")).toBeNull();
  expect(screen.getByText("Original bookings")).toBeTruthy();
});
