import { z } from "zod";
export const role = z.enum(["A", "B", "warden"]);
export type Role = z.infer<typeof role>;
export const command = z.discriminatedUnion("kind", [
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
  live?: { nextTickAt: number | null; serverNow: number };
  minute: number;
  slots: Slot[];
  events: { minute: number; text: string }[];
}
export interface Store {
  openLive?: (id: string, scenario?: "handoff") => Promise<Board>;
  read: (session: string) => Promise<Board>;
  act: (session: string, actor: Role, input: Command) => Promise<Board>;
}
export class Conflict extends Error {}
/** Public rule failures have fixed copy and never include storage values. */
export class BookingConflict extends Conflict {}
