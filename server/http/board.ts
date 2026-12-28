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

const hour = z.string().nullable();
const evening = z.object({
  shared: z.boolean(),
  revision: z.int().nonnegative(),
  entries: z.array(
    z.object({ student: z.string(), choices: z.array(z.string()) }),
  ),
  result: z
    .object({
      open: z.array(z.string()),
      decisions: z.array(
        z.object({
          student: z.string(),
          slot: hour,
          firstFree: hour,
          standby: hour,
        }),
      ),
    })
    .nullable(),
});

export const publicBoard: z.ZodType<Board> = z.object({
  evening: evening.exactOptional(),
  live: z
    .object({ nextTickAt: z.int().nullable(), serverNow: z.int() })
    .exactOptional(),
  minute: z.number(),
  slots: z.array(slot),
  events: z.array(z.object({ minute: z.number(), text: z.string() })),
});
