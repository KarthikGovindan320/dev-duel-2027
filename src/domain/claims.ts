import type { Slot } from "./contract.js";
const grace = 10;
/** Late bookings and promotions receive a fresh window, bounded by play time. */
export function checkInDeadline(slot: Slot, minute: number): number {
  return Math.min(slot.end, Math.max(slot.start, minute) + grace);
}

/** Set a new holder and reset any prior attendance. */
export function assign(
  slot: Slot,
  student: string | null,
  minute: number,
): void {
  slot.holder = student;
  slot.checkedIn = false;
  slot.deadline = student === null ? null : checkInDeadline(slot, minute);
}

/** Remove all active claims at closure or the end of play. */
export function clear(slot: Slot): void {
  slot.queue = [];
  slot.holder = null;
  slot.checkedIn = false;
  slot.deadline = null;
}
