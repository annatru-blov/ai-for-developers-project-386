// PROTOTYPE (throwaway, branch prototype/slot-calendar, never merge into main).
// Question: how should the slot calendar screen look and behave?
// Plan: three variants of /book/:eventTypeId, switchable via ?variant=A|B|C,
// mounted inside the real Layout. Data is faked in memory (no backend):
// window = today + 13 dates (Moscow), starts every 15 min from 09:00, last slot ends by 21:00,
// past slots of today are not offered. Day 3 is "empty" (no slots), day 6 is fully busy.
import {
  Accordion,
  Alert,
  Badge,
  Box,
  Button,
  Code,
  Container,
  Group,
  Paper,
  ScrollArea,
  SimpleGrid,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { PrototypeSwitcher } from "../prototype/PrototypeSwitcher.tsx";

type Slot = { startsAt: number; endsAt: number; status: "free" | "busy" };
type Day = { date: string; slots: Slot[] };

const MSK = 3 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const TZ = "Europe/Moscow";

function fakeDays(duration: number): Day[] {
  const nowMsk = new Date(Date.now() + MSK);
  const days: Day[] = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(
      Date.UTC(nowMsk.getUTCFullYear(), nowMsk.getUTCMonth(), nowMsk.getUTCDate() + i),
    );
    const date = d.toISOString().slice(0, 10);
    const slots: Slot[] = [];
    if (i !== 3) {
      const open = d.getTime() + 9 * 60 * MIN - MSK;
      const close = d.getTime() + 21 * 60 * MIN - MSK;
      for (let s = open; s + duration * MIN <= close; s += 15 * MIN) {
        if (s <= Date.now()) continue;
        const k = (s / (15 * MIN)) % 11;
        const busy = i === 6 || k === 2 || k === 3 || k === 7;
        slots.push({ startsAt: s, endsAt: s + duration * MIN, status: busy ? "busy" : "free" });
      }
    }
    days.push({ date, slots });
  }
  return days;
}

const time = (ms: number) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(ms);
const dayDate = (date: string) => new Date(`${date}T12:00:00Z`);
const fmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", ...opts }).format(dayDate(date));
const longDay = (date: string) => fmt(date, { weekday: "long", day: "numeric", month: "long" });
const freeCount = (d: Day) => d.slots.filter((s) => s.status === "free").length;

type Props = {
  title: string;
  duration: number;
  days: Day[];
  date: string;
  setDate: (d: string) => void;
  slot: Slot | null;
  setSlot: (s: Slot | null) => void;
  conflict: boolean;
  onContinue: () => void;
};

function ConflictAlert({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Alert color="red" title="Это время только что заняли" mb="md">
      Выберите другой слот. Имя, email и комментарий мы сохранили.
    </Alert>
  );
}

