import { useEffect, useRef, useState, type ReactElement } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { BoardError, type LoadBoard } from "./client.js";
import { Login, playerName } from "./Login.js";
import { Desk } from "./Desk.js";

interface Session {
  actor: Role;
  board: Board;
}
interface Notice {
  error: boolean;
  message: string;
}
const conflict = 409;
const confirmations = {
  book: "Court booked.",
  queue: "You joined the queue.",
  checkin: "Checked in. Enjoy your game!",
  cancel: "Your spot was released.",
  advance: "Demo clock advanced by 10 minutes.",
  close: "Slot closed.",
};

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

async function recover(
  error: unknown,
  refresh: (() => Promise<void>) | undefined,
): Promise<Notice> {
  if (!(error instanceof BoardError))
    return {
      error: true,
      message: "Couldn’t reach the desk. Check your connection and try again.",
    };
  if (error.status === conflict && refresh) {
    try {
      await refresh();
    } catch {
      return {
        error: true,
        message: `${error.message} Refresh to see the latest board.`,
      };
    }
  }
  return { error: true, message: error.message };
}

function useBoard(load: LoadBoard) {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const actor = session?.actor;
  useEffect(() => {
    document.title = `Court Relay · ${actor ? playerName(actor) : "Choose your role"}`;
    document
      .getElementById(actor ? "board" : "entry")
      ?.focus({ preventScroll: true });
  }, [actor]);

  async function submit(currentRole: Role, request?: Role | Command) {
    function update(board: Board) {
      setSession({ actor: currentRole, board });
    }
    setBusy(true);
    setNotice(null);
    try {
      update(await load(request));
      if (typeof request !== "string") {
        setNotice({
          error: false,
          message: request ? confirmations[request.kind] : "Board refreshed.",
        });
      }
    } catch (error) {
      setNotice(
        await recover(
          error,
          typeof request === "string"
            ? undefined
            : async () => {
                update(await load());
              },
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return {
    session,
    busy,
    notice,
    submit,
    leave: () => {
      setSession(null);
      setNotice(null);
    },
  };
}
/** Replace snapshots only after the API confirms the role or action. */
export function App({ load }: { load: LoadBoard }): ReactElement {
  const { session, busy, notice, submit, leave } = useBoard(load);
  const feedback = busy ? (
    <p className="notice" role="status">
      Updating…
    </p>
  ) : (
    notice && <Feedback notice={notice} />
  );
  if (!session)
    return (
      <Login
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
      onSwitch={leave}
      onAction={(command) => {
        void submit(session.actor, command);
      }}
    />
  );
}
