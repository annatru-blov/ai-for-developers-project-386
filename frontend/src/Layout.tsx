import { Anchor, Box, Container, Group } from "@mantine/core";
import { Link, Outlet } from "react-router";

export function Layout() {
  return (
    <>
      <Box
        component="header"
        py="sm"
        style={{ borderBottom: "1px solid var(--mantine-color-gray-3)" }}
      >
        <Container size="md">
          <Group justify="space-between">
            <Anchor component={Link} to="/" fw={700} c="dark" underline="never">
              Календарь звонков
            </Anchor>
            <Group gap="lg" component="nav">
              <Anchor component={Link} to="/book">
                Записаться
              </Anchor>
              <Anchor component={Link} to="/admin">
                Админка
              </Anchor>
            </Group>
          </Group>
        </Container>
      </Box>
      <main>
        <Outlet />
      </main>
    </>
  );
}