// ---------- Variant A: day ribbon + slot grid + sticky bar ----------
function VariantA(p: Props) {
  const day = p.days.find((d) => d.date === p.date);
  const nextFree = p.days.find((d) => d.date > p.date && freeCount(d) > 0);
  return (
    <Container size="md" py="xl" pb={120}>
      <Title order={1} size="h2">
        {p.title}
      </Title>
      <Text c="dimmed" mb="lg">
        {p.duration} мин · время московское (МСК, UTC+3)
      </Text>
      <ConflictAlert show={p.conflict} />
      <ScrollArea type="auto" offsetScrollbars mb="lg">
        <Group gap="xs" wrap="nowrap">
          {p.days.map((d) => {
            const active = d.date === p.date;
            const n = freeCount(d);
            return (
              <UnstyledButton
                key={d.date}
                onClick={() => {
                  p.setDate(d.date);
                  p.setSlot(null);
                }}
                style={{
                  minWidth: 72,
                  padding: "8px 6px",
                  borderRadius: 12,
                  textAlign: "center",
                  border: `1px solid var(--mantine-color-${active ? "orange-6" : "gray-3"})`,
                  background: active ? "var(--mantine-color-orange-0)" : undefined,
                  opacity: n === 0 ? 0.5 : 1,
                }}
              >
                <Text size="xs" c="dimmed" tt="uppercase">
                  {fmt(d.date, { weekday: "short" })}
                </Text>
                <Text fw={700} size="lg">
                  {fmt(d.date, { day: "numeric" })}
                </Text>
                <Text size="xs" c={n ? "teal.7" : "dimmed"}>
                  {n ? `${n} своб.` : "нет"}
                </Text>
              </UnstyledButton>
            );
          })}
        </Group>
      </ScrollArea>
      <Title order={2} size="h4" mb="sm" tt="capitalize">
        {longDay(p.date)}
      </Title>
      {!day || freeCount(day) === 0 ? (
        <Paper withBorder p="xl" radius="md" ta="center">
          <Text mb="sm">В этот день свободного времени нет</Text>
          {nextFree && (
            <Button variant="light" onClick={() => p.setDate(nextFree.date)}>
              Ближайший свободный день: {fmt(nextFree.date, { day: "numeric", month: "long" })}
            </Button>
          )}
        </Paper>
      ) : (
        <SimpleGrid cols={{ base: 3, sm: 5 }} spacing="xs">
          {day.slots.map((s) =>
            s.status === "busy" ? (
              <Button key={s.startsAt} disabled variant="default" h={52}>
                <Stack gap={0} align="center">
                  <Text size="sm" td="line-through">
                    {time(s.startsAt)}
                  </Text>
                  <Text size="xs">Занято</Text>
                </Stack>
              </Button>
            ) : (
              <Button
                key={s.startsAt}
                h={52}
                variant={p.slot?.startsAt === s.startsAt ? "filled" : "outline"}
                color="orange"
                onClick={() => p.setSlot(s)}
              >
                {time(s.startsAt)}
              </Button>
            ),
          )}
        </SimpleGrid>
      )}
      <Paper
        shadow="md"
        p="md"
        style={{ position: "fixed", left: 0, right: 0, bottom: 0, borderRadius: 0, zIndex: 10 }}
      >
        <Container size="md">
          <Group justify="space-between">
            <Text>
              {p.slot
                ? `${fmt(p.date, { weekday: "short", day: "numeric", month: "long" })}, ${time(p.slot.startsAt)}–${time(p.slot.endsAt)} МСК`
                : "Выберите время"}
            </Text>
            <Button color="orange" disabled={!p.slot} onClick={p.onContinue}>
              Продолжить
            </Button>
          </Group>
        </Container>
      </Paper>
    </Container>
  );
}

