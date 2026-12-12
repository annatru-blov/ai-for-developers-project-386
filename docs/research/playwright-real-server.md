# Исследование: браузерный сценарий Playwright с настоящим сервером

Вопрос: что нужно, чтобы прогнать главный сценарий (тип встречи → слоты → бронирование → «Админка») в настоящем браузере против настоящего Fastify, и сколько это добавит к `mise run check`. Это только план: Playwright в репозиторий не ставится. Решение [ADR 0002](../adr/0002-frontend-component-tests-without-browser.md) (компонентные тесты без браузера) остаётся в силе, пока его не пересмотрят.

Проверено 2026-12-12: Playwright 1.66.0 (`@playwright/test`, `playwright`, `playwright-core` в npm registry), Vite 8, Node 26.15.0 из `mise.toml`.

## Коротко

- Оба сервера поднимает сам Playwright через массив `webServer`. Проще всего так: Fastify на 3000 и Vite dev на 5173 с уже настроенным прокси `/api`. Можно и `vite preview` на 4173: `preview.proxy` по умолчанию берёт `server.proxy`.
- В CI достаточно `playwright install --with-deps chromium` (или `--only-shell`). Кэшировать браузеры Playwright не рекомендует.
- `page.clock` и `timezoneId` действуют только в браузере. «Сейчас» на сервере нужно сделать управляемым отдельно: передать часы в `buildApp()` и задать их через переменную окружения, которую выставляет `webServer.env`. Без этого 14-дневное окно и «прошедшие слоты» в тестах не детерминированы.
- Состояние в памяти сбрасывать тестовым эндпоинтом, который включается только переменной окружения, либо делать данные каждого теста уникальными. `workers: 1` в любом случае: сервер один, его память общая на все воркеры.
- Цена: одна dev-зависимость без install-скриптов (`allowBuilds` не нужен), около 100–200 МБ браузера в CI и, по грубой оценке (не измерено), +30–90 с к джобе CI, в основном на скачивание браузера и системных пакетов.

## 1. Запуск серверов: `webServer`

