import { useEffect, useRef, useState, type ReactElement } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { BoardError, type LoadBoard } from "./client.js";
import { Login } from "./Login.js";
import { playerName } from "./format.js";
import { roomClient, type Room } from "./live/rooms.js";
import { useSync } from "./live/useSync.js";
import { Desk } from "./Desk.js";

type Session = Room;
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

function useTitle(actor: Role | undefined) {
  useEffect(() => {
    document.title = `Court Relay · ${actor ? playerName(actor) : "Choose your role"}`;
    document
      .getElementById(actor ? "board" : "entry")
      ?.focus({ preventScroll: true });
  }, [actor]);
}
function useBoard(load: LoadBoard, connect: ReturnType<typeof roomClient>) {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const actor = session?.actor;
  useSync({ session, busy, load, setSession, setNotice });
  async function enter(token: string) {
    setBusy(true);
    try {
      setSession(await connect(token));
      history.replaceState(null, "", location.pathname);
      setNotice(null);
    } catch (error) {
      setNotice(await recover(error, undefined));
    } finally {
      setBusy(false);
    }
  }
  useTitle(actor);
  async function submit(currentRole: Role, request?: Role | Command) {
    function update(board: Board) {
      setSession({ ...session, actor: currentRole, board });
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
    enter,
    submit,
    leave: () => {
      setSession(null);
      setNotice(null);
    },
  };
}
/** Replace snapshots only after the API confirms the role or action. */
export function App({
  load,
  connect = roomClient(fetch),
}: {
  load: LoadBoard;
  connect?: ReturnType<typeof roomClient>;
}): ReactElement {
  const { session, busy, notice, submit, leave, enter } = useBoard(
    load,
    connect,
  );
  const token = new URLSearchParams(location.hash.slice(1)).get("join");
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
        invitation={
          !!token && (
            <button
              className="book"
              disabled={busy}
              onClick={() => {
                void enter(token);
              }}
            >
              Join shared court
            </button>
          )
        }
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
      onHost={() => {
        void enter("");
      }}
      onAction={(command) => {
        void submit(session.actor, command);
      }}
    />
  );
}
