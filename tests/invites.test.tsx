// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import Invitations from "../src/live/Invitations.js";
import { BoardError } from "../src/client.js";
import { roomClient, restore, type Connect } from "../src/live/rooms.js";
import { initialBoard } from "../src/domain/seed.js";
afterEach(cleanup);
const invites = { A: "a/b+c", B: "other" };
it("shares role-specific URLs with a manual clipboard fallback", async () => {
  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error());
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const { container } = render(<Invitations invites={invites} />);
  expect(container.querySelectorAll("svg")).toHaveLength(2);
  fireEvent.click(screen.getByText("Copy link for A"));
  await screen.findByText("Link copied");
  expect(writeText).toHaveBeenCalledWith(location.origin + "/#join=a%2Fb%2Bc");
  fireEvent.click(screen.getByText("Copy link for B"));
  const field = await screen.findByLabelText<HTMLInputElement>("Link for B");
  field.focus();
  expect(field.selectionEnd).toBe(field.value.length);
  expect(field.value).toBe(location.origin + "/#join=other");
});
it("accepts only the expected room response for each request", async () => {
  const board = initialBoard();
  const send = vi.fn<typeof fetch>();
  const connect = roomClient(send);
  for (const payload of [
    { board, invites },
    { board, role: "A" },
    { board, role: "B" },
  ]) {
    send.mockResolvedValueOnce(Response.json(payload));
    expect(
      (await connect(payload.role ? { token: payload.role } : "room")).actor,
    ).toBe(payload.role ?? "warden");
  }
  expect(send).toHaveBeenCalledWith(
    "/api/join",
    expect.objectContaining({ body: '{"token":"B"}' }),
  );
  for (const [token, payload] of [
    ["x", null],
    ["x", {}],
    ["x", { board, role: "warden" }],
    ["", { board }],
    ["", { board, invites: {} }],
    ["", { board, invites: { A: "x" } }],
  ] as const) {
    send.mockResolvedValueOnce(Response.json(payload));
    await expect(connect(token ? { token } : "room")).rejects.toThrow(
      "Invalid",
    );
  }
  send.mockResolvedValueOnce(
    Response.json({ error: "Expired" }, { status: 401 }),
  );
  await expect(connect({ token: "expired" })).rejects.toThrow("Expired");
});

it("restores only hinted tabs, skips a new invitation and forgets expired roles", async () => {
  const connect = vi.fn<Connect>();
  sessionStorage.clear();
  expect(await restore(connect)).toEqual({});
  sessionStorage.setItem("relay", "active");
  location.hash = "#join=new";
  expect(await restore(connect)).toEqual({});
  expect(connect).not.toHaveBeenCalled();
  history.replaceState(null, "", "/");
  const room = { actor: "A", board: initialBoard() } as const;
  connect
    .mockResolvedValueOnce(room)
    .mockRejectedValueOnce(new Error("offline"))
    .mockRejectedValueOnce(new BoardError(401, "Expired"));
  expect(await restore(connect)).toEqual({ room });
  expect(await restore(connect)).toEqual({ interrupted: true });
  expect(sessionStorage.getItem("relay")).toBe("active");
  expect(await restore(connect)).toEqual({});
  expect(sessionStorage.getItem("relay")).toBeNull();
});

it("restores the host panel only on a live warden board", async () => {
  const send = vi.fn<typeof fetch>();
  const connect = roomClient(send);
  const board = initialBoard();
  const hosted = { ...board, live: { serverNow: 42, nextTickAt: null } };
  send
    .mockResolvedValueOnce(Response.json({ board, role: "warden" }))
    .mockResolvedValueOnce(
      Response.json({ board: hosted, role: "warden", invites }),
    )
    .mockResolvedValueOnce(Response.json({ board, role: "warden" }))
    .mockResolvedValueOnce(Response.json({ board, role: "invalid" }));
  expect(await connect("resume")).toEqual({ board, actor: "warden" });
  expect(await connect("resume")).toEqual({
    actor: "warden",
    board: hosted,
    invites,
  });
  expect(await connect("reset")).toEqual({ actor: "warden", board });
  await expect(connect("practice")).rejects.toThrow("Invalid role");
});
