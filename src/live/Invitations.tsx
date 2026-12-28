import { useState, type ReactElement } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Invites } from "./rooms.js";
import "./live.css";

function Ticket({ actor, token }: { actor: string; token: string }) {
  const link = location.origin + "/#join=" + encodeURIComponent(token);
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Link copied");
    } catch {
      setStatus("Select the link below to copy it.");
    }
  }
  return (
    <div className="ticket">
      <strong>Student {actor}</strong>
      <QRCodeSVG aria-hidden="true" size={192} marginSize={4} value={link} />
      <button
        onClick={() => {
          void copy();
        }}
      >
        Copy link for {actor}
      </button>
      <span role="status">{status}</span>
      {status.startsWith("Select") && (
        <input
          aria-label={"Link for " + actor}
          readOnly
          value={link}
          onFocus={(e) => {
            e.target.select();
          }}
        />
      )}
    </div>
  );
}
/** Use URL fragments so the initial document request never includes an invite. */
export default function Invitations({
  invites,
  expanded = true,
  evening = false,
}: {
  expanded?: boolean;
  evening?: boolean;
  invites: Invites;
}): ReactElement {
  return (
    <details open={expanded} className="invites">
      <summary>Invite two players</summary>
      <div>
        <p>
          Scan one code per phone. Links last 10 minutes.{" "}
          {evening
            ? "Each player picks their hours. Wait for both requests before posting."
            : "Both players should book Court 2 at 6 PM together."}
        </p>
        <Ticket actor="A" token={invites.A} />
        <Ticket actor="B" token={invites.B} />
      </div>
    </details>
  );
}
