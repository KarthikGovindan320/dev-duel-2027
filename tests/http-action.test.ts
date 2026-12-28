import { expect, it } from "vitest";
import {
  BookingConflict,
  Conflict,
  type Command,
} from "../src/domain/contract.js";
import { board, boot, cookieOf, expectError } from "./http-helpers.js";

const student: Command[] = [
  { kind: "request", choices: ["c2-18"], revision: 1 },
  { kind: "book", slot: "2" },
  { kind: "queue", slot: "2" },
  { kind: "cancel", slot: "2" },
  { kind: "checkin", slot: "2" },
];
const warden: Command[] = [
  { kind: "publish", revision: 1 },
  { kind: "walkin", student: "Mira", choices: [], revision: 2 },
  { kind: "desk", operation: "checkin", student: "Dev", revision: 3 },
  { kind: "advance" },
  { kind: "close", slot: "2", reason: "Maintenance" },
];

it.each(["A", "B", "warden"])(
  "enforces all commands for %s using the signed actor",
  async (actor) => {
    const { login, post, store } = await boot();
    const initial = cookieOf(await login(actor === "warden" ? "B" : "warden"));
    const cookie = cookieOf(await login(actor, initial));
    const sandbox = store.read.mock.calls[0]?.[0];
    const allowed = actor === "warden" ? warden : student;
    const forbidden = actor === "warden" ? student : warden;
    for (const input of forbidden) {
      const response = await post("/api/action", input, cookie);
      await expectError(response, 403, "This role cannot perform that action");
    }
    expect(store.act).not.toHaveBeenCalled();

    for (const input of allowed) {
      const body =
        input.kind === "close"
          ? { ...input, reason: "  Maintenance  " }
          : input;
      const result = { ...board, minute: 50, internalId: "private" };
      store.act.mockResolvedValueOnce(result);
      const response = await post("/api/action", body, cookie);
      expect(response.status).toBe(input.kind === "book" ? 201 : 200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ ...board, minute: 50 });
      expect(store.act).toHaveBeenLastCalledWith(sandbox, actor, input);
    }
    expect(store.act).toHaveBeenCalledTimes(allowed.length);
  },
);

it("requires a valid session and matching origin before submitting actions", async () => {
  const { url, login, post, store } = await boot();
  const cookie = cookieOf(await login("A"));
  const book = { kind: "book", slot: "2" };
  for (const invalid of ["", cookie + "x"]) {
    await expectError(
      await post("/api/action", book, invalid),
      401,
      "Choose a role to continue",
    );
  }
  await expectError(
    await fetch(url + "/api/action", {
      method: "POST",
      headers: {
        cookie,
        origin: "https://example.org",
        "content-type": "application/json",
      },
      body: JSON.stringify(book),
    }),
    403,
    "Invalid origin",
  );
  expect(store.act).not.toHaveBeenCalled();
});

it("validates command fields and rejects attempts to supply an identity", async () => {
  const { login, post, store } = await boot();
  const cookie = cookieOf(await login("A"));
  const book = { kind: "book", slot: "2" };
  for (const input of [
    null,
    {},
    { kind: "unknown" },
    { ...book, slot: "" },
    { ...book, slot: "x".repeat(41) },
    { ...book, slot: 2 },
    { ...book, actor: "B" },
    { ...book, session: "other" },
    { kind: "advance", slot: "2" },
    { kind: "close", slot: "2", reason: " x " },
  ]) {
    await expectError(
      await post("/api/action", input, cookie),
      400,
      "Invalid request",
    );
  }
  expect(store.act).not.toHaveBeenCalled();
});

it("maps domain conflicts to 409 and keeps all storage details private", async () => {
  const { login, post, store } = await boot();
  const cookie = cookieOf(await login("A"));
  const book = { kind: "book", slot: "2" };
  store.act
    .mockRejectedValueOnce(new Conflict("private row id"))
    .mockRejectedValueOnce(new Error("private database message"));
  await expectError(
    await post("/api/action", book, cookie),
    409,
    "Action unavailable. Refresh the board and try again.",
  );
  await expectError(
    await post("/api/action", book, cookie),
    500,
    "Internal server error",
  );
  expect(store.act).toHaveBeenCalledTimes(2);
});

it("gives a losing player the safe queue instruction", async () => {
  const { login, post, store } = await boot();
  const cookie = cookieOf(await login("B"));
  const advice = "Already booked. Join the queue instead.";
  store.act.mockRejectedValueOnce(new BookingConflict(advice));
  await expectError(
    await post("/api/action", { kind: "book", slot: "2" }, cookie),
    409,
    advice,
  );
});
