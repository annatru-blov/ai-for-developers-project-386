import { Notifications } from "@mantine/notifications";
import { Route, Routes } from "react-router";
import { Layout } from "./Layout.tsx";
import { AdminPage } from "./pages/AdminPage.tsx";
import { CatalogPage } from "./pages/CatalogPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { MessagePage } from "./pages/MessagePage.tsx";

export default function App() {
  return (
    <>
      <Notifications />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="book" element={<CatalogPage />} />
          <Route path="admin" element={<AdminPage />} />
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
    </>
  );
}