Источник: [Web server](https://playwright.dev/docs/test-webserver).

- `webServer` принимает массив. У каждого элемента свои `command`, `url`, `name`, `timeout`, `reuseExistingServer`, `env`, `cwd`, `stdout`/`stderr`, `gracefulShutdown`, `wait`.
- Готовность определяется опросом `url`: ответ 2xx, 3xx, 400, 401, 402 или 403 считается «сервер готов». `port` устарел, используйте `url`. `timeout` по умолчанию 60000 мс.
- `env` по умолчанию равен `process.env` плюс `PLAYWRIGHT_TEST=1`.
- `reuseExistingServer`: если по адресу уже кто-то отвечает, Playwright использует его и свой процесс не запускает. Документация советует `!process.env.CI`. Локально так подхватываются уже запущенные `mise daemons start backend frontend`. Но тогда переменные из `env` (тестовые часы, тестовый сброс) к этому серверу не применятся. Поэтому тестовый бэкенд лучше запускать на отдельном порту (например, 3100) с `reuseExistingServer: false`, а dev-сервер на 3000 не трогать.
- По умолчанию процесс убивается через SIGKILL. Это можно поменять в `gracefulShutdown` (с 1.50). С 1.57 есть `wait` (регулярное выражение по логам), с 1.66 `webServer` можно задать на уровне проекта ([release notes](https://playwright.dev/docs/release-notes)).
- `use.baseURL` позволяет писать `page.goto("/")`.

Эскиз для этого репозитория (не применён):

```ts
// e2e/playwright.config.ts
webServer: [
  {
    name: "backend",
    command: "pnpm --filter backend start",
    url: "http://localhost:3100/health",
    env: { PORT: "3100", TZ: "UTC", APP_NOW: "2026-06-01T06:00:00Z", APP_TEST_RESET: "1" },
    reuseExistingServer: false,
  },
  {
    name: "frontend",
    command: "pnpm --filter frontend exec vite --port 5174 --strictPort",
    url: "http://localhost:5174",
    env: { API_TARGET: "http://localhost:3100" },
    reuseExistingServer: false,
  },
],
use: { baseURL: "http://localhost:5174", timezoneId: "Europe/Moscow" },
workers: 1,
```

Два следствия для кода:

- `server.ts` уже читает `PORT`. А вот цель прокси в `frontend/vite.config.ts` зашита как `http://localhost:3000`. Чтобы тестовый бэкенд жил на другом порту, цель надо брать из переменной окружения (например, `API_TARGET`, по умолчанию 3000).
- Запускать бэкенд лучше через `start` (`tsx src/server.ts`), а не `dev`: `tsx watch` перезапускает процесс при изменении файлов и сбрасывает память посреди прогона.

Dev или preview? `vite preview` отдаёт результат `vite build` на порту 4173, а `preview.proxy` по умолчанию равен `server.proxy` ([Vite preview options](https://vite.dev/config/preview-options)). Так тестируется настоящая сборка, но перед тестами нужен `build`, который в `check` и так выполняется. Dev-сервер стартует быстрее и не требует сборки. Для учебного проекта хватит dev, preview можно оставить на потом.

## 2. Браузеры в CI

Источники: [Browsers](https://playwright.dev/docs/browsers), [CI](https://playwright.dev/docs/ci), [Installation](https://playwright.dev/docs/intro).

- Только Chromium с системными зависимостями: `playwright install --with-deps chromium`. По умолчанию headless-прогоны идут через отдельную сборку `chromium-headless-shell`. Если тесты только headless и `channel` не задан, хватит `playwright install --with-deps --only-shell`, полный Chromium тогда не скачивается.
- Браузеры по умолчанию лежат в `~/.cache/ms-playwright`, место меняет `PLAYWRIGHT_BROWSERS_PATH`.
- Про кэш документация пишет прямо: «Caching browser binaries is not recommended». Восстановление кэша занимает примерно столько же, сколько скачивание, а системные зависимости Linux закэшировать нельзя. Если кэшировать всё же решат, ключом должна быть версия Playwright.
- В CI рекомендуют `workers: 1`. Отчёт `playwright-report/` в примере для GitHub Actions выгружается артефактом.
- Поддерживаются Node 22/24/26 и Ubuntu 22.04/24.04/26.04, так что Node 26 из `mise.toml` и `ubuntu-latest` подходят.
- У `@playwright/test` 1.66.0 нет install-скриптов, а браузеры при `pnpm install` не скачиваются. Поэтому `allowBuilds` в `pnpm-workspace.yaml` не нужен, но в CI нужен отдельный шаг установки браузера.

Время. Первичного источника с цифрами нет. По опыту (не измерено в этом репозитории): скачивание headless shell плюс `--with-deps` (apt) на `ubuntu-latest` занимает порядка 20–60 с, а пара сценариев с запуском двух серверов ещё 10–30 с.

Через mise это могли бы быть такие задачи (эскиз):

```toml
[tasks."e2e:install"]
run = "pnpm --filter e2e exec playwright install --with-deps --only-shell chromium"

[tasks.e2e]
run = "pnpm --filter e2e exec playwright test"
```

Включать ли `e2e` в `check`, решать отдельно. В `check` он замедлит pre-push hook, а локально тогда нужен браузер. Альтернатива — отдельный шаг или джоба в `.github/workflows/check.yml` (не `hexlet-check.yml`). Если задача вызывается из `hk.pkl`, по правилу AGENTS.md там нужно звать `node_modules/.bin/playwright`, а не `pnpm exec`.

## 3. Время: браузер и сервер отдельно

Источники: [Clock](https://playwright.dev/docs/clock), [Emulation](https://playwright.dev/docs/emulation), [Node.js `TZ`](https://nodejs.org/api/cli.html#tz).

- `page.clock` подменяет в странице `Date`, `Temporal.Now`, таймеры, `requestAnimationFrame`, `performance` и т. п. (`setFixedTime`, `install`, `pauseAt`, `runFor`, `setSystemTime`). Процесс Fastify это не затрагивает: слоты, окно в 14 дней и отсев прошедших слотов считает сервер по своему `Date.now()`.
- `timezoneId` (например, `Europe/Moscow`) действует тоже только в браузере. Документация: «this only affects the browser timezone and locale, not the test runner timezone». Для Node есть переменная `TZ`.

Как сделать «сейчас» на сервере детерминированным:

1. Передавать часы в `buildApp()`, например `buildApp({ now: () => Date })`, и в логике слотов использовать только их. В Vitest-тестах через `app.inject()` часы просто подставляются, это стоит заложить сразу вместе с логикой слотов, независимо от Playwright.
2. В `server.ts` брать начальное время из переменной окружения (`APP_NOW=2026-06-01T06:00:00Z`). Если она не задана, используются настоящие часы. Её выставляет `webServer.env`. Время можно держать фиксированным или пусть идёт от заданной точки: при фиксированном слоты не «протухают» посреди прогона.
3. Логика слотов должна считать дни и рабочие часы явно в `Europe/Moscow` (через `Intl`/`Temporal`), а не в локальной зоне процесса. Тогда `TZ` сервера ни на что не влияет. Для надёжности тестовый бэкенд всё равно запускать с `TZ=UTC`: так ошибка «посчитал в локальной зоне» проявится и на машине разработчика в Москве.
4. В браузере выставить `page.clock.setFixedTime(тот же момент)` и `timezoneId: "Europe/Moscow"`, чтобы календарь на клиенте (выделение «сегодня», подписи дат) совпадал с сервером. Если клиент о «сегодня» не судит и только показывает данные API, хватит `timezoneId`.

Удобные точки отсчёта для сценариев: утро по Москве (06:00Z = 09:00 MSK), когда сегодня доступны все слоты; середина дня (например, 10:07Z = 13:07 MSK), когда прошедшие слоты должны пропасть, а первый доступный начинается в 13:15; переход окна через полночь MSK (21:00Z).

## 4. Сброс состояния в памяти

Источники: [Parallelism](https://playwright.dev/docs/test-parallel), [API testing](https://playwright.dev/docs/api-testing), [Global setup and teardown](https://playwright.dev/docs/test-global-setup-teardown).

- Воркеры Playwright изолируют браузерные контексты, но не сервер: один процесс Fastify с памятью общий для всех тестов. Документация предлагает уникальные данные на тест (`testInfo.testId`) или блокировки. `serial` не рекомендуется.
- Варианты, от простого к сложному:
  1. Уникальные данные. Каждый тест создаёт свой тип встречи (название с `testInfo.testId`). Но брони пересекаются между любыми типами, так что тесты всё равно делят одно расписание. Сойдёт только при `workers: 1` и с выбором разных дней.
  2. Тестовый сброс. `POST /__test/reset` очищает хранилище и, возможно, принимает новое «сейчас». Регистрируется только при `APP_TEST_RESET=1`, тест вызывает его через фикстуру `request` в `beforeEach`. Так поступают чаще всего. Чтобы он не попал в контракт, его не описывают в TypeSpec.
  3. Перезапуск сервера на каждый тест. Надёжно, но медленно, и `webServer` так не умеет.
- Подготовку данных (создание типа встречи) удобно делать через `request` с `baseURL` бэкенда, а через UI проверять только то, что проверяет сценарий. Документация описывает именно такой случай: «Prepare server side state before visiting the web application».
- Для этого `buildApp()` должен получать хранилище (или создавать его сам), а не держать его модульной переменной. Это же упрощает Vitest-тесты.

## 5. Сколько это стоит

- Зависимости: `@playwright/test` (тянет `playwright` и `playwright-core`), один пакет в workspace `e2e/` или в `frontend/`. Лучше отдельный пакет, чтобы Vitest не подхватывал `*.spec.ts`.
- Код приложения: часы и хранилище в `buildApp`, переменная окружения для времени, тестовый сброс, цель прокси из переменной окружения. Первые два пункта полезны и без Playwright.
- CI: шаг `playwright install --with-deps --only-shell chromium` плюс прогон, по оценке +30–90 с. Без кэша, как советует документация.
- Локально: один раз скачать браузер (~100–200 МБ, оценка), а каждый прогон добавляет секунды на старт двух серверов.
- Сопровождение: ещё одна конфигурация, отчёты и артефакты, а сценарии ломаются при изменениях вёрстки. Для одного-двух сквозных сценариев это терпимо. Основную проверку правил (окно, рабочие часы, пересечения, 409) дешевле держать в Vitest через `app.inject()` с подставленными часами.

## Источники

- https://playwright.dev/docs/test-webserver
- https://playwright.dev/docs/ci
- https://playwright.dev/docs/browsers
- https://playwright.dev/docs/clock
- https://playwright.dev/docs/emulation
- https://playwright.dev/docs/test-parallel
- https://playwright.dev/docs/api-testing
- https://playwright.dev/docs/test-global-setup-teardown
- https://playwright.dev/docs/intro
- https://playwright.dev/docs/release-notes
- https://vite.dev/config/preview-options
- https://nodejs.org/api/cli.html#tz
- npm registry: `@playwright/test@1.66.0` (нет `scripts`, `engines.node >=20`)
