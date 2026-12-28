import type { Evening } from "../domain/allocation.js";
import type { Board, Command, Role } from "../domain/contract.js";
import { time } from "../format.js";

export interface PanelProps {
  board: Board;
  evening: Evening;
  actor: Role;
  busy: boolean;
  onAction: (command: Command) => void;
}

type DeskCommand = Extract<Command, { kind: "desk" }>;
export type WalkIn = DeskCommand["student"];
export const walkIns: readonly WalkIn[] = ["Mira", "Dev"];

/** Keep whole hours compact enough for three adjacent columns on a phone. */
export function hour(start: number): string {
  return time(start).replace(":00", "");
}
