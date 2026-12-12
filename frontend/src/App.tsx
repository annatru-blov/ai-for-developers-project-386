import { Route, Routes } from "react-router";
import { Layout } from "./Layout.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { MessagePage } from "./pages/MessagePage.tsx";
import { SlotCalendarPrototype } from "./pages/SlotCalendarPrototype.tsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        {/* Stub until the event type catalog is built. */}
        <Route
          path="book"
          element={
            <MessagePage
              title="Каталог типов встреч"
              description="Скоро здесь можно будет выбрать тип встречи"
            />
          }
        />
        {/* PROTOTYPE: slot calendar variants, throwaway. */}
        <Route path="book/:eventTypeId" element={<SlotCalendarPrototype />} />
        {/* Stub until the admin screens are built. */}
        <Route
          path="admin"
          element={
            <MessagePage
              title="Админка"
              description="Скоро здесь можно будет создавать типы встреч и смотреть предстоящие бронирования"
            />
          }
        />
        <Route
          path="*"
          element={
            <MessagePage
              title="Страница не найдена"
              description="Такого адреса нет. Начните с главной страницы."
            />
          }
        />
      </Route>
    </Routes>
  );
}
