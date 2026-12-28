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
  onEvening?: () => void;
  returning?: boolean;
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

function Invitation({ invitation, busy, feedback }: Picker) {
  return (
    <div className="picker">
      <p className="kicker">Player invitation</p>
      <h2>The court is ready</h2>
      <p>
        Use this phone for your own student role. Keep the other invitation for
        a different device.
      </p>
      <button className="book" disabled={busy} onClick={invitation}>
        Join shared court
      </button>
      {feedback}
      <a href="/">Back to demo access</a>
    </div>
  );
}

function Sample({
  interrupted,
  onPractice,
  onEvening,
  returning,
  busy,
}: Picker) {
  if (interrupted)
    return (
      <>
        <h2>Connection interrupted</h2>
        <p>Your last board couldn’t load. Try again when you’re online.</p>
        <button className="book" disabled={busy} onClick={onPractice}>
          Reconnect to my board
        </button>
      </>
    );
  if (returning)
    return (
      <>
        <h2>Same list, different player</h2>
        <p>See the hours each student picked or return to the warden’s desk.</p>
      </>
    );
  return (
    <>
      <h2>Who gets 6 PM?</h2>
      <p>
        Four groups want to play. Two can only make six. Take the desk and see
        who fits.
      </p>
      {onEvening && (
        <button className="book" disabled={busy} onClick={onEvening}>
          Try the 5:30 list <span aria-hidden="true">→</span>
        </button>
      )}
    </>
  );
}

function PickerPanel(props: Picker) {
  const { invitation, onPractice, busy, interrupted, feedback, returning } =
    props;
  if (invitation) return <Invitation {...props} />;
  return (
    <div className="picker">
      <p className="kicker">Court 2 · Demo access</p>
      <Sample {...props} />
      {feedback}
      <h3>Choose your role</h3>
      <Roles {...props} />
      <p className="hint">
        {returning
          ? "The requests and bookings on this list stay put."
          : "Book, join a queue or host a two-phone room as warden."}
      </p>
      {onPractice && !interrupted && (
        <button className="practice" disabled={busy} onClick={onPractice}>
          Try the 20-second handoff
        </button>
      )}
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
        <p>Pick every hour you can play.</p>
      </div>
      <PickerPanel {...props} />
    </main>
  );
}
