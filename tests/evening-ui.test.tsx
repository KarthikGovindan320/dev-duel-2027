// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { it, expect, vi, afterEach } from "vitest";
import { applyCommand } from "../src/domain/booking.js";
import type { Board, Command, Role } from "../src/domain/contract.js";
import { eveningBoard } from "../src/domain/seed.js";
import EveningPanel from "../src/evening/EveningPanel.js";

afterEach(cleanup);
const sample = eveningBoard(false);
const empty = eveningBoard(true);
const six = "c2-18",
  seven = "c2-19",
  eight = "c2-20";

function publish(board: Board) {
  expect.assert(board.evening);
  return applyCommand(board, "warden", {
    kind: "publish",
    revision: board.evening.revision,
  });
}
function close(board: Board, slot: string) {
  return applyCommand(board, "warden", {
    kind: "close",
    slot,
    reason: "Broken net",
  });
}
function button(name: string) {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}
function checkbox(name: string) {
  return screen.getByRole<HTMLInputElement>("checkbox", { name });
}

function open(initial: Board, role: Role = "warden") {
  const onAction = vi.fn<(command: Command) => void>();
  const user = userEvent.setup();
  function panel(board: Board, actor: Role, busy: boolean) {
    expect.assert(board.evening);
    return (
      <EveningPanel
        board={board}
        evening={board.evening}
        actor={actor}
        busy={busy}
        onAction={onAction}
      />
    );
  }
  const view = render(panel(initial, role, false));
  return {
    onAction,
    user,
    show: (board: Board, actor = role, busy = false) => {
      view.rerender(panel(board, actor, busy));
    },
    scan: async () => {
      const result = await axe.run(view.container, {
        rules: { "color-contrast": { enabled: false } },
      });
      expect(result.violations).toEqual([]);
    },
  };
}

it("posts the exact list shown, in order, and explains the extra booking and tie", async () => {
  const { show, user, onAction, scan } = open(sample);
  expect(
    screen.getByRole("heading", { name: "4 players, 3 slots" }),
  ).toBeTruthy();
  const requests = screen.getByRole("table", {
    name: "Hours each player can make",
  });
  expect(
    within(requests)
      .getAllByRole("rowheader")
      .map((h) => h.textContent),
  ).toEqual(["1 Student A", "2 Mira", "3 Student B", "4 Dev"]);
  expect(
    within(requests).getAllByRole("cell", { name: "Listed" }),
  ).toHaveLength(6);
  await scan();
  await user.tab();
  expect(document.activeElement).toBe(button("Post 5:30 results"));
  await user.keyboard("{Enter}");
  expect(onAction).toHaveBeenCalledExactlyOnceWith({
    kind: "publish",
    revision: 4,
  });
  show(sample, "warden", true);
  expect(button("Post 5:30 results").disabled).toBe(true);
  const posted = publish(sample);
  show(posted);
  expect(screen.queryByText("Post 5:30 results")).toBeNull();
  expect(screen.getByText("First free", { selector: "span" }).textContent).toBe(
    "First free 2",
  );
  expect(screen.getByText("Posted", { selector: "span" }).textContent).toBe(
    "Posted 3",
  );
  expect(screen.getAllByRole("cell").map((c) => c.textContent)).toEqual([
    "6 PM",
    "7 PM",
    "7 PM",
    "8 PM",
    "None",
    "6 PM",
    "None",
    "Standby 6 PM",
  ]);
  expect(screen.getByText(/Student B asked for 6 PM before Dev/)).toBeTruthy();
  expect(screen.getByText(/6 PM opened up for Student B/)).toBeTruthy();
  await scan();
  show(posted, "A");
  expect(screen.getByText(/You also picked 7 PM/)).toBeTruthy();
  show(close(posted, six), "B");
  expect(
    screen.getByRole("heading", { name: "Original bookings" }),
  ).toBeTruthy();
  expect(screen.queryByText("You got 6 PM")).toBeNull();
  expect(screen.queryByText(/Closed at posting/)).toBeNull();
  expect(screen.queryByText("Walk-ins now")).toBeNull();
  await scan();
});

