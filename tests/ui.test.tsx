// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, it, expect, vi } from "vitest";
import axe from "axe-core";
import { App } from "../src/App.js";
import { createClient } from "../src/client.js";
import type { Board, Slot } from "../src/domain/contract.js";

afterEach(cleanup);

function court(changes: Partial<Slot> = {}): Slot {
  return {
    id: "c2-18",
    court: "Court 2",
    start: 1080,
    end: 1140,
    holder: null,
    deadline: null,
    queue: [],
    checkedIn: false,
    closed: null,
    ...changes,
  };
}
function board(slot = court(), minute = 1080): Board {
  return {
    minute,
    slots: [
      court({ id: "c1-18", court: "Court 1", holder: "Mira", checkedIn: true }),
      slot,
    ],
    events: [],
  };
}
function open(...responses: (Board | Response)[]) {
  const send = vi.fn<typeof fetch>();
  for (const response of responses)
    send.mockResolvedValueOnce(
      response instanceof Response ? response : Response.json(response),
    );
  const user = userEvent.setup();
  const { container } = render(<App load={createClient(send)} />);
  async function press(name: string) {
    const button = screen.getByRole("button", { name });
    button.focus();
    await user.keyboard("{Enter}");
  }
  async function scan() {
    const result = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  }
  return { send, user, press, scan };
}

it("books, checks in and cancels by keyboard with only one active spot", async () => {
  const booked = court({ holder: "A", deadline: 1090 });
  const { send, user, press, scan } = open(
    board(),
    board(booked),
    board(court({ holder: "A", checkedIn: true })),
    board(),
  );
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Try the 5:30 list" }),
  );
  await user.tab();
  await user.keyboard("{Enter}");
  expect(send).toHaveBeenCalledWith("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"role":"A"}',
  });
  expect(document.activeElement).toBe(screen.getByRole("main"));
  expect(document.title).toContain("Student A");
  expect(screen.getByText("Mira")).toBeTruthy();
  await scan();
  await press("Book");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"book","slot":"c2-18"}' }),
  );
  expect(screen.getByText("Check in before 6:10 PM.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Join queue" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("status"));
  await scan();
  await press("Check in");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"checkin","slot":"c2-18"}' }),
  );
  expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
  await press("Cancel booking");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"cancel","slot":"c2-18"}' }),
  );
  expect(screen.getByRole("button", { name: "Book" })).toBeTruthy();
});

it("shows position, lets the student leave and switches roles for a missed check-in", async () => {
  const booked = court({ holder: "A", deadline: 1090 });
  const queued = board({ ...booked, queue: ["B"] });
  const promoted = board(court({ holder: "B", deadline: 1100 }), 1090);
  promoted.events = [
    { minute: 1090, text: "A missed check-in." },
    { minute: 1090, text: "B was promoted." },
  ];
  const { press, send, user, scan } = open(
    board(booked),
    queued,
    board(booked),
    queued,
    queued,
    promoted,
    promoted,
  );
  await press("Student B");
  const join = async () => {
    const slot = screen.getByRole("article", { name: "Court 2 at 6:00 PM" });
    within(slot).getByRole("button", { name: "Join queue" }).focus();
    await user.keyboard(" ");
  };
  await join();
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"queue","slot":"c2-18"}' }),
  );
  expect(screen.getByText(/Queue position 1/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
  await scan();
  await press("Leave queue");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"cancel","slot":"c2-18"}' }),
  );
  await join();
  await press("Switch role");
  expect(document.activeElement).toBe(screen.getByRole("main"));
  await press("Warden");
  expect(screen.queryByRole("button", { name: "Book" })).toBeNull();
  await press("Advance +10 min");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({ body: '{"kind":"advance"}' }),
  );
  expect(screen.getAllByRole("listitem")[0]?.textContent).toBe(
    "6:10 PMB was promoted.",
  );
  await press("Switch role");
  await press("Student B");
  expect(screen.getByText("Check in before 6:20 PM.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Check in" })).toBeTruthy();
});

it("requires a reason before confirming a closure and displays it as text", async () => {
  const reason = "<b>Maintenance</b>";
  const { send, user, press, scan } = open(
    board(),
    board(court({ closed: reason })),
    board(court(), 1140),
  );
  await press("Warden");
  const slot = within(
    screen.getByRole("article", { name: "Court 2 at 6:00 PM" }),
  );
  const close = slot.getByRole("button", { name: "Close slot" });
  close.focus();
  await user.keyboard("{Enter}");
  await press("Back");
  expect(document.activeElement).toBe(close);
  await user.keyboard("{Enter}");
  await user.tab();
  const field = slot.getByRole("textbox", { name: "Reason for closure" });
  expect(document.activeElement).toBe(field);
  expect(field.getAttribute("maxlength")).toBe("120");
  await user.keyboard("  x ");
  expect(
    slot
      .getByRole("button", { name: "Confirm closure" })
      .hasAttribute("disabled"),
  ).toBe(true);
  await user.clear(field);
  await user.keyboard(` ${reason} `);
  await scan();
  await press("Confirm closure");
  expect(send).toHaveBeenLastCalledWith(
    "/api/action",
    expect.objectContaining({
      body: JSON.stringify({ kind: "close", slot: "c2-18", reason }),
    }),
  );
  expect(slot.getByText(reason)).toBeTruthy();
  expect(slot.queryByRole("button")).toBeNull();
  await press("Advance +10 min");
  expect(screen.getByText("All slots have ended.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Advance +10 min" })).toBeNull();
  expect(screen.getAllByText("Ended")).toHaveLength(2);
});

