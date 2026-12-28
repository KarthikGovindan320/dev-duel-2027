import { useEffect, useRef, useState, type ReactElement } from "react";
import type { LoadBoard } from "./client.js";
import { Login } from "./Login.js";
import { roomClient, type Connect, type Start } from "./live/rooms.js";
import { useBoard, type Notice } from "./useBoard.js";
import { Desk } from "./Desk.js";

/** Announce changes and restore focus when an action removes its own button. */
function Feedback({ notice }: { notice: Notice }) {
  const summary = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    summary.current?.focus();
  }, [notice]);
  return (
    <p
      className="notice"
      tabIndex={-1}
      ref={summary}
      role={notice.error ? "alert" : "status"}
    >
      {notice.message}
    </p>
  );
}

function status(busy: boolean, notice: Notice | null) {
  return busy ? (
    <p className="notice" role="status">
      Updating…
    </p>
  ) : (
    notice && <Feedback notice={notice} />
  );
}

interface AppProps {
  load: LoadBoard;
  connect?: Connect;
  initial?: Start;
}

/** Replace snapshots only after the API confirms the role or action. */
export function App({
  load,
  connect = roomClient(fetch),
  initial = {},
}: AppProps): ReactElement {
  const { session, busy, notice, submit, leave, enter } = useBoard(
    load,
    connect,
    initial,
  );
  const [interrupted, setInterrupted] = useState(!!initial.interrupted);
  const token = new URLSearchParams(location.hash.slice(1)).get("join");
  const feedback = status(busy, notice);
  if (!session)
    return (
      <Login
        invitation={
          token
            ? () => {
                void enter({ token });
              }
            : undefined
        }
        onPractice={() => {
          void enter(interrupted ? "resume" : "practice");
        }}
        interrupted={interrupted}
        busy={busy}
        onSelect={(role) => {
          void submit(role, role);
        }}
        feedback={feedback}
      />
    );
  return (
    <Desk
      {...session}
      busy={busy}
      feedback={feedback}
      onSwitch={() => {
        setInterrupted(false);
        leave();
      }}
      onHost={() => {
        void enter("room");
      }}
      onReset={() => {
        void enter("reset");
      }}
      onAction={(command) => {
        void submit(session.actor, command);
      }}
    />
  );
}
