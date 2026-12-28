import { isBoard, errorText } from "./snapshot.js";
import type { Board, Command, Role } from "./domain/contract.js";

export class BoardError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type LoadBoard = (request?: Role | Command) => Promise<Board>;

/** Let the browser carry the same signed session through every role change. */
export function createClient(send: typeof fetch): LoadBoard {
  return async (request) => {
    const response =
      request === undefined
        ? await send("/api/board", { cache: "no-store" })
        : await send(
            typeof request === "string" ? "/api/login" : "/api/action",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                typeof request === "string" ? { role: request } : request,
              ),
            },
          );
    const payload: unknown = await response.json();
    if (!response.ok) throw new BoardError(response.status, errorText(payload));
    if (!isBoard(payload))
      throw new BoardError(
        response.status,
        "Unexpected board data. Try again.",
      );
    return payload;
  };
}
