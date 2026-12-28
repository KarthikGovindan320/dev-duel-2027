import { useEffect } from "react";
import type { Room } from "./rooms.js";
import type { LoadBoard } from "../client.js";
import { change } from "./changes.js";

interface Sync {
  session: Room | null;
  load: LoadBoard;
  busy: boolean;
  setSession: (room: Room) => void;
  setNotice: (notice: { message: string; error: boolean } | null) => void;
}

/** Never replay writes or overwrite a newer action with an old read. */
export function useSync({
  session,
  busy,
  load,
  setSession,
  setNotice,
}: Sync): void {
  useEffect(() => {
    if (
      !session ||
      busy ||
      !(session.board.live || session.board.evening?.shared)
    )
      return;
    let active = true;
    let retrying = false;
    let timer: number;
    const room = session;
    async function refresh() {
      try {
        const board = await load();
        if (!active) return;
        const notice = change(room, board);
        if (notice !== undefined || retrying) setNotice(notice ?? null);
        setSession({ ...room, board });
      } catch {
        if (active) {
          retrying = true;
          setNotice({
            error: true,
            message: "Connection interrupted. Retrying the live board…",
          });
          timer = window.setTimeout(() => {
            void refresh();
          }, 2000);
        }
      }
    }
    timer = window.setTimeout(() => {
      void refresh();
    }, 2000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [session, busy, load, setSession, setNotice]);
}
