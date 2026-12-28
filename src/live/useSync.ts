import { useEffect } from "react";
import type { Room } from "./rooms.js";
import type { LoadBoard } from "../client.js";
import type { Board } from "../domain/contract.js";

interface Sync {
  session: Room | null;
  load: LoadBoard;
  busy: boolean;
  setSession: (room: Room) => void;
  setNotice: (notice: { message: string; error: boolean } | null) => void;
}

function change({ actor, board }: Room, next: Board) {
  const prior = board.slots.find((s) => s.queue.includes(actor));
  if (prior && next.slots.some((s) => s.id === prior.id && s.holder === actor))
    return { message: prior.court + " is yours. Check in now.", error: false };
  if (next.events.at(-1)?.text !== board.events.at(-1)?.text) return null;
  return undefined;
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
    if (!session?.board.live || busy) return;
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
