import { useState, type ReactElement } from "react";
import type { Board } from "./domain/contract.js";
import { playerName, slotStatus, time } from "./format.js";
import "./update.css";

function snapshot({ minute, slots }: Board) {
  const lines = ["Court Relay · Demo board at " + time(minute)];
  for (const slot of slots) {
    const title = time(slot.start) + " · " + slot.court;
    lines.push(title + " — " + slotStatus(slot, minute));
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
