import { randomBytes } from "node:crypto";
import { expect, onTestFinished, vi } from "vitest";
import { createApp } from "../server/app.js";
import { loadConfig } from "../server/config.js";
import type { Board, Store } from "../src/domain/contract.js";

export const board: Board = {
  minute: 45,
  slots: [
    {
      id: "2",
      court: "Court 2",
      start: 60,
      end: 120,
      holder: "A",
      checkedIn: false,
      deadline: null,
      queue: ["B"],
      closed: null,
    },
  ],
  events: [{ minute: 45, text: "A booked Court 2" }],
};

export async function boot(origin = "http://localhost:8080") {
  const store = {
    openEvening: vi
      .fn<NonNullable<Store["openEvening"]>>()
      .mockResolvedValue(board),
    openLive: vi.fn<NonNullable<Store["openLive"]>>().mockResolvedValue(board),
    read: vi.fn<Store["read"]>().mockResolvedValue(board),
    act: vi.fn<Store["act"]>().mockResolvedValue(board),
  };
  const config = loadConfig({
    COOKIE_SECRET: randomBytes(32).toString("hex"),
    DATABASE_URL: "postgres://localhost/relay",
    ORIGIN: origin,
  });
  const app = createApp(config, store);
  onTestFinished(() => app.close());
  const url = await app.listen({ host: "127.0.0.1", port: 0 });
  function post(path: string, body: unknown, cookie = "") {
    return fetch(url + path, {
      method: "POST",
      headers: {
        origin,
        cookie,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(body),
    });
  }

  function login(role: string, cookie = "") {
    return post("/api/login", { role }, cookie);
  }

  function read(cookie = "") {
    return fetch(url + "/api/board", { headers: { cookie } });
  }

  return { url, app, store, post, login, read, origin };
}

export function cookieOf(response: Response) {
  const header = response.headers.get("set-cookie");
  expect.assert(header);
  return header.slice(0, header.indexOf(";"));
}

export async function expectError(
  response: Response,
  status: number,
  message: string,
) {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: message });
  expect(response.headers.has("set-cookie")).toBe(false);
}
