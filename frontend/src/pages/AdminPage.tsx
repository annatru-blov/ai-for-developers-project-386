import {
  Anchor,
  Button,
  Container,
  Group,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { useDocumentTitle } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { type EventType, listEventTypes } from "../api/index.ts";
import { CreateEventTypeModal } from "../components/CreateEventTypeModal.tsx";
import { LoadErrorAlert } from "../components/LoadErrorAlert.tsx";
import { formatDuration } from "../format.ts";
import { useLoad } from "../useLoad.ts";

async function loadEventTypes(): Promise<EventType[]> {
  const { data, error, response } = await listEventTypes();
  if (error !== undefined || !response?.ok || !Array.isArray(data)) {
    throw new Error("Failed to load event types");
  }
  return data;
}

/** Админка: the owner creates event types (upcoming bookings come in their own slice). */
export function AdminPage() {
  useDocumentTitle("Админка — Календарь звонков");

  return (
    <Container size="lg" py="xl">
      <Stack gap="xl">
        <Title order={1}>Админка</Title>
        <EventTypesSection />
      </Stack>
    </Container>
  );
}

function EventTypesSection() {
  const headingId = useId();
  const loaded = useLoad(loadEventTypes);
  // Types created on this page, newest first: they join the loaded list without a reload.
  const [created, setCreated] = useState<EventType[]>([]);
  const [modalOpened, setModalOpened] = useState(false);
  const [focusCreateButton, setFocusCreateButton] = useState(false);
  const createButton = useRef<HTMLButtonElement>(null);

  const eventTypes =
    loaded.status === "success"
      ? [...created, ...[...loaded.data].sort(byCreatedAt).reverse()]
      : undefined;
  const isEmpty = eventTypes?.length === 0;

  // After a 201 the empty state (and its button) may be gone, so focus goes to the header button.
  useEffect(() => {
    if (focusCreateButton && !modalOpened) {
      createButton.current?.focus();
      setFocusCreateButton(false);
    }
  }, [focusCreateButton, modalOpened]);

  function handleCreated(eventType: EventType) {
    setCreated((list) => [eventType, ...list]);
    setModalOpened(false);
    setFocusCreateButton(true);
    notifications.show({ message: "Тип встречи создан", color: "green" });
  }

  const openModal = () => setModalOpened(true);

  return (
    <Stack component="section" gap="md" aria-labelledby={headingId}>
      <Group justify="space-between">
        <Title order={2} id={headingId}>
          Типы встреч
        </Title>
        {loaded.status !== "loading" && !isEmpty && (
          <Button ref={createButton} onClick={openModal}>
            Создать тип встречи
          </Button>
        )}
      </Group>

      {loaded.status === "loading" && (
        <Stack gap="xs">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} height={36} radius="sm" />
          ))}
        </Stack>
      )}

      {loaded.status === "error" && <LoadErrorAlert onRetry={loaded.retry} />}

      {isEmpty && (
        <Paper withBorder radius="md" p="xl">
          <Stack gap="md" align="center">
            <Text>Типов встреч пока нет</Text>
            <Button onClick={openModal}>Создать тип встречи</Button>
          </Stack>
        </Paper>
      )}

      {eventTypes && eventTypes.length > 0 && <EventTypesTable eventTypes={eventTypes} />}

      <CreateEventTypeModal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        onCreated={handleCreated}
      />
    </Stack>
  );
}

function byCreatedAt(a: EventType, b: EventType) {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt);
}

function EventTypesTable({ eventTypes }: { eventTypes: EventType[] }) {
  return (
    <Table.ScrollContainer minWidth={560}>
      <Table highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Название</Table.Th>
            <Table.Th>Длительность</Table.Th>
            <Table.Th>Описание</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {eventTypes.map((eventType) => (
            <Table.Tr key={eventType.id}>
              <Table.Td>
                <Anchor component={Link} to={`/book/${eventType.id}`}>
                  {eventType.title}
                </Anchor>
              </Table.Td>
              <Table.Td style={{ whiteSpace: "nowrap" }}>
                {formatDuration(eventType.durationMinutes)}
              </Table.Td>
              <Table.Td maw={0} w="50%">
                <Text size="sm" c="dimmed" truncate="end" title={eventType.description}>
                  {eventType.description}
                </Text>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
