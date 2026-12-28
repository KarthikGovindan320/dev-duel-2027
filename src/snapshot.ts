import type { Board, Slot } from "./domain/contract.js";

function fields(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function isName(value: unknown) {
  return typeof value === "string" || value === null;
}
function isReservation(value: Record<string, unknown>) {
  const { holder, checkedIn, deadline, closed, queue } = value;
  return (
    isName(holder) &&
    typeof checkedIn === "boolean" &&
    (deadline === null || typeof deadline === "number") &&
    isName(closed) &&
    Array.isArray(queue) &&
    queue.every((item) => typeof item === "string")
  );
}
function isSlot(value: unknown): value is Slot {
  if (!fields(value)) return false;
  const { id, court, start, end } = value;
  return (
    typeof id === "string" &&
    typeof court === "string" &&
    typeof start === "number" &&
    typeof end === "number" &&
    isReservation(value)
  );
}
function isEvent(value: unknown) {
  return (
    fields(value) &&
    typeof value["minute"] === "number" &&
    typeof value["text"] === "string"
  );
}

function strings(value: unknown) {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}
function isEntry(value: unknown) {
  return (
    fields(value) &&
    typeof value["student"] === "string" &&
    strings(value["choices"])
  );
}
function isDecision(value: unknown) {
  return (
    fields(value) &&
    typeof value["student"] === "string" &&
    isName(value["slot"]) &&
    isName(value["firstFree"]) &&
    isName(value["standby"])
  );
}
function isPublication(value: unknown) {
  return (
    value === null ||
    (fields(value) &&
      strings(value["open"]) &&
      Array.isArray(value["decisions"]) &&
      value["decisions"].every(isDecision))
  );
}
function validEvening(evening: unknown) {
  if (evening === undefined) return true;
  if (!fields(evening)) return false;
  return (
    typeof evening["shared"] === "boolean" &&
    Number.isSafeInteger(evening["revision"]) &&
    Array.isArray(evening["entries"]) &&
    evening["entries"].every(isEntry) &&
    isPublication(evening["result"])
  );
}

function validClock(clock: unknown) {
  return (
    clock === undefined ||
    (fields(clock) &&
      Number.isSafeInteger(clock["serverNow"]) &&
      (clock["nextTickAt"] === null ||
        Number.isSafeInteger(clock["nextTickAt"])))
  );
}

/** Keep malformed snapshots out of the current view, including after a failed refresh. */
export function isBoard(value: unknown): value is Board {
  if (!fields(value)) return false;
  const { minute, slots, events } = value;
  return (
    validClock(value["live"]) &&
    validEvening(value["evening"]) &&
    typeof minute === "number" &&
    Array.isArray(slots) &&
    slots.every(isSlot) &&
    Array.isArray(events) &&
    events.every(isEvent)
  );
}

/** Only surface the server's public error envelope. */
export function errorText(value: unknown): string {
  if (fields(value) && typeof value["error"] === "string")
    return value["error"];
  return "The desk could not process your request.";
}
