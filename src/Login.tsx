import { playerName } from "./format.js";
import type { ReactElement } from "react";
import type { Role } from "./domain/contract.js";
import "./login.css";

const roles = ["A", "B", "warden"] as const;

/** Keep the same visual identity for each actor across the picker and board. */
export function Badge({ actor }: { actor: Role }): ReactElement {
  return (
    <span aria-hidden="true" className={`badge actor-${actor}`}>
      {actor === "warden" ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path d="M12 2 3.5 5.5V11q0 6 8.5 11 8.5-5 8.5-11V5.5z" />
          <path d="m8 11 3 3 5-5" />
        </svg>
      ) : (
        actor
      )}
    </span>
  );
}

interface Picker {
  invitation?: (() => void) | undefined;
  onSelect: (actor: Role) => void;
  busy?: boolean;
  feedback?: ReactElement | null;
  interrupted?: boolean;
  onPractice?: () => void;
}

function Roles({ busy = false, onSelect }: Picker) {
  return (
    <div className="roles" aria-busy={busy}>
      {roles.map((actor) => (
        <button
          key={actor}
          disabled={busy}
          onClick={() => {
            onSelect(actor);
          }}
        >
          <Badge actor={actor} />
          {playerName(actor)}
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </button>
      ))}
    </div>
  );
}

function PickerPanel(props: Picker) {
  const { invitation, onPractice, busy, interrupted, feedback } = props;
  if (invitation)
    return (
      <div className="picker">
        <p className="kicker">Player invitation</p>
        <h2>The court is ready</h2>
        <p>
          Join on this phone. When both players are ready, try to book Court 2
          at 6 PM together.
        </p>
        <button className="book" disabled={busy} onClick={invitation}>
          Join shared court
        </button>
        {feedback}
        <a href="/">Back to demo access</a>
      </div>
    );
  return (
    <div className="picker">
      <p className="kicker">Demo access</p>
      <h2>{interrupted ? "Connection interrupted" : "See a no-show"}</h2>
      <p>
        {interrupted
          ? "Your last board couldn’t load. Try again when you’re online."
          : "Student A misses check-in. You’re next in line for Court 2."}
      </p>
      {onPractice && (
        <button className="book" disabled={busy} onClick={onPractice}>
          {interrupted ? "Reconnect to my board" : "Try the 20-second handoff"}
          <span aria-hidden="true">→</span>
        </button>
      )}
      {feedback}
      <h3>Choose your role</h3>
      <Roles {...props} />
      <p className="hint">
        Switch roles on one board, or choose Warden to host a two-phone race.
      </p>
    </div>
  );
}

/** Keep invited players on the shared path and the solo walkthrough one tap away. */
export function Login(props: Picker): ReactElement {
  return (
    <main id="entry" tabIndex={-1} className="entry">
      <div className="poster">
        <p className="kicker">Campus badminton</p>
        <h1 className="brand">
          Court <span>Relay</span>
        </h1>
        <p>Book a court. Keep it in play.</p>
      </div>
      <PickerPanel {...props} />
    </main>
  );
}
