import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  command,
  role,
  type Command,
  type Store,
} from "../../src/domain/contract.js";
import { issueInvites, verifyInvite } from "./invites.js";
import { publicBoard } from "./board.js";
import { HttpError } from "./errors.js";
import { readSession, requireSession, setSession } from "./session.js";

const login = z.strictObject({ role });
const empty = z.strictObject({});
const join = z.strictObject({ token: z.string().min(1) });
const pollsPerMinute = 180;
const actionsPerMinute = 60;
const created = 201;

// Campus Wi-Fi can put an entire hall behind one IP. Keep login and room
// creation IP-limited, but one player must not use up another's check-ins.
const actions = {
  config: {
    rateLimit: {
      max: actionsPerMinute,
      keyGenerator(request: FastifyRequest) {
        const session = readSession(request);
        return session ? session.id + "/" + session.actor : request.ip;
      },
    },
  },
};
const allowedActor: Record<Command["kind"], "student" | "warden"> = {
  request: "student",
  walkin: "warden",
  publish: "warden",
  desk: "warden",
  book: "student",
  queue: "student",
  cancel: "student",
  checkin: "student",
  advance: "warden",
  close: "warden",
};

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError("invalid");
  return result.data;
}

function registerEvenings(app: FastifyInstance, store: Store, secure: boolean) {
  for (const shared of [false, true]) {
    app.post(shared ? "/api/host" : "/api/evening", async (request, reply) => {
      if (shared && requireSession(request).actor !== "warden")
        throw new HttpError("forbidden");
      parse(empty, request.body);
      if (!store.openEvening) throw new HttpError("missing");
      const id = randomUUID();
      const board = publicBoard.parse(await store.openEvening(id, shared));
      setSession(reply, { id, actor: "warden", shared }, secure);
      void reply.code(created);
      return shared
        ? { board, role: "warden", invites: issueInvites(app, id) }
        : { board, role: "warden" };
    });
  }
}

function registerRooms(app: FastifyInstance, store: Store, secure: boolean) {
  app.post("/api/room", async (request, reply) => {
    const { actor } = requireSession(request);
    if (actor !== "warden") throw new HttpError("forbidden");
    parse(empty, request.body);
    if (!store.openLive) throw new HttpError("missing");
    const id = randomUUID();
    const board = publicBoard.parse(await store.openLive(id));
    const invites = issueInvites(app, id);
    setSession(reply, { id, actor, shared: true }, secure);
    void reply.code(created);
    return { board, invites };
  });

  app.post("/api/join", async (request, reply) => {
    const { token } = parse(join, request.body);
    const { id, actor } = verifyInvite(app, token);
    const board = publicBoard.parse(await store.read(id));
    setSession(reply, { id, actor, shared: true }, secure);
    return { board, role: actor };
  });

  app.post("/api/practice", async (request, reply) => {
    parse(empty, request.body);
    if (!store.openLive) throw new HttpError("missing");
    const id = randomUUID();
    const board = publicBoard.parse(await store.openLive(id, "handoff"));
    setSession(reply, { id, actor: "B", shared: true }, secure);
    void reply.code(created);
    return { board, role: "B" };
  });
  app.post("/api/resume", async (request) => {
    parse(empty, request.body);
    const { id, actor, shared } = requireSession(request);
    const board = publicBoard.parse(await store.read(id));
    if (actor === "warden" && shared)
      return { board, role: actor, invites: issueInvites(app, id) };
    return { board, role: actor };
  });
}

/** Keep JSON-only parsing and request validation local to the sandbox API. */
export function registerRoutes(
  app: FastifyInstance,
  store: Store,
  secure: boolean,
): void {
  app.removeContentTypeParser("text/plain");
  app.addHook("preValidation", (request, _reply, done) => {
    parse(empty, request.query);
    done();
  });

  app.post("/api/login", async (request, reply) => {
    const { role: actor } = parse(login, request.body);
    const previous = readSession(request);
    const id = previous && !previous.shared ? previous.id : randomUUID();
    const board = publicBoard.parse(await store.read(id));
    setSession(reply, { id, actor, shared: false }, secure);
    return board;
  });

  registerRooms(app, store, secure);
  registerEvenings(app, store, secure);

  app.post("/api/reset", async (request, reply) => {
    parse(empty, request.body);
    const { actor, shared } = requireSession(request);
    if (shared) throw new HttpError("forbidden");
    const id = randomUUID();
    const board = publicBoard.parse(await store.read(id));
    setSession(reply, { id, actor, shared: false }, secure);
    return { board, role: actor };
  });

  const polling = {
    config: {
      rateLimit: {
        max: pollsPerMinute,
        keyGenerator: (request: FastifyRequest) =>
          readSession(request)?.id ?? request.ip,
      },
    },
  };
  app.get("/api/board", polling, async (request) => {
    const { id } = requireSession(request);
    return publicBoard.parse(await store.read(id));
  });

  app.post("/api/action", actions, async (request, reply) => {
    const { id, actor } = requireSession(request);
    const input = parse(command, request.body);
    const group = actor === "warden" ? "warden" : "student";
    if (allowedActor[input.kind] !== group) throw new HttpError("forbidden");

    const board = publicBoard.parse(await store.act(id, actor, input));
    if (input.kind === "book") void reply.code(created);
    return board;
  });
}
