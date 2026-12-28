import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { role, type Store } from "../../src/domain/contract.js";
import { publicBoard } from "./board.js";
import { HttpError } from "./errors.js";
import { readSession, requireSession, setSession } from "./session.js";

const login = z.strictObject({ role });
const noQuery = z.strictObject({});

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError("invalid");
  return result.data;
}

/** Keep JSON-only parsing and request validation local to the sandbox API. */
export function registerRoutes(
  app: FastifyInstance,
  store: Store,
  secure: boolean,
): void {
  app.removeContentTypeParser("text/plain");
  app.addHook("preValidation", (request, _reply, done) => {
    parse(noQuery, request.query);
    done();
  });

  app.post("/api/login", async (request, reply) => {
    const { role: actor } = parse(login, request.body);
    const id = readSession(request)?.id ?? randomUUID();
    const board = publicBoard.parse(await store.read(id));
    setSession(reply, { id, actor }, secure);
    return board;
  });

  app.get("/api/board", async (request) => {
    const { id } = requireSession(request);
    return publicBoard.parse(await store.read(id));
  });
}
