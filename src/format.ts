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
