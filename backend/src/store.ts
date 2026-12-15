import type { components } from "./api/schema.gen.ts";

export type EventType = components["schemas"]["EventType"];

/** Data of the app. It lives in process memory, so a restart resets it. */
export type Store = {
  addEventType(eventType: EventType): void;
  /** Event types in insertion order. */
  listEventTypes(): EventType[];
};

export function createMemoryStore(): Store {
  const eventTypes: EventType[] = [];

  return {
    addEventType(eventType) {
      eventTypes.push(eventType);
    },
    listEventTypes() {
      return [...eventTypes];
    },
  };
}
