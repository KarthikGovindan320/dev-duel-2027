// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import Invitations from "../src/live/Invitations.js";
import { roomClient } from "../src/live/rooms.js";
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
    expect((await connect(payload.role ?? "")).actor).toBe(
      payload.role ?? "warden",
    );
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
    await expect(connect(token)).rejects.toThrow("Invalid");
  }
  send.mockResolvedValueOnce(
    Response.json({ error: "Expired" }, { status: 401 }),
  );
  await expect(connect("expired")).rejects.toThrow("Expired");
});
