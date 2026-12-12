import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { renderAppAt } from "./test/render-app.tsx";

const page = () => within(screen.getByRole("main"));
const header = () => within(screen.getByRole("banner"));

describe("Главная", () => {
  test("рассказывает о сервисе и предлагает записаться", () => {
    renderAppAt("/");

    expect(
      page().getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
    expect(
      page().getByText("Запишитесь на звонок за минуту: без регистрации, только свободное время"),
    ).toBeInTheDocument();
    expect(page().getByRole("heading", { name: "Как это работает" })).toBeInTheDocument();
    expect(page().getByRole("link", { name: "Записаться" })).toBeInTheDocument();
  });

  test("кнопка «Записаться» открывает каталог типов встреч", async () => {
    const { user } = renderAppAt("/");

    await user.click(page().getByRole("link", { name: "Записаться" }));

    expect(
      page().getByRole("heading", { level: 1, name: "Каталог типов встреч" }),
    ).toBeInTheDocument();
    expect(page().getByText("Скоро здесь можно будет выбрать тип встречи")).toBeInTheDocument();
  });
});

describe("Шапка", () => {
  test("ссылка «Админка» открывает админку", async () => {
    const { user } = renderAppAt("/");

    await user.click(header().getByRole("link", { name: "Админка" }));

    expect(page().getByRole("heading", { level: 1, name: "Админка" })).toBeInTheDocument();
  });
});

describe("Несуществующий адрес", () => {
  test("показывает «Страница не найдена» со ссылкой на главную", async () => {
    const { user } = renderAppAt("/no-such-page");

    expect(
      page().getByRole("heading", { level: 1, name: "Страница не найдена" }),
    ).toBeInTheDocument();

    await user.click(page().getByRole("link", { name: "На главную" }));

    expect(
      page().getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
  });
});
