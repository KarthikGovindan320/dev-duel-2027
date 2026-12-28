import type { Board } from "../domain/contract.js";
import { BoardError } from "../client.js";
import { isBoard, errorText } from "../snapshot.js";

export type Invites = Record<"A" | "B", string>;
export interface Room {
  actor: "A" | "B" | "warden";
  board: Board;
  invites?: Invites;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function invitation(value: unknown): value is Invites {
  return (
    record(value) &&
    typeof value["A"] === "string" &&
    typeof value["B"] === "string"
  );
}
async function post(send: typeof fetch, path: string, body: unknown) {
  const response = await send("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: unknown = await response.json();
  if (!response.ok) throw new BoardError(response.status, errorText(data));
  if (!record(data) || !isBoard(data["board"])) throw new Error("Invalid room");
  return { board: data["board"], role: data["role"], invites: data["invites"] };
}
/** Bind each invited browser to the student selected by the server. */
export function roomClient(
  send: typeof fetch,
): (token: string) => Promise<Room> {
  return async (token) => {
    if (token) {
      const { board, role } = await post(send, "join", { token });
      if (role !== "A" && role !== "B") throw new Error("Invalid student");
      return { actor: role, board };
    }
    const { board, invites } = await post(send, "room", {});
    if (!invitation(invites)) throw new Error("Invalid invitations");
    return { actor: "warden", board, invites };
  };
}