it("explains a second standby player's own hour and keeps the receipt after promotion", () => {
  const mira = applyCommand(empty, "warden", {
    kind: "walkin",
    student: "Mira",
    choices: [six],
    revision: 0,
  });
  const dev = applyCommand(mira, "warden", {
    kind: "walkin",
    student: "Dev",
    choices: [seven],
    revision: 1,
  });
  const a = applyCommand(dev, "A", {
    kind: "request",
    choices: [six],
    revision: 2,
  });
  const b = applyCommand(a, "B", {
    kind: "request",
    choices: [seven],
    revision: 3,
  });
  const posted = publish(b);
  const { show } = open(posted, "B");
  expect(screen.getByText(/Dev asked for 7 PM before Student B/)).toBeTruthy();
  expect(screen.getByText(/Both methods fit the same number/)).toBeTruthy();
  show(
    applyCommand(posted, "warden", {
      kind: "desk",
      operation: "cancel",
      student: "Dev",
      revision: 5,
    }),
  );
  expect(
    screen.getByRole("heading", { name: "Original bookings" }),
  ).toBeTruthy();
  expect(screen.getByRole("cell", { name: "Standby 7 PM" })).toBeTruthy();
});

it("lets students request, change or withdraw only their own listed hours by keyboard", async () => {
  const { user, onAction, show, scan } = open(empty, "A");
  expect(screen.getByText(/Choose your hours to join/)).toBeTruthy();
  expect(screen.getByText(/Edits move you to the back/)).toBeTruthy();
  expect(button("Request hours").disabled).toBe(true);
  expect(screen.queryByText("Manage walk-ins")).toBeNull();
  await user.tab();
  await user.keyboard(" ");
  expect(checkbox("6 PM").checked).toBe(true);
  await user.click(checkbox("8 PM"));
  await user.click(button("Request hours"));
  const request: Command = {
    kind: "request",
    choices: [six, eight],
    revision: 0,
  };
  expect(onAction).toHaveBeenCalledExactlyOnceWith(request);
  const saved = applyCommand(empty, "A", request);
  show(saved);
  expect(button("Save changes").disabled).toBe(true);
  await user.click(checkbox("6 PM"));
  await user.click(checkbox("6 PM"));
  expect(button("Save changes").disabled).toBe(true);
  await user.click(checkbox("8 PM"));
  await user.click(button("Save changes"));
  expect(onAction).toHaveBeenLastCalledWith({
    kind: "request",
    choices: [six],
    revision: 1,
  });
  await user.click(button("Withdraw request"));
  expect(onAction).toHaveBeenLastCalledWith({
    kind: "request",
    choices: [],
    revision: 1,
  });
  await scan();
});

it("retains the open part of a draft when the desk closes an hour during polling", async () => {
  const { user, show, onAction } = open(empty, "A");
  await user.click(checkbox("6 PM"));
  await user.click(checkbox("7 PM"));
  const changed = close(empty, eight);
  show(changed);
  expect(checkbox("6 PM").checked).toBe(true);
  expect(checkbox("7 PM").checked).toBe(true);
  show(close(changed, seven));
  expect(checkbox("7 PM closed").checked).toBe(false);
  await user.click(button("Request hours"));
  expect(onAction).toHaveBeenCalledExactlyOnceWith({
    kind: "request",
    choices: [six],
    revision: 2,
  });
});

it("retains drafts on unrelated updates but replaces stale hours on another edit, role switch or closure", async () => {
  const { user, show, onAction } = open(sample, "A");
  await user.click(checkbox("8 PM"));
  const other = applyCommand(sample, "B", {
    kind: "request",
    choices: [],
    revision: 4,
  });
  show(other);
  expect(checkbox("8 PM").checked).toBe(true);
  await user.click(button("Save changes"));
  expect(onAction).toHaveBeenCalledExactlyOnceWith({
    kind: "request",
    choices: [six, seven, eight],
    revision: 5,
  });
  const changed = applyCommand(other, "A", {
    kind: "request",
    choices: [eight],
    revision: 5,
  });
  show(changed);
  expect(checkbox("6 PM").checked).toBe(false);
  expect(button("Save changes").disabled).toBe(true);
  await user.click(checkbox("7 PM"));
  show(close(changed, seven));
  expect(checkbox("7 PM closed").disabled).toBe(true);
  expect(checkbox("7 PM closed").checked).toBe(false);
  expect(button("Save changes").disabled).toBe(true);
  show(changed, "B");
  expect(checkbox("8 PM").checked).toBe(false);
  expect(screen.queryByText("Withdraw request")).toBeNull();
});

