import type { ReactElement } from "react";
import type { Role } from "./domain/contract.js";
/** Keep the demo identity explicit on shared devices. */
export function Login({
  onSelect,
}: {
  onSelect: (actor: Role) => void;
}): ReactElement {
  return (
    <main>
      <h1>Court Relay</h1>
      <p>Choose a demo role for the badminton desk.</p>
      <button
        onClick={() => {
          onSelect("A");
        }}
      >
        Student A
      </button>
      <button
        onClick={() => {
          onSelect("B");
        }}
      >
        Student B
      </button>
      <button
        onClick={() => {
          onSelect("warden");
        }}
      >
        Warden
      </button>
    </main>
  );
}
