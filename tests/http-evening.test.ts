import { it, expect } from "vitest";
import { z } from "zod";
import { boot, cookieOf, expectError } from "./http-helpers.js";
import { eveningBoard } from "../src/domain/seed.js";
import { applyCommand } from "../src/domain/booking.js";
import { publicBoard } from "../server/http/board.js";

it("keeps the seeded desk isolated, preserves it across roles and strips internal fields", async () => {
  const { store, post, login } = await boot();
  const board = eveningBoard(false);
  const privateSnapshot = { ...board, extra: "internal" };
  store.openEvening.mockResolvedValue(privateSnapshot);
  const response = await post("/api/evening", {});
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ role: "warden", board });
  const id = z.uuidv4().parse(store.openEvening.mock.calls[0]?.[0]);
  expect(store.openEvening).toHaveBeenCalledWith(id, false);
  const a = cookieOf(await login("A", cookieOf(response)));
  expect(store.read).toHaveBeenCalledWith(id);
  const action = { kind: "request", revision: 4, choices: ["c2-18"] };
  await post("/api/action", action, a);
  expect(store.act).toHaveBeenCalledWith(id, "A", action);
  const posted = applyCommand(board, "warden", {
    kind: "publish",
    revision: 4,
  });
  expect.assert(posted.evening?.result);
  const result = posted.evening.result;
  const privateBoard = {
    ...posted,
    evening: {
      ...posted.evening,
      result: {
        ...result,
        decisions: result.decisions.map((d) => ({ ...d, internal: true })),
      },
    },
  };
  expect(publicBoard.parse(privateBoard)).toEqual(posted);
});

it("opens a blank room with signed invitations only for the warden", async () => {
  const { post, store, login } = await boot();
  const staff = cookieOf(await login("warden"));
  const student = cookieOf(await login("B"));
  await expectError(
    await post("/api/host", {}),
    401,
    "Choose a role to continue",
  );
  await expectError(
    await post("/api/host", {}, student),
    403,
    "This role cannot perform that action",
  );
  await expectError(
    await post("/api/host", { shared: true }, staff),
    400,
    "Invalid request",
  );
  await expectError(
    await post("/api/evening", { student: "Mira" }),
    400,
    "Invalid request",
  );
  expect(store.openEvening).not.toHaveBeenCalled();
  const board = eveningBoard(true);
  store.openEvening.mockResolvedValue(board);
  store.read.mockResolvedValue(board);
  const response = await post("/api/host", {}, staff);
  const id = z.uuidv4().parse(store.openEvening.mock.calls[0]?.[0]);
  expect(store.openEvening).toHaveBeenCalledWith(id, true);
  const envelope = z.strictObject({
    board: publicBoard,
    role: z.literal("warden"),
    invites: z.object({ A: z.string(), B: z.string() }),
  });
  const result = envelope.parse(await response.json());
  expect(result.board).toEqual(board);
  expect(
    envelope.parse(
      await (await post("/api/resume", {}, cookieOf(response))).json(),
    ).board,
  ).toEqual(board);
  const joined = await post("/api/join", { token: result.invites.B });
  expect(await joined.json()).toEqual({ board, role: "B" });
  expect(store.read).toHaveBeenCalledWith(id);
  const cookie = cookieOf(joined);
  await expectError(
    await post("/api/action", { kind: "publish", revision: 0 }, cookie),
    403,
    "This role cannot perform that action",
  );
  await expectError(
    await post("/api/reset", {}, cookie),
    403,
    "This role cannot perform that action",
  );
  await login("warden", cookie);
  expect(store.read).not.toHaveBeenLastCalledWith(id);
  Reflect.deleteProperty(store, "openEvening");
  await expectError(await post("/api/evening", {}), 404, "Not found");
});
