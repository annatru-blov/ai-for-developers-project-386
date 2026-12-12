# Ошибки, даты и объединения ответов: TypeSpec → OpenAPI → hey-api

Исследование к тикету [Исследование: ошибки, даты и объединения ответов в TypeSpec → OpenAPI → hey-api](https://github.com/annatru-blov/ai-for-developers-project-386/issues/3) для карты [Карта: спецификация «Календарь звонков»](https://github.com/annatru-blov/ai-for-developers-project-386/issues/2).

Вопрос: как в TypeSpec описать ответы с ошибками (400 с ошибками полей, 404, 409 с телом), время в ISO 8601 (UTC) и объединения успешных и ошибочных ответов, чтобы `@hey-api/openapi-ts` сгенерировал удобный SDK на fetch.

## Проверенные версии

Проверено 2026-12-12, последние версии в npm:

| Пакет                   | Версия | Примечание                                                                                                         |
| ----------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `@typespec/compiler`    | 1.19.0 |                                                                                                                    |
| `@typespec/http`        | 1.19.0 |                                                                                                                    |
| `@typespec/openapi3`    | 1.19.0 |                                                                                                                    |
| `@hey-api/openapi-ts`   | 0.99.0 | peer: `typescript >=5.5.3 \|\| >=6.0.0`                                                                            |
| `@hey-api/client-fetch` | 0.13.1 | помечен в npm как deprecated: «Starting with v0.73.0, this package is bundled directly inside @hey-api/openapi-ts» |

Помимо документации, все выводы ниже проверены опытом: небольшой контракт (бронирование с ответами 201/400/404/409) скомпилирован `tsp compile` и передан в `openapi-ts`. Фрагменты ниже взяты из реально сгенерированных файлов. Тулинг в репозиторий не добавлялся: опыт проводился во временном каталоге.

## 1. Ошибки и объединения ответов в TypeSpec

Источник: [документация `@typespec/http`, раздел Status codes](https://typespec.io/docs/libraries/http/operations/) ([исходник](https://github.com/microsoft/typespec/blob/main/website/src/content/docs/docs/libraries/http/operations.md)).

- Код ответа по умолчанию: «`4xx,5xx` if response is marked with `@error`, `200` otherwise». Для непустого тела по умолчанию 200, для пустого 204.
- Код задаётся свойством с `@statusCode` и числовым литералом. Документация прямо рекомендует так строить «discriminated union of response types».
- Объединение успешного и ошибочных ответов записывается как возвращаемый тип-union: `Success | ErrorA | ErrorB`.

Рабочий пример для `POST /bookings`:

```typespec
model FieldError { field: string; message: string; }

@error model ValidationError {
  @statusCode _: 400;
  code: "validation_error";
  message: string;
  errors: FieldError[];
}
@error model NotFoundError {
  @statusCode _: 404;
  code: "not_found";
  message: string;
}
@error model SlotConflictError {
  @statusCode _: 409;
  code: "slot_conflict";
  message: string;
}

@route("/bookings")
interface Bookings {
  @post create(@body body: CreateBooking): {
    @statusCode _: 201;
    @body body: Booking;
  } | ValidationError | NotFoundError | SlotConflictError;
}
```

Что выдаёт `@typespec/openapi3` 1.19.0 (проверено):

- Каждый код ответа становится отдельной записью в `responses` (`'201'`, `'400'`, `'404'`, `'409'`) со своей схемой в `components/schemas`. Свойство с `@statusCode` в схему тела не попадает.
- Строковый литерал `code: "slot_conflict"` превращается в `type: string, enum: [slot_conflict]`. Это и есть дискриминатор, по которому фронтенд сужает тип ошибки (см. раздел 4).
- Модель с `@error`, но без `@statusCode`, становится ответом `default` («An unexpected error response»).
- Две модели с одним кодом (например, две разные ошибки 409) объединяются в `anyOf` внутри одного ответа.
- Без `@error` модель с кодом 4xx всё равно попадёт в `responses`, но `@error` — это семантика «ошибка» для эмиттеров и клиентов. Ставить его на все ошибочные модели.

Опции эмиттера ([справочник](https://typespec.io/docs/emitters/openapi3/reference/emitter/)): `openapi-versions` по умолчанию `["3.0.0"]` (допустимы `3.1.0`, `3.2.0`), `emitter-output-dir` по умолчанию `{output-dir}/@typespec/openapi3`, `file-type` по умолчанию `yaml`. Чтобы получить `openapi.yaml` в корне, как в README, нужны `output-file: openapi.yaml` и свой `emitter-output-dir` в `tspconfig.yaml`. `openapi-versions` — массив, строка вызывает ошибку схемы конфигурации.

## 2. Даты: `utcDateTime` → `format: date-time`

Источник: [документация `@typespec/http`, Encoding](https://typespec.io/docs/libraries/http/encoding/) ([исходник](https://github.com/microsoft/typespec/blob/main/website/src/content/docs/docs/libraries/http/encoding.md)).

- `utcDateTime` и `offsetDateTime` в JSON по умолчанию кодируются как `rfc3339` и выходят в OpenAPI как `type: string, format: date-time` (проверено). В заголовках по спецификации нужен `rfc7231`, но библиотека сама его не применяет. `@encode` меняет кодировку (`rfc7231`, `unixTimestamp`).
- `plainDate` выходит как `format: date`.
- `format: date-time` (RFC 3339) допускает любое смещение, не только `Z`. Требование README «ISO 8601 (UTC)» схема не проверяет: бэкенд должен сам отдавать `Date#toISOString()` (всегда `...Z`).

## 3. Как hey-api типизирует даты

Источник: [Transformers](https://heyapi.dev/openapi-ts/transformers) и JSDoc опций в `@hey-api/openapi-ts` 0.99.0 (`dist/index.d.mts`).

- По умолчанию (`@hey-api/typescript` + `@hey-api/sdk`) поле `format: date-time` типизируется как `string`. Никакого преобразования нет.
- С плагином `{ name: '@hey-api/transformers', dates: true }` и `{ name: '@hey-api/sdk', transformer: true }` типы меняются на `Date`, и генерируется `transformers.gen.ts`, который в ответе делает `data.startTime = new Date(data.startTime)`. Опция `dates` принимает `true | 'date' | 'temporal' | false` (`'temporal'` даёт `Temporal.Instant` / `Temporal.PlainDate` из `temporal-polyfill`).
- Ограничения из документации: «error responses are not transformed», «union types are not transformed», трансформируются только типы через `$ref`. Плагин добавляет runtime-код в бандл.
- Проверено: тип тела запроса тоже становится `Date` (`CreateBooking.startTime: Date`). При отправке JSON `Date` сериализуется через `toJSON()` в ISO-строку UTC, в query-параметре — через `toISOString()`.
- Ловушка: `format: date` (`plainDate`) тоже превращается в `Date`. В query `plainDate` тогда уходит как `2026-12-12T00:00:00.000Z` вместо `2026-12-12`, а в ответе `new Date("2026-12-12")` — это полночь UTC. Если включать `dates`, не использовать `plainDate` в контракте (или не включать трансформеры).

Вывод для API: в контракте использовать `utcDateTime`. Включать ли `Date` на фронтенде — решение тикета про SDK. Без трансформеров проще (строки, явный `new Date(...)` при отображении в `Europe/Moscow`), с ними удобнее, но ошибки и union-ответы остаются строками.

## 4. Как fetch-клиент hey-api отдаёт не-2xx ответы

Источник: [Fetch API client](https://heyapi.dev/openapi-ts/clients/fetch), [Migrating](https://heyapi.dev/openapi-ts/migrating) и сгенерированный код клиента (`client/client.gen.ts`, `client/types.gen.ts`) версии 0.99.0.

Для каждой операции генерируются типы по кодам:

```ts
export type BookingsCreateErrors = {
  400: ValidationError;
  404: NotFoundError;
  409: SlotConflictError;
};
export type BookingsCreateError = BookingsCreateErrors[keyof BookingsCreateErrors];
export type BookingsCreateResponses = { 201: Booking };
```

Поведение по умолчанию (`throwOnError: false`): SDK-функция не бросает исключение, а возвращает

```ts
({ data: Booking; error: undefined } | { data: undefined; error: ValidationError | NotFoundError | SlotConflictError })
  & { request?: Request; response?: Response }
```

Что важно для фронтенда:

- Тип `error` — объединение тел всех ошибок, он **не связан** с `response.status`. Проверка `response.status === 409` тип не сужает. Сужает его дискриминатор в теле: `if (error.code === "slot_conflict")`. Поэтому у каждой ошибочной модели должно быть поле-литерал `code`.
- Тело ошибки парсится как JSON (если не парсится — остаётся текстом) и через трансформеры не проходит.
- Сетевая ошибка (fetch отклонён) тоже попадает в `error` с тем же статическим типом, но с `response === undefined`. Сначала проверять `response`, потом `error.code`.
- `throwOnError: true` (в `createClient`/`client.setConfig` или в вызове) бросает разобранное тело ошибки (не экземпляр `Error`), а результат типизирован как `{ data, request, response }`. В `catch` значение имеет тип `unknown`, типизацию ошибок по операции теряем. Для различения 400 и 409 удобнее режим по умолчанию.
- В 0.97.0 исправлено: `throwOnError: false` раньше в некоторых случаях всё равно бросал.

Пример:

```ts
const { data, error, response } = await bookingsCreate({ body });
if (!response) {
  /* сеть */
} else if (error?.code === "slot_conflict") {
  /* 409: слот занят, выбрать другое время */
} else if (error?.code === "validation_error") {
  /* 400: error.errors — ошибки по полям */
}
```

## 5. Какой пакет клиента ставить

- Отдельный `@hey-api/client-fetch` больше не нужен: начиная с 0.73.0 «all Hey API clients are bundled by default and don't require installing any additional dependencies» ([Migrating](https://heyapi.dev/openapi-ts/migrating)), а в npm пакет помечен как deprecated.
- Fetch — клиент по умолчанию: «This step is optional because Fetch is the default client» ([Fetch API client](https://heyapi.dev/openapi-ts/clients/fetch)). Указать `'@hey-api/client-fetch'` в `plugins` можно для явности. Проверено: и без него генерируется `client/` с fetch-клиентом прямо в выходном каталоге, без runtime-зависимостей.
- Устанавливается только `@hey-api/openapi-ts` (как devDependency, генератор).

## 6. Неожиданное: TypeScript 7

Проект закрепил `typescript ~7.0.2`, а `@hey-api/openapi-ts` 0.99.0 объявляет peer `typescript >=5.5.3 || >=6.0.0` и строит код через JS API компилятора TypeScript. С TypeScript 7.0.2 генератор падает при запуске:

```
TypeError: Cannot read properties of undefined (reading 'AnyKeyword')
```

С `typescript@6.0.3` рядом генерация проходит. Тикету про генерацию SDK нужно решить, как дать генератору TypeScript 6, не трогая `tsc` проекта: например, отдельный пакет воркспейса для генерации со своим `typescript@6`, или переопределение зависимости только для `@hey-api/openapi-ts` в `pnpm-workspace.yaml`. Сгенерированный код при этом компилируется проектным `tsc` 7 (это стоит подтвердить в тикете про SDK). TypeSpec компилятор TypeScript не использует, его это не касается.

## 7. Рекомендации для тикета про API

1. Все ошибки — модели с `@error`, `@statusCode` литералом и общим набором полей `code` (строковый литерал, уникальный на ошибку) и `message`. У 400 добавить `errors: FieldError[]` (`field`, `message`).
2. Операции возвращают union: `{ @statusCode _: 201; @body body: Booking } | ValidationError | NotFoundError | SlotConflictError`. Не перечислять ошибки, которых операция не отдаёт: список кодов попадает в типы SDK.
3. Время — только `utcDateTime`; бэкенд отдаёт `toISOString()`. Избегать `plainDate`, если на фронтенде включены `Date`-трансформеры.
4. Фронтенд различает 409 и 400 по `error.code`, а не по `response.status`. Режим по умолчанию `throwOnError: false`.
5. Встроенная валидация Fastify по умолчанию отвечает 400 со своим телом. Чтобы 400 совпадал с `ValidationError` из контракта, бэкенду понадобится свой обработчик ошибок валидации (вопрос для тикета про бэкенд, здесь не исследовался).
