import type { Board, Role } from "../domain/contract.js";
import { BoardError } from "../client.js";
import { isBoard, errorText } from "../snapshot.js";

export type Invites = Record<"A" | "B", string>;
export interface Room {
  actor: Role;
  board: Board;
  invites?: Invites;
}
export type Access =
  | "room"
  | "practice"
  | "resume"
  | "reset"
  | "evening"
  | "host"
  | { token: string };
export type Connect = (access: Access) => Promise<Room>;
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
async function post(send: typeof fetch, access: Access) {
  const joining = typeof access !== "string";
  const response = await send("/api/" + (joining ? "join" : access), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(joining ? access : {}),
  });
  const data: unknown = await response.json();
  if (!response.ok) throw new BoardError(response.status, errorText(data));
  if (!record(data) || !isBoard(data["board"])) throw new Error("Invalid room");
  return { board: data["board"], role: data["role"], invites: data["invites"] };
}

function seat(access: Access, role: unknown): Role {
  if (role === "A" || role === "B") return role;
  if (
    (access === "reset" || access === "resume" || access === "evening") &&
    role === "warden"
  )
    return role;
  throw new Error("Invalid role");
}

function hosting(access: Access, role: unknown, board: Board) {
  return (
    access === "room" ||
    access === "host" ||
    (access === "resume" &&
      role === "warden" &&
      (board.live ?? board.evening?.shared))
  );
}

/** The server alone chooses the identity for a join or restored session. */
export function roomClient(send: typeof fetch): Connect {
  return async (access) => {
    const { board, role, invites } = await post(send, access);
    if (hosting(access, role, board)) {
      if (!invitation(invites)) throw new Error("Invalid invitations");
      return { actor: "warden", board, invites };
    }
    return { actor: seat(access, role), board };
  };
}

export interface Start {
  room?: Room;
  interrupted?: boolean;
}

/** Keep only a tab-local hint. Never save roles, board snapshots or invitations. */
export async function restore(connect: Connect): Promise<Start> {
  if (
    !sessionStorage.getItem("relay") ||
    new URLSearchParams(location.hash.slice(1)).has("join")
  )
    return {};
  try {
    return { room: await connect("resume") };
  } catch (error) {
    if (error instanceof BoardError && error.status === 401) {
      sessionStorage.removeItem("relay");
      return {};
    }
    return { interrupted: true };
  }
}
