import type { Slot } from "./domain/contract.js";

const hour = 60;
const halfDay = 12;

/** Display demo minutes independently of the device's date and time zone. */
export function time(minute: number): string {
  const hours = Math.floor(minute / hour);
  return `${String(hours % halfDay || halfDay)}:${String(minute % hour).padStart(2, "0")} ${hours < halfDay ? "AM" : "PM"}`;
}

/** Translate the two short student identifiers for display. */
export function playerName(name: string): string {
  if (name === "warden") return "Warden";
  return name === "A" || name === "B" ? `Student ${name}` : name;
}

/** Give the live desk and its shareable update the same current status. */
export function slotStatus(slot: Slot, minute: number): string {
  if (slot.end <= minute) return "Ended";
  if (slot.closed) return "Closed · " + slot.closed.replace(/\s+/g, " ");
  if (!slot.holder) return "Available";
  const due =
    slot.deadline === null
      ? "checked in"
      : "check in before " + time(slot.deadline);
  return playerName(slot.holder) + " · " + due;
}