it("keeps a walk-in draft independent while the other player is saved, edited and withdrawn", async () => {
  const { user, onAction, show, scan } = open(empty);
  expect(screen.getByText(/Add a walk-in/)).toBeTruthy();
  await user.click(screen.getByText("Manage walk-ins"));
  const mira = () => within(screen.getByRole("group", { name: "Mira" }));
  const dev = within(screen.getByRole("group", { name: "Dev" }));
  await user.click(dev.getByLabelText("6 PM"));
  await user.click(mira().getByLabelText("7 PM"));
  await user.click(button("Save Mira’s hours"));
  const command: Command = {
    kind: "walkin",
    student: "Mira",
    revision: 0,
    choices: [seven],
  };
  expect(onAction).toHaveBeenCalledExactlyOnceWith(command);
  const saved = applyCommand(empty, "warden", command);
  show(saved);
  expect(dev.getByLabelText<HTMLInputElement>("6 PM").checked).toBe(true);
  await user.click(mira().getByLabelText("8 PM"));
  await user.click(button("Save Mira’s hours"));
  expect(onAction).toHaveBeenLastCalledWith({
    ...command,
    revision: 1,
    choices: [seven, eight],
  });
  await user.click(button("Withdraw Mira"));
  expect(onAction).toHaveBeenLastCalledWith({
    ...command,
    revision: 1,
    choices: [],
  });
  await user.click(button("Save Dev’s hours"));
  expect(onAction).toHaveBeenLastCalledWith({
    ...command,
    student: "Dev",
    revision: 1,
    choices: [six],
  });
  await scan();
  show(close(close(saved, six), seven));
  expect(
    screen.getByRole("heading", { name: "1 player, 1 slot" }),
  ).toBeTruthy();
});

it("checks in a promoted walk-in only during the window and releases either a spot or a booking", async () => {
  let board = publish(sample);
  const { user, show, onAction } = open(board);
  expect(screen.queryByText(/Check in/)).toBeNull();
  await user.click(button("Release Dev"));
  const release: Command = {
    kind: "desk",
    student: "Dev",
    operation: "cancel",
    revision: 5,
  };
  expect(onAction).toHaveBeenCalledExactlyOnceWith(release);
  for (let i = 0; i < 4; i++)
    board = applyCommand(board, "warden", { kind: "advance" });
  show(board);
  await user.click(button("Check in Dev"));
  const checkin: Command = { ...release, operation: "checkin", revision: 9 };
  expect(onAction).toHaveBeenLastCalledWith(checkin);
  board = applyCommand(board, "warden", checkin);
  show(board);
  expect(screen.queryByText("Check in Dev")).toBeNull();
  expect(screen.getByText(/Dev · 6 PM · Checked in/)).toBeTruthy();
  await user.click(button("Release Dev"));
  expect(onAction).toHaveBeenLastCalledWith({ ...release, revision: 10 });
  show(close(close(board, six), eight));
  expect(screen.queryByText("Walk-ins now")).toBeNull();
  expect(screen.getByText(/Student B asked for 6 PM before Dev/)).toBeTruthy();
});

it("distinguishes standby, no open choice and no request from a booking", async () => {
  const wait = publish(
    applyCommand(sample, "B", { kind: "request", choices: [six], revision: 4 }),
  );
  const { show, scan } = open(wait, "B");
  expect(
    screen.getByRole("heading", { name: "You joined standby for 6 PM" }),
  ).toBeTruthy();
  show(publish(close(sample, six)));
  expect(screen.getByText("Closed at posting · 6 PM")).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "Your hours were closed" }),
  ).toBeTruthy();
  show(publish(empty));
  expect(
    screen.getByRole("heading", { name: "You didn’t request an hour" }),
  ).toBeTruthy();
  expect(screen.getByText("No requests at posting.")).toBeTruthy();
  await scan();
});
