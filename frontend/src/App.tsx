import { Route, Routes } from "react-router";
import { Layout } from "./Layout.tsx";
import { CatalogPage } from "./pages/CatalogPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { MessagePage } from "./pages/MessagePage.tsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="book" element={<CatalogPage />} />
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
