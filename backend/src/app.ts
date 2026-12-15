import Fastify, { type FastifyServerOptions } from "fastify";
import type { operations } from "./api/schema.gen.ts";
import { createMemoryStore, type Store } from "./store.ts";

type ListEventTypesResponse =
  operations["listEventTypes"]["responses"][200]["content"]["application/json"];

export type AppOptions = FastifyServerOptions & {
  /** The clock: current time in milliseconds since the epoch. Tests pass a frozen one. */
  now?: () => number;
  store?: Store;
};

export function buildApp({
  now = Date.now,
  store = createMemoryStore(),
  ...opts
}: AppOptions = {}) {
  const app = Fastify(opts);

  app.get("/health", async () => ({ status: "ok" }));

  app.get(
    "/event-types",
    async (): Promise<ListEventTypesResponse> =>
      store.listEventTypes().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
  );

  return app;
}
