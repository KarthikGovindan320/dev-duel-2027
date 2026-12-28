import { it, expect, vi } from "vitest";
import { createClient } from "../src/client.js";
import { time } from "../src/format.js";

it.each([
  [0, "12:00 AM"],
  [545, "9:05 AM"],
  [720, "12:00 PM"],
  [1090, "6:10 PM"],
] as const)(
  "formats demo minute %i independently of the viewer’s time zone",
  (minute, label) => {
    expect(time(minute)).toBe(label);
  },
);

it.each([
  null,
  { minute: 1080, slots: [null], events: [] },
  { minute: 1080, slots: [], events: [{ minute: 1090, text: null }] },
])(
  "rejects malformed snapshots instead of rendering partial data",
  async (payload) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(payload));
    await expect(createClient(send)()).rejects.toThrow("Unexpected board data");
  },
);

it.each([
  [null, false],
  [{ serverNow: 1, nextTickAt: "bad" }, false],
  [{ serverNow: 1, nextTickAt: 2 }, true],
  [{ serverNow: 1, nextTickAt: null }, true],
] as const)("validates the live clock %j", async (live, valid) => {
  const board = { minute: 1080, slots: [], events: [], live };
  const result = createClient(() => Promise.resolve(Response.json(board)))();
  if (valid) await expect(result).resolves.toEqual(board);
  else await expect(result).rejects.toThrow("Unexpected board data");
});
