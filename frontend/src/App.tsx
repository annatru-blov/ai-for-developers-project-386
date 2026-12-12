import { Button, Container, Stack, Text, Title } from "@mantine/core";

export default function App() {
  return (
    <Container size="sm" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1}>Calendar</Title>
        <Text c="dimmed">
          Забронируйте встречу за минуту: выберите тип события и удобное время.
        </Text>
        <Button color="orange">Записаться</Button>
      </Stack>
    </Container>
  );
}
