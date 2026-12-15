import Fastify, { type FastifyServerOptions } from "fastify";
import type { components, operations } from "./api/schema.gen.ts";
import { buildSlotCalendar } from "./slots.ts";
import { createMemoryStore, type EventType, type Store } from "./store.ts";
import { ajvOptions, contractSchema, registerValidation, trimStrings } from "./validation.ts";

type ListEventTypesResponse =
  operations["listEventTypes"]["responses"][200]["content"]["application/json"];
type EventTypeNotFoundError = components["schemas"]["EventTypeNotFoundError"];
type CreateEventTypeBody =
  operations["createEventType"]["requestBody"]["content"]["application/json"];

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
  const app = Fastify({ ...opts, ajv: ajvOptions });
  registerValidation(app);

  app.get("/health", async () => ({ status: "ok" }));

  app.get(
    "/event-types",
    async (): Promise<ListEventTypesResponse> =>
      store.listEventTypes().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
  );

  app.post<{ Body: CreateEventTypeBody }>(
    "/event-types",
    {
      schema: { body: contractSchema("CreateEventType") },
      preValidation: async (request) => {
        request.body = trimStrings(request.body) as CreateEventTypeBody;
      },
    },
    async (request, reply) => {
      const { title, description = "", durationMinutes } = request.body;
      const eventType: EventType = {
        id: crypto.randomUUID(),
        title,
        description,
        durationMinutes,
        createdAt: new Date(now()).toISOString(),
      };
      store.addEventType(eventType);
      return reply.code(201).send(eventType);
    },
  );

  app.get<{ Params: { id: string } }>("/event-types/:id", async (request, reply) => {
    const eventType = store.findEventType(request.params.id);
    if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
    return eventType;
  });

  app.get<{ Params: { id: string } }>("/event-types/:id/slots", async (request, reply) => {
    const eventType = store.findEventType(request.params.id);
    if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
    const bookings = store.listBookings().map((booking) => ({
      startsAt: Date.parse(booking.startsAt),
      endsAt: Date.parse(booking.endsAt),
    }));
    return buildSlotCalendar(eventType.durationMinutes, bookings, now());
  });

  return app;
}

const eventTypeNotFound: EventTypeNotFoundError = {
  code: "event_type_not_found",
  message: "Event type not found",
};
