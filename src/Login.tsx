import type { ReactElement } from "react";
import type { Role } from "./domain/contract.js";
import "./login.css";

const roles = ["A", "B", "warden"] as const;

/** Translate the two short student identifiers for display. */
export function playerName(name: string): string {
  if (name === "warden") return "Warden";
  return name === "A" || name === "B" ? `Student ${name}` : name;
}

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

/** Keep the demo identity explicit on shared devices. */
export function Login({
  invitation,
  onSelect,
  busy = false,
  feedback,
}: {
  invitation?: ReactElement | false;
  onSelect: (actor: Role) => void;
  busy?: boolean;
  feedback?: ReactElement | null;
}): ReactElement {
  return (
    <main id="entry" tabIndex={-1} className="entry">
      <div className="poster">
        <p className="kicker">Campus badminton</p>
        <h1 className="brand">
          Court <span>Relay</span>
        </h1>
        <p>Book a court. Keep it in play.</p>
      </div>
      <div className="picker">
        <p className="kicker">Demo access</p>
        <h2>Choose your role</h2>
        <p>
          Join as a student to book or queue, or choose Warden to host a
          two-phone race.
        </p>
        {invitation}
        {feedback}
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
        <p className="hint">Switch roles anytime on the same demo board.</p>
      </div>
    </main>
  );
}
