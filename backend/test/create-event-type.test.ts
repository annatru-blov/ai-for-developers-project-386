import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

const now = () => Date.parse("2026-12-14T05:00:00.000Z");
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function post(body: unknown, app = buildApp({ now, store: createMemoryStore() })) {
  return app.inject({ method: "POST", url: "/event-types", payload: body as object });
}

describe("POST /event-types", () => {
  it("creates an event type and lists it", async () => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await post(
      { title: "Знакомство", description: "Короткий звонок", durationMinutes: 30 },
      app,
    );

    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(created).toEqual({
      id: expect.stringMatching(uuidV4),
      title: "Знакомство",
      description: "Короткий звонок",
      durationMinutes: 30,
      createdAt: "2026-12-14T05:00:00.000Z",
    });
    const list = await app.inject({ method: "GET", url: "/event-types" });
    expect(list.json()).toEqual([created]);
  });
});
