import { BookingConflict, Conflict } from "../../src/domain/contract.js";
import { errorCodes, type FastifyReply, type FastifyRequest } from "fastify";

const failures = {
  invalid: [400, "Invalid request"],
  unauthenticated: [401, "Choose a role to continue"],
  invite: [401, "Invalid or expired invite"],
  origin: [403, "Invalid origin"],
  forbidden: [403, "This role cannot perform that action"],
  missing: [404, "Not found"],
  conflict: [409, "Action unavailable. Refresh the board and try again."],
  large: [413, "Request body too large"],
  media: [415, "Expected application/json"],
  limited: [429, "Too many requests"],
  internal: [500, "Internal server error"],
} as const;

type Failure = keyof typeof failures;

export class HttpError extends Error {
  constructor(readonly reason: Failure) {
    super(reason);
  }
}

function classify(error: unknown): Failure {
  if (error instanceof HttpError) return error.reason;
  if (error instanceof Conflict) return "conflict";
  if (error instanceof errorCodes.FST_ERR_CTP_BODY_TOO_LARGE) return "large";
  if (error instanceof errorCodes.FST_ERR_CTP_INVALID_MEDIA_TYPE)
    return "media";
  if (
    error instanceof errorCodes.FST_ERR_CTP_INVALID_JSON_BODY ||
    error instanceof errorCodes.FST_ERR_CTP_EMPTY_JSON_BODY ||
    error instanceof errorCodes.FST_ERR_BAD_URL
  )
    return "invalid";
  return "internal";
}

/** Only known failures can select a public status and message. */
export function sendError(
  error: unknown,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  const [status, message] = failures[classify(error)];
  void reply.code(status).send({
    error: error instanceof BookingConflict ? error.message : message,
  });
}
