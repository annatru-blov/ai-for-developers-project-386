import { Button, Container, List, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

const steps = [
  "Выберите тип встречи",
  "Выберите свободный слот в ближайшие 14 дней",
  "Оставьте имя и email — бронирование готово",
];

export function HomePage() {
  return (
    <Container size="sm" py="xl">
      <Stack gap="lg" align="flex-start">
        <Title order={1}>Календарь звонков</Title>
        <Text size="lg" c="dimmed">
          Запишитесь на звонок за минуту: без регистрации, только свободное время
        </Text>
        <Stack gap="xs">
          <Title order={2} size="h3">
            Как это работает
          </Title>
          <List type="ordered" spacing="xs">
            {steps.map((step) => (
              <List.Item key={step}>{step}</List.Item>
            ))}
          </List>
        </Stack>
        <Button component={Link} to="/book" color="orange" size="md">
          Записаться
        </Button>
      </Stack>
    </Container>
  );
}