it("withholds check-in outside the window and handles empty schedules", async () => {
  const future = court({
    id: "c2-19",
    holder: "A",
    start: 1140,
    end: 1200,
    deadline: 1150,
  });
  const { press, send } = open(board(future), board(future, 1150), {
    minute: 1200,
    slots: [],
    events: [],
  });
  await press("Student A");
  expect(screen.getByText(/Check-in opens at 7:00 PM/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
  await press("Refresh");
  expect(send).toHaveBeenLastCalledWith("/api/board", { cache: "no-store" });
  expect(screen.getByText(/Check-in unavailable/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
  await press("Refresh");
  expect(screen.getByText("No courts scheduled.")).toBeTruthy();
});

it("resyncs after a conflict and focuses the server's error without replaying the command", async () => {
  const conflict = () =>
    Response.json({ error: "Already booked." }, { status: 409 });
  const { send, press, scan } = open(
    board(),
    conflict(),
    board(court({ holder: "Dev", queue: ["Isha"] })),
    conflict(),
    new Response("offline", { status: 503 }),
  );
  await press("Student A");
  await press("Book");
  expect(send).toHaveBeenLastCalledWith("/api/board", { cache: "no-store" });
  expect(screen.getByText("Queue · Isha")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("alert"));
  expect(screen.getByRole("alert").textContent).toBe("Already booked.");
  await scan();
  await press("Refresh");
  expect(screen.getByRole("alert").textContent).toContain(
    "Refresh to see the latest board.",
  );
  expect(screen.getByText("Queue · Isha")).toBeTruthy();
  expect(send).toHaveBeenCalledTimes(5);
});

it("allows retry after a failed login and rejects invalid snapshots", async () => {
  const { send, press } = open(
    Response.json({}, { status: 403 }),
    Response.json({ slots: [] }),
    board(),
  );
  await press("Student A");
  expect(screen.getByRole("alert").textContent).toContain("could not process");
  await press("Student A");
  expect(screen.getByRole("alert").textContent).toContain("Unexpected board");
  await press("Student A");
  send.mockRejectedValueOnce(new Error("network"));
  await press("Refresh");
  expect(screen.getByRole("alert").textContent).toContain(
    "Check your connection",
  );
  expect(screen.getByRole("button", { name: "Book" })).toBeTruthy();
});

it("keeps the last board visible and locks actions during a pending refresh", async () => {
  const { press, send } = open(board());
  await press("Student A");
  let release: (response: Response) => void = () => {
    throw new Error("Refresh was never requested");
  };
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  send.mockReturnValueOnce(pending);
  await press("Refresh");
  expect(screen.getByRole("status").textContent).toBe("Updating…");
  expect(screen.getByRole("main").getAttribute("aria-busy")).toBe("true");
  expect(
    screen.getByRole("button", { name: "Book" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(
    screen
      .getByRole("button", { name: "Switch role" })
      .hasAttribute("disabled"),
  ).toBe(true);
  release(Response.json(board()));
  await screen.findByText("Board refreshed.");
  expect(
    screen.getByRole("button", { name: "Book" }).hasAttribute("disabled"),
  ).toBe(false);
});

it("explains the limits before and after joining a checked-in player’s queue", async () => {
  const checked = court({ holder: "Mira", checkedIn: true });
  const { user, press } = open(board(), board({ ...checked, queue: ["A"] }));
  await press("Student A");
  const card = within(
    screen.getByRole("article", { name: "Court 1 at 6:00 PM" }),
  );
  expect(card.getByText("Cancellations only")).toBeTruthy();
  await user.click(card.getByRole("button", { name: "Join queue" }));
  expect(screen.getByText(/only if the player cancels/)).toBeTruthy();
});

it("tells later players a missed check-in only moves them up", async () => {
  const slot = court({ holder: "A", deadline: 1090, queue: ["Isha", "B"] });
  const { press } = open(board(slot));
  await press("Student B");
  expect(screen.getByText(/Queue position 2/).textContent).toContain(
    "you move up",
  );
});
