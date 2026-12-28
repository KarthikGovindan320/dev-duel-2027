import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { role } from "../../src/domain/contract.js";
import { HttpError } from "./errors.js";

const lifetimeMs = 10 * 60 * 1000;
const student = role.exclude(["warden"]);
type Student = z.infer<typeof student>;
const audience = "invite";
const claims = z.tuple([
  z.literal(audience),
  z.uuidv4(),
  student,
  z.coerce.number().int(),
]);

/** Issue URL-safe links with one signed seat each and a common deadline. */
export function issueInvites(
  app: FastifyInstance,
  id: string,
): Record<Student, string> {
  const expires = Date.now() + lifetimeMs;
  function issue(actor: Student) {
    const signed = app.signCookie([audience, id, actor, expires].join(":"));
    return Buffer.from(signed).toString("base64url");
  }
  return { A: issue("A"), B: issue("B") };
}

/** Check the signed audience as well as the signature so cookies cannot grant seats. */
export function verifyInvite(
  app: FastifyInstance,
  token: string,
): { id: string; actor: Student } {
  const signed = Buffer.from(token, "base64url");
  if (signed.toString("base64url") !== token) throw new HttpError("invite");
  const { value } = app.unsignCookie(signed.toString());
  const result = claims.safeParse(value?.split(":"));
  if (!result.success) throw new HttpError("invite");
  const [, id, actor, expires] = result.data;
  if (expires <= Date.now()) throw new HttpError("invite");
  return { id, actor };
}
