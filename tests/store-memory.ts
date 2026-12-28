import { Conflict, type Board, type Store } from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";
import { applyCommand, reconcileLive } from "../src/domain/booking.js";
import { historyLimit } from "../server/store/rows.js";

export function memoryStore(now: () => number = Date.now): Store {
  const sessions = new Map<string, Board>();
  function save(id: string, board: Board) {
    board.events = board.events.slice(-historyLimit);
    sessions.set(id, board);
    return structuredClone(board);
  }
  function read(id: string) {
    return save(id, reconcileLive(sessions.get(id) ?? initialBoard(), now()));
  }
  return {
    openLive: (id) =>
      Promise.resolve().then(() => {
        if (sessions.has(id)) throw new Conflict("Demo already exists.");
        return save(id, {
          ...initialBoard(),
          live: { serverNow: now(), nextTickAt: null },
        });
      }),
    read: (id) => Promise.resolve(read(id)),
    act: (id, actor, input) =>
      Promise.resolve().then(() =>
        save(id, applyCommand(read(id), actor, input)),
      ),
  };
}