// ---------- Variant B: info column + mini month calendar + free-only list ----------
function VariantB(p: Props) {
  const inWindow = new Map(p.days.map((d) => [d.date, d]));
  const months = [...new Set(p.days.map((d) => d.date.slice(0, 7)))];
  const [month, setMonth] = useState(p.date.slice(0, 7));
  const mi = months.indexOf(month);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  const day = inWindow.get(p.date);
  const free = day?.slots.filter((s) => s.status === "free") ?? [];
  return (
    <Container size="lg" py="xl" pb={100}>
      <ConflictAlert show={p.conflict} />
      <Paper withBorder radius="lg">
        <SimpleGrid cols={{ base: 1, md: 3 }} spacing={0}>
          <Box p="lg" style={{ borderRight: "1px solid var(--mantine-color-gray-2)" }}>
            <Text c="dimmed" size="sm">
              Анна
            </Text>
            <Title order={1} size="h3" mb="md">
              {p.title}
            </Title>
            <Text>⏱ {p.duration} мин</Text>
            <Text>🌍 Europe/Moscow (МСК, UTC+3)</Text>
            <Text size="xs" c="dimmed" mt="xs">
              Запись открыта на 14 дней вперёд
            </Text>
          </Box>
          <Box p="lg" style={{ borderRight: "1px solid var(--mantine-color-gray-2)" }}>
            <Group justify="space-between" mb="sm">
              <Text fw={600} tt="capitalize">
                {new Intl.DateTimeFormat("ru-RU", {
                  timeZone: "UTC",
                  month: "long",
                  year: "numeric",
                }).format(first)}
              </Text>
              <Group gap={4}>
                <Button
                  size="compact-sm"
                  variant="subtle"
                  disabled={mi <= 0}
                  onClick={() => setMonth(months[mi - 1])}
                >
                  ‹
                </Button>
                <Button
                  size="compact-sm"
                  variant="subtle"
                  disabled={mi >= months.length - 1}
                  onClick={() => setMonth(months[mi + 1])}
                >
                  ›
                </Button>
              </Group>
            </Group>
            <SimpleGrid cols={7} spacing={4} verticalSpacing={4}>
              {["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map((w) => (
                <Text key={w} size="xs" c="dimmed" ta="center">
                  {w}
                </Text>
              ))}
              {cells.map((c, i) => {
                // biome-ignore lint/suspicious/noArrayIndexKey: prototype
                if (!c) return <div key={`e${i}`} />;
                const d = inWindow.get(c);
                const n = d ? freeCount(d) : 0;
                const active = c === p.date;
                return (
                  <UnstyledButton
                    key={c}
                    disabled={!d}
                    onClick={() => {
                      p.setDate(c);
                      p.setSlot(null);
                    }}
                    style={{
                      aspectRatio: "1",
                      borderRadius: 8,
                      textAlign: "center",
                      fontWeight: d ? 600 : 400,
                      color: !d ? "var(--mantine-color-gray-4)" : active ? "white" : undefined,
                      background: active
                        ? "var(--mantine-color-dark-7)"
                        : d && n
                          ? "var(--mantine-color-gray-1)"
                          : undefined,
                      cursor: d ? "pointer" : "default",
                      textDecoration: d && !n ? "line-through" : undefined,
                    }}
                  >
                    {Number(c.slice(8))}
                  </UnstyledButton>
                );
              })}
            </SimpleGrid>
          </Box>
          <Box p="lg">
            <Text fw={600} mb="sm" tt="capitalize">
              {fmt(p.date, { weekday: "short", day: "numeric", month: "short" })}
            </Text>
            <ScrollArea h={380}>
              {free.length === 0 ? (
                <Text c="dimmed">Нет свободного времени. Выберите другой день.</Text>
              ) : (
                <Stack gap={6}>
                  {free.map((s) =>
                    p.slot?.startsAt === s.startsAt ? (
                      <Group key={s.startsAt} gap={6} grow>
                        <Button color="dark">{time(s.startsAt)}</Button>
                        <Button color="orange" onClick={p.onContinue}>
                          Продолжить
                        </Button>
                      </Group>
                    ) : (
                      <Button key={s.startsAt} variant="default" onClick={() => p.setSlot(s)}>
                        {time(s.startsAt)}
                      </Button>
                    ),
                  )}
                </Stack>
              )}
            </ScrollArea>
          </Box>
        </SimpleGrid>
      </Paper>
    </Container>
  );
}

// ---------- Variant C: agenda of all 14 days, grouped by part of day, summary sidebar ----------
const parts = [
  { name: "Утро", from: 9, to: 12 },
  { name: "День", from: 12, to: 17 },
  { name: "Вечер", from: 17, to: 21 },
];
const hourMsk = (ms: number) => new Date(ms + MSK).getUTCHours();

function VariantC(p: Props) {
  const firstFree = p.days.find((d) => freeCount(d) > 0)?.date;
  const [open, setOpen] = useState<string[]>(firstFree ? [firstFree] : []);
  return (
    <Container size="lg" py="xl" pb={100}>
      <ConflictAlert show={p.conflict} />
      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="xl">
        <Box style={{ gridColumn: "span 2" }}>
          <Title order={1} size="h2" mb="md">
            {p.title} · {p.duration} мин
          </Title>
          <Accordion multiple value={open} onChange={setOpen} variant="separated">
            {p.days.map((d) => {
              const n = freeCount(d);
              return (
                <Accordion.Item key={d.date} value={d.date}>
                  <Accordion.Control disabled={n === 0}>
                    <Group justify="space-between" pr="md">
                      <Text tt="capitalize" fw={500}>
                        {longDay(d.date)}
                      </Text>
                      {n ? (
                        <Badge color="teal" variant="light">
                          {n} свободных
                        </Badge>
                      ) : (
                        <Text size="sm" c="dimmed">
                          Нет свободного времени
                        </Text>
                      )}
                    </Group>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Stack gap="sm">
                      {parts.map((part) => {
                        const list = d.slots.filter(
                          (s) =>
                            s.status === "free" &&
                            hourMsk(s.startsAt) >= part.from &&
                            hourMsk(s.startsAt) < part.to,
                        );
                        if (!list.length) return null;
                        return (
                          <Group key={part.name} align="flex-start" wrap="nowrap">
                            <Text size="sm" c="dimmed" w={56} pt={4}>
                              {part.name}
                            </Text>
                            <Group gap={6}>
                              {list.map((s) => (
                                <Button
                                  key={s.startsAt}
                                  size="xs"
                                  radius="xl"
                                  color="orange"
                                  variant={p.slot?.startsAt === s.startsAt ? "filled" : "light"}
                                  onClick={() => {
                                    p.setDate(d.date);
                                    p.setSlot(s);
                                  }}
                                >
                                  {time(s.startsAt)}
                                </Button>
                              ))}
                            </Group>
                          </Group>
                        );
                      })}
                    </Stack>
                  </Accordion.Panel>
                </Accordion.Item>
              );
            })}
          </Accordion>
        </Box>
        <Box>
          <Paper withBorder p="lg" radius="md" style={{ position: "sticky", top: 16 }}>
            <Text fw={600} mb="xs">
              Ваш выбор
            </Text>
            {p.slot ? (
              <>
                <Text tt="capitalize">{longDay(p.date)}</Text>
                <Text size="xl" fw={700}>
                  {time(p.slot.startsAt)}–{time(p.slot.endsAt)}
                </Text>
              </>
            ) : (
              <Text c="dimmed">Время не выбрано</Text>
            )}
            <Text size="sm" c="dimmed" my="md">
              Всё время указано по Москве (МСК, UTC+3)
            </Text>
            <Button fullWidth color="orange" disabled={!p.slot} onClick={p.onContinue}>
              Продолжить
            </Button>
          </Paper>
        </Box>
      </SimpleGrid>
    </Container>
  );
}

