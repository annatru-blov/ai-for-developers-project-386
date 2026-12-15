import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { EventType, Slot, SlotCalendar } from "../api/index.ts";
import { renderAppAt } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const page = () => within(screen.getByRole("main"));

const intro: EventType = {
  id: "5b0e3c0e-8a4f-4d0e-9a52-0a6f1f0c1a01",
  title: "Знакомство",
  description: "Короткий звонок, чтобы познакомиться и понять задачу",
  durationMinutes: 30,
  createdAt: "2026-12-09T07:15:00.000Z",
};

/** A Moscow wall-clock time of a date as the UTC instant the API sends. */
const msk = (date: string, time: string) => new Date(`${date}T${time}:00+03:00`).toISOString();

function slot(date: string, from: string, to: string, status: Slot["status"] = "free"): Slot {
  return { startsAt: msk(date, from), endsAt: msk(date, to), status };
}

/** The 14-day window from Monday 14 December 2026; days not listed have no slots. */
function calendar(slots: Record<string, Slot[]>): SlotCalendar {
  return {
    timeZone: "Europe/Moscow",
    days: Array.from({ length: 14 }, (_, i) => {
      const date = `2026-12-${String(14 + i).padStart(2, "0")}`;
      return { date, slots: slots[date] ?? [] };
    }),
  };
}

// Monday: only a busy slot. Tuesday: two free slots around a busy one. Wednesday: one free slot.
const week = calendar({
  "2026-12-14": [slot("2026-12-14", "18:00", "18:30", "busy")],
  "2026-12-15": [
    slot("2026-12-15", "10:00", "10:30"),
    slot("2026-12-15", "10:15", "10:45", "busy"),
    slot("2026-12-15", "10:30", "11:00"),
  ],
  "2026-12-16": [slot("2026-12-16", "12:00", "12:30")],
});

function serve({
  eventType = intro,
  slots = week,
}: {
  eventType?: EventType;
  slots?: SlotCalendar;
} = {}) {
  server.use(
    http.get(`/api/event-types/${eventType.id}`, () => HttpResponse.json(eventType)),
    http.get(`/api/event-types/${eventType.id}/slots`, () => HttpResponse.json(slots)),
  );
}

const loadError = "Не удалось загрузить данные. Проверьте подключение и попробуйте ещё раз.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T08:00:00+03:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Календарь слотов", () => {
  test("показывает тип встречи и открывает первый день окна со свободными слотами", async () => {
    serve();

    renderAppAt(`/book/${intro.id}`);

    expect(
      await page().findByRole("heading", { level: 1, name: "Знакомство" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Знакомство — Календарь звонков");
    expect(page().getByText("30 мин")).toBeInTheDocument();
    expect(page().getByText(intro.description)).toBeInTheDocument();
    expect(page().getByText("Europe/Moscow (МСК, UTC+3)")).toBeInTheDocument();
    expect(page().getByText("Запись открыта на 14 дней вперёд")).toBeInTheDocument();

    const slots = await page().findByRole("region", { name: "вторник, 15 декабря" });
    const times = within(slots).getAllByRole("button");
    expect(times.map((button) => button.textContent)).toEqual(["10:00", "10:30"]);
  });

  test("зачёркивает дни без свободного времени, но даёт их выбрать", async () => {
    serve();
    const { user } = renderAppAt(`/book/${intro.id}`);
    await page().findByRole("region", { name: "вторник, 15 декабря" });

    const monday = page().getByRole("button", {
      name: "понедельник, 14 декабря, нет свободного времени",
    });
    await user.click(monday);

    const slots = page().getByRole("region", { name: "понедельник, 14 декабря" });
    expect(
      within(slots).getByText("Нет свободного времени. Выберите другой день."),
    ).toBeInTheDocument();
    expect(within(slots).queryByRole("button")).not.toBeInTheDocument();
  });

  test("не даёт выбрать дату вне окна записи", async () => {
    serve();
    renderAppAt(`/book/${intro.id}`);
    await page().findByRole("region", { name: "вторник, 15 декабря" });

    expect(page().getByRole("button", { name: /^воскресенье, 13 декабря/ })).toBeDisabled();
    expect(page().getByRole("button", { name: /^воскресенье, 27 декабря/ })).toBeEnabled();
    expect(page().getByRole("button", { name: /^понедельник, 28 декабря/ })).toBeDisabled();
  });

  test("выбор времени раскрывает «Продолжить», смена дня сбрасывает выбор", async () => {
    serve();
    const { user } = renderAppAt(`/book/${intro.id}`);
    const tuesday = await page().findByRole("region", { name: "вторник, 15 декабря" });
    expect(within(tuesday).queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();

    await user.click(within(tuesday).getByRole("button", { name: "10:30" }));

    expect(within(tuesday).getByRole("button", { name: "10:30" })).toHaveFocus();
    expect(within(tuesday).getByRole("button", { name: "Продолжить" })).toBeInTheDocument();

    await user.click(page().getByRole("button", { name: "среда, 16 декабря" }));
    const wednesday = page().getByRole("region", { name: "среда, 16 декабря" });
    expect(within(wednesday).getByRole("button", { name: "12:00" })).toBeInTheDocument();
    expect(page().queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();

    await user.click(page().getByRole("button", { name: "вторник, 15 декабря" }));
    expect(page().queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();
  });

  test("показывает экран «Тип встречи не найден» для несуществующего типа", async () => {
    server.use(
      http.get("/api/event-types/:id", () =>
        HttpResponse.json(
          { code: "event_type_not_found", message: "Event type not found" },
          { status: 404 },
        ),
      ),
      http.get("/api/event-types/:id/slots", () =>
        HttpResponse.json(
          { code: "event_type_not_found", message: "Event type not found" },
          { status: 404 },
        ),
      ),
    );

    renderAppAt("/book/not-a-uuid");

    const heading = await page().findByRole("heading", {
      level: 1,
      name: "Тип встречи не найден",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(page().getByRole("link", { name: "К выбору типа встречи" })).toHaveAttribute(
      "href",
      "/book",
    );
  });

  test("при ошибке загрузки типа встречи показывает «Повторить» на всю карточку", async () => {
    let fail = true;
    server.use(
      http.get(`/api/event-types/${intro.id}`, () =>
        fail ? new HttpResponse(null, { status: 503 }) : HttpResponse.json(intro),
      ),
      http.get(`/api/event-types/${intro.id}/slots`, () => HttpResponse.json(week)),
    );
    const { user } = renderAppAt(`/book/${intro.id}`);

    const alert = await page().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);
    expect(page().queryByRole("heading", { name: "Знакомство" })).not.toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(
      await page().findByRole("heading", { level: 1, name: "Знакомство" }),
    ).toBeInTheDocument();
    expect(await page().findByRole("region", { name: "вторник, 15 декабря" })).toBeInTheDocument();
  });

  test("при ошибке загрузки слотов показывает «Повторить» только в колонке слотов", async () => {
    let fail = true;
    server.use(
      http.get(`/api/event-types/${intro.id}`, () => HttpResponse.json(intro)),
      http.get(`/api/event-types/${intro.id}/slots`, () =>
        fail ? HttpResponse.error() : HttpResponse.json(week),
      ),
    );
    const { user } = renderAppAt(`/book/${intro.id}`);

    const alert = await page().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);
    expect(page().getByRole("heading", { level: 1, name: "Знакомство" })).toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    const slots = await page().findByRole("region", { name: "вторник, 15 декабря" });
    expect(within(slots).getByRole("button", { name: "10:00" })).toBeInTheDocument();
    expect(page().queryByRole("alert")).not.toBeInTheDocument();
  });
});
