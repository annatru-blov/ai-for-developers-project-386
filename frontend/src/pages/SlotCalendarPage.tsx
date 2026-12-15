import "dayjs/locale/ru";
import {
  Anchor,
  Box,
  Button,
  Container,
  Group,
  Paper,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { DatePicker, DatesProvider } from "@mantine/dates";
import { useDocumentTitle, useMediaQuery } from "@mantine/hooks";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import {
  type EventType,
  getEventType,
  getSlotCalendar,
  type SlotCalendar,
  type SlotDay,
} from "../api/index.ts";
import { LoadErrorAlert } from "../components/LoadErrorAlert.tsx";
import { formatDay, formatDuration, formatTime } from "../format.ts";
import { useLoad } from "../useLoad.ts";

type EventTypeResult = { found: true; eventType: EventType } | { found: false };

async function loadEventType(id: string): Promise<EventTypeResult> {
  const { data, error, response } = await getEventType({ path: { id } });
  if (response?.status === 404 && error?.code === "event_type_not_found") {
    return { found: false };
  }
  if (error !== undefined || !response?.ok || data === undefined) {
    throw new Error("Failed to load the event type");
  }
  return { found: true, eventType: data };
}

async function loadSlotCalendar(id: string): Promise<SlotCalendar> {
  const { data, error, response } = await getSlotCalendar({ path: { id } });
  if (error !== undefined || !response?.ok || !Array.isArray(data?.days)) {
    throw new Error("Failed to load the slot calendar");
  }
  return data;
}

const hasFreeSlots = (day: SlotDay) => day.slots.some((slot) => slot.status === "free");

/** Mantine `md`: below it the three columns stack. */
const wideScreen = "(min-width: 62em)";
const columnBorder = { borderColor: "var(--mantine-color-gray-2)" };

/** Календарь слотов: the guest picks a date of the booking window and a free slot. */
export function SlotCalendarPage() {
  const { eventTypeId = "" } = useParams();
  const eventType = useLoad(useCallback(() => loadEventType(eventTypeId), [eventTypeId]));
  const calendar = useLoad(useCallback(() => loadSlotCalendar(eventTypeId), [eventTypeId]));

  useDocumentTitle(
    eventType.status !== "success"
      ? "Календарь звонков"
      : eventType.data.found
        ? `${eventType.data.eventType.title} — Календарь звонков`
        : "Тип встречи не найден — Календарь звонков",
  );

  if (eventType.status === "success" && !eventType.data.found) return <EventTypeNotFound />;

  return (
    <Container size="lg" py="xl">
      {eventType.status === "error" ? (
        <LoadErrorAlert onRetry={eventType.retry} />
      ) : (
        <Paper withBorder radius="lg">
          <SimpleGrid cols={{ base: 1, md: 3 }} spacing={0} verticalSpacing={0}>
            <Column>
              {eventType.status === "success" && eventType.data.found ? (
                <EventTypeInfo eventType={eventType.data.eventType} />
              ) : (
                <InfoSkeleton />
              )}
            </Column>
            {calendar.status === "success" && eventType.status === "success" ? (
              <DayAndSlots calendar={calendar.data} />
            ) : (
              <>
                <Column>{calendar.status !== "error" && <Skeleton height={280} />}</Column>
                <Column last>
                  {calendar.status === "error" ? (
                    <LoadErrorAlert onRetry={calendar.retry} />
                  ) : (
                    <SlotsSkeleton />
                  )}
                </Column>
              </>
            )}
          </SimpleGrid>
        </Paper>
      )}
    </Container>
  );
}

/** One of the three columns: a divider on the right from `md`, below the column under it. */
function Column({ children, last = false }: { children: ReactNode; last?: boolean }) {
  const wide = useMediaQuery(wideScreen);
  return (
    <Box
      p="lg"
      miw={0}
      style={{
        ...columnBorder,
        borderStyle: "solid",
        borderWidth: 0,
        ...(last ? {} : wide ? { borderRightWidth: 1 } : { borderBottomWidth: 1 }),
      }}
    >
      {children}
    </Box>
  );
}

function EventTypeInfo({ eventType }: { eventType: EventType }) {
  return (
    <Stack gap="sm">
      <Title order={1} size="h3">
        {eventType.title}
      </Title>
      <Text fw={500}>{formatDuration(eventType.durationMinutes)}</Text>
      {eventType.description !== "" && (
        <Text c="dimmed" size="sm" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
          {eventType.description}
        </Text>
      )}
      <Text size="sm">Europe/Moscow (МСК, UTC+3)</Text>
      <Text size="xs" c="dimmed">
        Запись открыта на 14 дней вперёд
      </Text>
    </Stack>
  );
}

function InfoSkeleton() {
  return (
    <Stack gap="sm">
      <Skeleton height={28} width="70%" />
      <Skeleton height={16} width="30%" />
      <Skeleton height={48} />
      <Skeleton height={16} width="60%" />
    </Stack>
  );
}

function SlotsSkeleton() {
  return (
    <Stack gap={6}>
      <Skeleton height={20} width="60%" mb="xs" />
      {[1, 2, 3, 4, 5].map((n) => (
        <Skeleton key={n} height={36} />
      ))}
    </Stack>
  );
}

/** Columns 2 and 3: the mini calendar of the booking window and the free slots of the chosen day. */
function DayAndSlots({ calendar }: { calendar: SlotCalendar }) {
  const days = new Map(calendar.days.map((day) => [day.date, day]));
  const firstDate = calendar.days[0]?.date;
  const lastDate = calendar.days.at(-1)?.date;
  const defaultDate = (calendar.days.find(hasFreeSlots) ?? calendar.days[0])?.date;

  const [date, setDate] = useState(defaultDate);
  const [chosenStart, setChosenStart] = useState<string | null>(null);
  const wide = useMediaQuery(wideScreen);
  const slotsRef = useRef<HTMLElement>(null);
  const [scrollToSlots, setScrollToSlots] = useState(false);

  useEffect(() => {
    if (!scrollToSlots) return;
    setScrollToSlots(false);
    slotsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [scrollToSlots]);

  const pickDate = (picked: string | null) => {
    if (picked === null || !days.has(picked)) return;
    setDate(picked);
    setChosenStart(null);
    if (!wide) setScrollToSlots(true);
  };

  const day = date === undefined ? undefined : days.get(date);

  return (
    <>
      <Column>
        <DatesProvider settings={{ locale: "ru", firstDayOfWeek: 1 }}>
          <DatePicker
            value={date ?? null}
            onChange={pickDate}
            defaultDate={date}
            minDate={firstDate}
            maxDate={lastDate}
            maxLevel="month"
            hideOutsideDates
            allowDeselect={false}
            getDayAriaLabel={(d) => {
              const inWindow = days.get(d);
              return inWindow !== undefined && !hasFreeSlots(inWindow)
                ? `${formatDay(d)}, нет свободного времени`
                : formatDay(d);
            }}
            getDayProps={(d) => {
              const inWindow = days.get(d);
              return inWindow !== undefined && !hasFreeSlots(inWindow)
                ? { style: { textDecoration: "line-through" } }
                : {};
            }}
            mx="auto"
          />
        </DatesProvider>
      </Column>
      <Column last>
        {day !== undefined && (
          <Slots
            ref={slotsRef}
            day={day}
            chosenStart={chosenStart}
            onChoose={setChosenStart}
            scrollable={wide}
          />
        )}
      </Column>
    </>
  );
}

function Slots({
  ref,
  day,
  chosenStart,
  onChoose,
  scrollable,
}: {
  ref: React.Ref<HTMLElement>;
  day: SlotDay;
  chosenStart: string | null;
  onChoose: (startsAt: string) => void;
  scrollable: boolean;
}) {
  const headingId = useId();
  const free = day.slots.filter((slot) => slot.status === "free");

  return (
    <Box
      component="section"
      ref={ref}
      aria-labelledby={headingId}
      style={{ scrollMarginTop: "var(--mantine-spacing-md)" }}
    >
      <Title order={2} size="h5" id={headingId} mb="sm" style={{ textTransform: "capitalize" }}>
        {formatDay(day.date)}
      </Title>
      {free.length === 0 ? (
        <Text c="dimmed">Нет свободного времени. Выберите другой день.</Text>
      ) : (
        <Stack gap={6} mah={scrollable ? 380 : undefined} style={{ overflowY: "auto" }}>
          {free.map((slot) => {
            const chosen = slot.startsAt === chosenStart;
            return (
              <Group key={slot.startsAt} gap={6} grow wrap="nowrap">
                <Button
                  variant={chosen ? "filled" : "default"}
                  color={chosen ? "dark" : undefined}
                  aria-pressed={chosen}
                  onClick={() => onChoose(slot.startsAt)}
                >
                  {formatTime(slot.startsAt)}
                </Button>
                {chosen && (
                  // The booking form is the next slice; «Продолжить» opens it there.
                  <Button color="orange">Продолжить</Button>
                )}
              </Group>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}

function EventTypeNotFound() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Container size="sm" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1} ref={headingRef} tabIndex={-1}>
          Тип встречи не найден
        </Title>
        <Text c="dimmed">Возможно, ссылка устарела. Выберите тип встречи из списка.</Text>
        <Anchor component={Link} to="/book">
          К выбору типа встречи
        </Anchor>
      </Stack>
    </Container>
  );
}