// ---------- host ----------
const variants = [
  { key: "A", name: "Лента дней + сетка", C: VariantA },
  { key: "B", name: "Мини-календарь + список", C: VariantB },
  { key: "C", name: "Все 14 дней списком", C: VariantC },
];

export function SlotCalendarPrototype() {
  const { eventTypeId } = useParams();
  const [params] = useSearchParams();
  const duration = Number(params.get("duration") ?? 30);
  const initial = useMemo(() => fakeDays(duration), [duration]);
  const [days, setDays] = useState(initial);
  const [date, setDate] = useState(initial.find((d) => freeCount(d) > 0)?.date ?? initial[0].date);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [conflict, setConflict] = useState(false);
  const [last, setLast] = useState("—");
  const v = variants.find((x) => x.key === params.get("variant")) ?? variants[0];

  const props: Props = {
    title: "Знакомство",
    duration,
    days,
    date,
    setDate: (d) => {
      setDate(d);
      setLast(`выбран день ${d}`);
    },
    slot,
    setSlot: (s) => {
      setSlot(s);
      setConflict(false);
      if (s) setLast(`выбран слот ${time(s.startsAt)}`);
    },
    conflict,
    onContinue: () => setLast(`→ форма бронирования (${slot && time(slot.startsAt)})`),
  };

  const simulate409 = () => {
    if (!slot) return;
    setDays((ds) =>
      ds.map((d) => ({
        ...d,
        slots: d.slots.map((s) =>
          s.startsAt === slot.startsAt ? { ...s, status: "busy" as const } : s,
        ),
      })),
    );
    setSlot(null);
    setConflict(true);
    setLast(`409 slot_taken: вернулись в календарь ${date}`);
  };

  return (
    <>
      <v.C key={v.key} {...props} />
      <Paper
        withBorder
        shadow="sm"
        p="xs"
        style={{ position: "fixed", right: 12, top: 72, zIndex: 1000, width: 260, opacity: 0.95 }}
      >
        <Text size="xs" fw={700}>
          PROTOTYPE state
        </Text>
        <Code block fz={11}>
          {JSON.stringify(
            {
              route: `/book/${eventTypeId}`,
              variant: v.key,
              duration,
              date,
              slot: slot && `${time(slot.startsAt)}–${time(slot.endsAt)}`,
              conflict,
              last,
            },
            null,
            1,
          )}
        </Code>
        <Button size="compact-xs" mt={6} color="red" disabled={!slot} onClick={simulate409}>
          Имитировать 409 для выбранного
        </Button>
        <Text size="10px" c="dimmed" mt={4}>
          День №4 пустой, день №7 весь занят. ?duration=40 даёт перекрывающиеся слоты.
        </Text>
      </Paper>
      <PrototypeSwitcher variants={variants} />
    </>
  );
}
