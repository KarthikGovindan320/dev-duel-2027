import { useLayoutEffect, useState } from "react";
import type { Board, Command, Role } from "./domain/contract.js";
import { BoardError, type LoadBoard } from "./client.js";
import { playerName, slotStatus } from "./format.js";
import type { Access, Connect, Room, Start } from "./live/rooms.js";
import { useSync } from "./live/useSync.js";

interface Controller {
  session: Room | null;
  notice: Notice | null;
  busy: boolean;
  enter: (access: Access) => Promise<void>;
  submit: (actor: Role, request?: Role | Command) => Promise<void>;
  leave: () => void;
}
export interface Notice {
  error: boolean;
  message: string;
}
const conflict = 409;
const confirmations = {
  request: "Your hours were updated.",
  walkin: "Desk request updated.",
  publish: "The 5:30 PM results are posted.",
  desk: "Desk roster updated.",
  book: "Court booked.",
  queue: "You joined the queue.",
  checkin: "Checked in. Enjoy your game!",
  cancel: "Your spot was released.",
  advance: "Demo clock advanced by 10 minutes.",
  close: "Slot closed.",
};

function confirmation(request: Command | undefined, board: Board) {
  if (!request) return "Board refreshed.";
  if (request.kind === "desk" && request.operation === "checkin")
    return request.student + " is checked in.";
  if (request.kind === "advance" && board.evening) {
    const { minute, slots } = board;
    const now = slots.find((s) => s.start <= minute && minute < s.end);
    if (now) return now.court + " now · " + slotStatus(now, minute);
  }
  return confirmations[request.kind];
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
  // Commit the tab hint before Leave room can clear it on the first frame.
  useLayoutEffect(() => {
    if (actor) sessionStorage.setItem("relay", "active");
    document.title = `Court Relay · ${actor ? playerName(actor) : "Choose your role"}`;
    document
      .getElementById(actor ? "board" : "entry")
      ?.focus({ preventScroll: true });
  }, [actor]);
}
function useActions() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  async function perform(
    action: () => Promise<void>,
    refresh?: () => Promise<void>,
  ) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice(await recover(error, refresh));
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, setNotice, perform };
}

/** Retain the confirmed board while an action is pending. */
export function useBoard(
  load: LoadBoard,
  connect: Connect,
  initial: Start,
): Controller {
  const [session, setSession] = useState<Room | null>(initial.room ?? null);
  const { busy, notice, setNotice, perform } = useActions();
  useTitle(session?.actor);
  useSync({ session, busy, load, setSession, setNotice });
  function enter(access: Access) {
    return perform(async () => {
      setSession(await connect(access));
      history.replaceState(null, "", location.pathname);
    });
  }
  function submit(currentRole: Role, request?: Role | Command) {
    function update(board: Board) {
      setSession({ ...session, actor: currentRole, board });
    }
    async function refresh() {
      update(await load());
    }
    return perform(
      async () => {
        const board = await load(request);
        update(board);
        if (typeof request !== "string") {
          setNotice({
            error: false,
            message: confirmation(request, board),
          });
        }
      },
      typeof request === "string" ? undefined : refresh,
    );
  }
  return {
    session,
    busy,
    notice,
    enter,
    submit,
    leave: () => {
      sessionStorage.removeItem("relay");
      setSession(null);
      setNotice(null);
    },
  };
}
