import type { Board, Store } from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";
import { applyCommand } from "../src/domain/booking.js";
import { historyLimit } from "../server/store/rows.js";

export function memoryStore(): Store {
  const sessions = new Map<string, Board>();
  function read(id: string) {
    return sessions.get(id) ?? initialBoard();
  }
  return {
    read: (id) => Promise.resolve(structuredClone(read(id))),
    act: (id, actor, input) =>
      Promise.resolve().then(() => {
        const next = applyCommand(read(id), actor, input);
        next.events = next.events.slice(-historyLimit);
        sessions.set(id, next);
        return structuredClone(next);
      }),
  };
}
