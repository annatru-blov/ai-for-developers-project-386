import type { components } from "./api/schema.gen.ts";

export type EventType = components["schemas"]["EventType"];
export type Booking = components["schemas"]["Booking"];

/** Data of the app. It lives in process memory, so a restart resets it. */
export type Store = {
  addEventType(eventType: EventType): void;
  /** Event types in insertion order. */
  listEventTypes(): EventType[];
  findEventType(id: string): EventType | undefined;
  addBooking(booking: Booking): void;
  /** Bookings of all event types in insertion order. */
  listBookings(): Booking[];
};

export function createMemoryStore(): Store {
  const eventTypes: EventType[] = [];
  const bookings: Booking[] = [];

  return {
    addEventType(eventType) {
      eventTypes.push(eventType);
    },
    listEventTypes() {
      return [...eventTypes];
    },
    findEventType(id) {
      return eventTypes.find((eventType) => eventType.id === id);
    },
    addBooking(booking) {
      bookings.push(booking);
    },
    listBookings() {
      return [...bookings];
    },
  };
}
