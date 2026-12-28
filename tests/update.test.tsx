// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeskUpdate } from "../src/DeskUpdate.js";
import { applyCommand } from "../src/domain/booking.js";
import { initialBoard } from "../src/domain/seed.js";

afterEach(cleanup);

it("copies only court data and clears old feedback when the board changes", async () => {
  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error());
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const board = initialBoard();
  const view = render(<DeskUpdate board={board} />);
  fireEvent.click(screen.getByText("Group chat update"));
  fireEvent.click(screen.getByRole("button", { name: "Copy update" }));
  expect((await screen.findByRole("status")).textContent).toContain("Copied.");
  expect(writeText).toHaveBeenCalledWith(
    [
      "Court Relay · Demo board at 6:00 PM",
      "6:00 PM · Court 1 — Mira · checked in",
      "6:00 PM · Court 2 — Available",
      "7:00 PM · Court 1 — Available",
      "7:00 PM · Court 2 — Dev · check in before 7:10 PM",
      "  Queue · Isha",
    ].join("\n"),
  );
  const closed = applyCommand(board, "warden", {
    kind: "close",
    slot: "c2-18",
    reason: "Roof\nleak",
  });
  view.rerender(<DeskUpdate board={closed} />);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByText(/Closed · Roof leak/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Copy update" }));
  expect((await screen.findByRole("status")).textContent).toContain(
    "Select the update",
  );
  view.rerender(<DeskUpdate board={{ ...board, minute: 1140 }} />);
  expect(screen.getByText(/Court 2 — Ended/)).toBeTruthy();
});
