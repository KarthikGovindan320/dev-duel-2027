// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { App } from "../src/App.js";
import { initialBoard } from "../src/domain/seed.js";
import type { Board } from "../src/domain/contract.js";
import { LiveTime } from "../src/live/LiveTime.js";
import { BoardError } from "../src/client.js";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  history.replaceState(null, "", "/");
});
function live(): Board {
  return { ...initialBoard(), live: { nextTickAt: null, serverNow: 100 } };
}
it("opens the warden invitation panel in place of manual time controls", async () => {
  const connect = vi.fn().mockResolvedValue({
    actor: "warden",
    board: live(),
    invites: { A: "a", B: "b" },
  });
  render(
    <App load={() => Promise.resolve(initialBoard())} connect={connect} />,
  );
  fireEvent.click(screen.getByText("Warden"));
  fireEvent.click(await screen.findByText("Host a two-phone race"));
  expect(await screen.findByText("Invite two players")).toBeTruthy();
  expect(screen.queryByText("Advance +10 min")).toBeNull();
  expect(screen.getByText(/First booking starts/)).toBeTruthy();
  expect(connect).toHaveBeenCalledWith("");
});
it("shows when the final slot has ended", () => {
  render(
    <LiveTime
      board={{ ...live(), minute: 1200 }}
      clock={{ nextTickAt: null, serverNow: 100 }}
    />,
  );
  expect(screen.getByText(/Play ended/)).toBeTruthy();
});
it("keeps an invalid invitation retryable", async () => {
  location.hash = "#join=expired";
  render(
    <App
      load={vi.fn()}
      connect={() => Promise.reject(new BoardError(401, "Expired"))}
    />,
  );
  fireEvent.click(screen.getByText("Join shared court"));
  expect((await screen.findByRole("alert")).textContent).toContain("Expired");
});
async function join(load: () => Promise<Board>) {
  vi.useFakeTimers();
  location.hash = "#join=abc%2Bdef";
  const board = live();
  board.slots = board.slots.map((slot) =>
    slot.id === "c2-18"
      ? { ...slot, holder: "A", queue: ["B"], deadline: 1090 }
      : slot,
  );
  const connect = vi.fn().mockResolvedValue({ actor: "B", board });
  const view = render(<App load={load} connect={connect} />);
  await act(async () => {
    fireEvent.click(screen.getByText("Join shared court"));
    await Promise.resolve();
  });
  expect(location.hash).toBe("");
  expect(connect).toHaveBeenCalledWith("abc+def");
  return view;
}
async function tick() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
}
it("recovers after an interrupted read and announces the handoff without a click", async () => {
  const load = vi.fn<() => Promise<Board>>();
  await join(load);
  const promoted = live();
  promoted.minute = 1090;
  promoted.live = { serverNow: 500, nextTickAt: 20500 };
  promoted.slots = promoted.slots.map((s) =>
    s.id === "c2-18" ? { ...s, holder: "B", deadline: 1100 } : s,
  );
  load
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(live())
    .mockResolvedValueOnce({
      ...promoted,
      live: { serverNow: 300, nextTickAt: 500 },
      slots: promoted.slots.map((s) =>
        s.id === "c2-18" ? { ...s, holder: "A", queue: ["B"] } : s,
      ),
    })
    .mockResolvedValueOnce(promoted);
  await tick();
  expect(screen.getByRole("alert").textContent).toContain("Retrying");
  await tick();
  expect(screen.queryByRole("alert")).toBeNull();
  await tick();
  await tick();
  expect(screen.getByText(/Court 2 is yours/)).toBeTruthy();
  expect(screen.getByText("20s")).toBeTruthy();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(screen.getByText("19s")).toBeTruthy();
  load.mockResolvedValueOnce({
    ...promoted,
    events: [{ minute: 1090, text: "A cancelled." }],
  });
  await tick();
  expect(screen.queryByText(/Court 2 is yours/)).toBeNull();
});
it.each([true, false])(
  "ignores late reads after leaving a room (success=%s)",
  async (success) => {
    const pending = deferredBoard();
    const view = await join(() => pending.promise);
    await tick();
    view.unmount();
    await act(async () => {
      if (success) pending.resolve(live());
      else pending.reject(new Error());
      await Promise.resolve();
    });
    expect(vi.getTimerCount()).toBe(0);
  },
);
function deferredBoard() {
  let resolve!: (value: Board) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<Board>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { resolve, reject, promise };
}
