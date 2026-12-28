import { z } from "zod";
import type { Board } from "../../src/domain/contract.js";

// Project storage results onto the wire contract, including nested records.
const slot = z.object({
  id: z.string(),
  court: z.string(),
  start: z.number(),
  end: z.number(),
  holder: z.string().nullable(),
  checkedIn: z.boolean(),
  deadline: z.number().nullable(),
  queue: z.array(z.string()),
  closed: z.string().nullable(),
});

export const publicBoard: z.ZodType<Board> = z.object({
  live: z
    .object({ nextTickAt: z.int().nullable(), serverNow: z.int() })
    .exactOptional(),
  minute: z.number(),
  slots: z.array(slot),
  events: z.array(z.object({ minute: z.number(), text: z.string() })),
});
