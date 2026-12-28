import { useEffect, useRef, useState, type ReactElement } from "react";
import type { LoadBoard } from "./client.js";
import { Login } from "./Login.js";
import {
  roomClient,
  type Access,
  type Connect,
  type Start,
} from "./live/rooms.js";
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
  const [returning, setReturning] = useState(false);
  const token = new URLSearchParams(location.hash.slice(1)).get("join");
  const feedback = status(busy, notice);
  function open(access: Access) {
    return () => {
      void enter(access);
    };
  }
  if (!session)
    return (
      <Login
        invitation={token ? open({ token }) : undefined}
        onPractice={open(interrupted ? "resume" : "practice")}
        returning={returning}
        onEvening={open("evening")}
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
        setReturning(session.board.evening?.shared === false);
        leave();
      }}
      onHost={open("room")}
      onNewList={open("host")}
      onSample={open("evening")}
      onReset={open("reset")}
      onAction={(command) => {
        void submit(session.actor, command);
      }}
    />
  );
}
