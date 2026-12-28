import { z } from "zod";
import type { Evening } from "./allocation.js";
export const role = z.enum(["A", "B", "warden"]);
export type Role = z.infer<typeof role>;
const revision = z.int().nonnegative();
const choices = z.array(z.string().min(1).max(40)).max(3);
const walkIn = z.enum(["Mira", "Dev"]);
export const command = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("request"), choices, revision }),
  z.strictObject({
    kind: z.literal("walkin"),
    student: walkIn,
    choices,
    revision,
  }),
  z.strictObject({ kind: z.literal("publish"), revision }),
  z.strictObject({
    kind: z.literal("desk"),
    student: walkIn,
    operation: z.enum(["checkin", "cancel"]),
    revision,
  }),
  z.strictObject({
    kind: z.enum(["book", "queue", "cancel", "checkin"]),
    slot: z.string().min(1).max(40),
  }),
  z.strictObject({
    kind: z.literal("close"),
    slot: z.string().min(1).max(40),
    reason: z.string().trim().min(3).max(120),
  }),
  z.strictObject({ kind: z.literal("advance") }),
]);
export type Command = z.infer<typeof command>;
export type EveningCommand = Extract<Command, { revision: number }>;
export interface Slot {
  id: string;
  court: string;
  start: number;
  end: number;
  holder: string | null;
  checkedIn: boolean;
  deadline: number | null;
  queue: string[];
  closed: string | null;
}
export interface Board {
  evening?: Evening;
  live?: { nextTickAt: number | null; serverNow: number };
  minute: number;
  slots: Slot[];
  events: { minute: number; text: string }[];
}
export interface Store {
  openEvening?: (id: string, shared: boolean) => Promise<Board>;
  openLive?: (id: string, scenario?: "handoff") => Promise<Board>;
  read: (session: string) => Promise<Board>;
  act: (session: string, actor: Role, input: Command) => Promise<Board>;
}
export class Conflict extends Error {}
/** Public rule failures have fixed copy and never include storage values. */
export class BookingConflict extends Conflict {}
