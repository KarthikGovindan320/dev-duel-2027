import { useState, type ReactElement } from "react";
import type { Board, Slot } from "./domain/contract.js";
import { playerName, time } from "./format.js";
import "./update.css";

function status(slot: Slot, minute: number) {
  if (slot.end <= minute) return "Ended";
  if (slot.closed) return "Closed · " + slot.closed.replace(/\s+/g, " ");
  if (!slot.holder) return "Available";
  const due =
    slot.deadline === null
      ? "checked in"
      : "check in before " + time(slot.deadline);
  return playerName(slot.holder) + " · " + due;
}

function snapshot({ minute, slots }: Board) {
  const lines = ["Court Relay · Demo board at " + time(minute)];
  for (const slot of slots) {
    const title = time(slot.start) + " · " + slot.court;
    lines.push(title + " — " + status(slot, minute));
    if (slot.queue.length)
      lines.push("  Queue · " + slot.queue.map(playerName).join(" → "));
  }
  return lines.join("\n");
}

function Copy({ text }: { text: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied. Paste it into your group chat.");
    } catch {
      setMessage("Clipboard unavailable. Select the update above to copy it.");
    }
  }
  return (
    <div className="copy">
      <p className="preview">{text}</p>
      <button
        onClick={() => {
          void copy();
        }}
      >
        Copy update
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

/** Give the desk a shareable snapshot without including session or invitation links. */
export function DeskUpdate({ board }: { board: Board }): ReactElement {
  const text = snapshot(board);
  return (
    <details className="update">
      <summary>Group chat update</summary>
      <Copy key={text} text={text} />
    </details>
  );
}
