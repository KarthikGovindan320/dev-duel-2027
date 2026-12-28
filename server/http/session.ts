import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { role, type Role } from "../../src/domain/contract.js";
import { HttpError } from "./errors.js";

const cookieName = "relay";
const lifetimeSeconds = 60 * 60;
const claims = z.tuple([
  z.uuidv4(),
  role,
  z.coerce.number().int(),
  z.literal("shared").optional(),
]);

interface Session {
  id: string;
  actor: Role;
  shared: boolean;
}

/** Verify the signed expiry even when a client retains an expired cookie. */
export function readSession(request: FastifyRequest): Session | undefined {
  const signed = request.cookies[cookieName] ?? "";
  const { value } = request.unsignCookie(signed);
  const result = claims.safeParse(value?.split(":"));
  if (!result.success) return;
  const [id, actor, expires, mode] = result.data;
  if (expires > Date.now()) return { id, actor, shared: mode === "shared" };
}

/** Require a previously issued sandbox before touching storage. */
export function requireSession(request: FastifyRequest): Session {
  const session = readSession(request);
  if (!session) throw new HttpError("unauthenticated");
  return session;
}

/** Set a host-only cookie after the selected board has loaded successfully. */
export function setSession(
  reply: FastifyReply,
  session: Session,
  secure: boolean,
): void {
  const expires = Date.now() + lifetimeSeconds * 1000;
  const fields = [session.id, session.actor, expires];
  if (session.shared) fields.push("shared");
  const value = fields.join(":");
  void reply.setCookie(cookieName, value, {
    signed: true,
    secure,
    httpOnly: true,
    sameSite: "strict",
    path: "/api",
    maxAge: lifetimeSeconds,
  });
}
