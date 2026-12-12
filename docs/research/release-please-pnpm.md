# release-please для pnpm-монорепозитория

Исследование к тикету [Исследование: release-please для pnpm-монорепозитория](https://github.com/annatru-blov/ai-for-developers-project-386/issues/4). Проверено 2026-12-12.

Проверенные версии:

- `googleapis/release-please` [v17.12.0](https://github.com/googleapis/release-please/releases/tag/v17.12.0) (2026-12-03);
- `googleapis/release-please-action` [v5.0.2](https://github.com/googleapis/release-please-action/releases/tag/v5.0.2) (2026-12-09), внутри release-please 17.12.0.

Источники: [docs/manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md), [README release-please](https://github.com/googleapis/release-please/blob/main/README.md), [schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json), исходники `src/` того же репозитория, [README](https://github.com/googleapis/release-please-action/blob/main/README.md) и [action.yml](https://github.com/googleapis/release-please-action/blob/main/action.yml) action, [документация GitHub о запуске workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).

## Короткий ответ

- **Один релиз на репозиторий.** Пакет `"."`, тип `node`, теги `v0.x.y`, один `CHANGELOG.md` в корне. `backend/` и `frontend/` приватные, ничего не публикуют и не зависят друг от друга, поэтому релизы по пакетам и плагин `node-workspace` ничего не дают.
- **Workflow:** отдельный файл `.github/workflows/release-please.yml`, запускается на `push` в `main`, `googleapis/release-please-action@v5`. Права: `contents: write`, `pull-requests: write`, `issues: write`. В настройках репозитория нужно включить «Allow GitHub Actions to create and approve pull requests». Сейчас эта настройка выключена.
- **Хватит `GITHUB_TOKEN`, PAT не нужен.** `check.yml` (у него есть триггер `pull_request`) запустится на release PR после нажатия «Approve workflows to run».
- **Блокер, найден проверкой:** Biome форматирует Markdown, и сгенерированный `CHANGELOG.md` не проходит `biome check .`. Без исключения `**/CHANGELOG.md` в `biome.json` после первого release PR упадут `mise run check`, CI и pre-push.
- **`hexlet-check.yml` менять не нужно:** события, созданные через `GITHUB_TOKEN`, его не запускают.

## 1. Manifest-конфиг: один релиз или по пакету

release-please настраивается двумя файлами в корне: `release-please-config.json` (настройки) и `.release-please-manifest.json` (последние выпущенные версии). Ключи `packages` задают пути пакетов. Если тип не указан, используется `node` ([manifest-releaser.md, Configfile](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#configfile)).

### Как коммиты попадают в пакет

Коммиты распределяются по **изменённым файлам, а не по scope**. `CommitSplit` относит коммит к пакету, если коммит меняет файл под путём этого пакета. Файлы в корне репозитория пропускаются, коммиты вне путей пакетов игнорируются ([src/util/commit-split.ts](https://github.com/googleapis/release-please/blob/main/src/util/commit-split.ts)). Особый путь `"."` получает все коммиты ([manifest-releaser.md, Releasing Root Path](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#releasing-root-path-of-library-)).

Следствие для этого репозитория: если завести пакеты `backend` и `frontend`, изменения в планируемом `spec/` (TypeSpec, OpenAPI), `docs/`, `mise.toml` и `.github/` не попадут ни в один релиз. Коммит `feat(frontend):`, который меняет только `backend/`, попадёт в релиз backend.

### Вариант A (рекомендуется): один корневой релиз

```json
{
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "release-type": "node",
  "include-component-in-tag": false,
  "bump-minor-pre-major": true,
  "packages": {
    ".": {
      "extra-files": [
        { "type": "json", "path": "backend/package.json", "jsonpath": "$.version" },
        { "type": "json", "path": "frontend/package.json", "jsonpath": "$.version" }
      ]
    }
  }
}
```

`.release-please-manifest.json`:

```json
{ ".": "0.0.0" }
```

- Тип `node` обновляет `version` в корневом `package.json` и ведёт `CHANGELOG.md` ([src/strategies/node.ts](https://github.com/googleapis/release-please/blob/main/src/strategies/node.ts)). Сейчас у корневого `package.json` (`call-calendar`) поля `version` нет, его добавит первый release PR.
- `include-component-in-tag: false` даёт теги `v0.1.0` вместо `call-calendar-v0.1.0`. По умолчанию имя компонента входит в тег ([manifest-releaser.md, Subsequent Versions](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#subsequent-versions); `include-component-in-tag` в [schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json)).
- `extra-files` нужен, если требуется синхронно поднимать `version` в `backend/` и `frontend/` (сейчас там `0.0.0`). Это необязательно.

### Вариант B: релиз по пакету

`"packages": { "backend": {}, "frontend": {} }`. Получатся теги `backend-v0.1.0` и `frontend-v0.1.0`, по `CHANGELOG.md` в каждой папке и один общий release PR. Отдельные PR включаются через `separate-pull-requests: true` ([manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#configfile)). Минус: см. «Как коммиты попадают в пакет». Смысл появляется, только если пакеты деплоят по отдельности.

### Плагин `node-workspace` и pnpm

- Плагин строит граф зависимостей между **пакетами из `release-please-config.json`**, а не из `pnpm-workspace.yaml`. Он обновляет версии локальных зависимостей и делает patch-bump зависимым пакетам ([manifest-releaser.md, node-workspace](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#node-workspace)).
- Протокол `workspace:` поддерживается. Раньше плагин падал на нём ([issue 1587](https://github.com/googleapis/release-please/issues/1587)), поддержку добавили в [PR 2058](https://github.com/googleapis/release-please/pull/2058), а замену `workspace:*` конкретной версией исправляли после [issue 2173](https://github.com/googleapis/release-please/issues/2173). В коде есть отдельная ветка для `workspace:` ([src/plugins/node-workspace.ts](https://github.com/googleapis/release-please/blob/main/src/plugins/node-workspace.ts)).
- **`pnpm-lock.yaml` release-please не обновляет.** Стратегия `node` и плагин знают только `package-lock.json` и `npm-shrinkwrap.json` ([src/strategies/node.ts](https://github.com/googleapis/release-please/blob/main/src/strategies/node.ts), [src/plugins/node-workspace.ts](https://github.com/googleapis/release-please/blob/main/src/plugins/node-workspace.ts)). Здесь это не мешает: `pnpm-lock.yaml` не хранит собственные версии пакетов воркспейса, поэтому смена `version` не ломает `pnpm install --frozen-lockfile` в `check.yml`. Проблема появится, только если пакеты начнут ссылаться друг на друга с диапазоном версий.
- Для этого репозитория плагин не нужен: `backend` и `frontend` друг от друга не зависят. Если SDK вынесут в отдельный пакет воркспейса со ссылкой `workspace:*`, достаточно варианта A: релиз общий, а `workspace:*` указывает на локальный пакет без версии.

### Приватные пакеты

`"private": true` release-please не читает: в стратегии `node` нет проверки этого поля ([src/strategies/node.ts](https://github.com/googleapis/release-please/blob/main/src/strategies/node.ts)). release-please ничего не публикует в npm, он только делает release PR, тег и GitHub Release. Публикацию добавляют отдельным шагом по выходу `release_created` ([README action, Outputs](https://github.com/googleapis/release-please-action/blob/main/README.md#outputs)). Приватность пакетов настройке не мешает.

## 2. Workflow GitHub Actions

```yaml
name: release-please

on:
  push:
    branches: [main]

permissions:
  contents: write
  issues: write
  pull-requests: write

jobs:
  release-please:
    runs-on: ubuntu-latest
    steps:
      - uses: googleapis/release-please-action@v5
        with:
          config-file: release-please-config.json
          manifest-file: .release-please-manifest.json
```

- **Версия action.** Актуальная мажорная версия `v5`. [v5.0.0](https://github.com/googleapis/release-please-action/releases/tag/v5.0.0) (2026-04-22) перевела action на `node24`, других breaking changes нет. README action всё ещё показывает `@v4` в примерах: это устаревший текст, а не рекомендация.
- **Входы.** Без `release-type` action читает manifest-конфиг. `config-file` и `manifest-file` по умолчанию совпадают с путями выше, их можно не указывать. `token` по умолчанию равен `github.token` ([action.yml](https://github.com/googleapis/release-please-action/blob/main/action.yml)).
- **Права.** Нужны `contents: write`, `issues: write` (метки `autorelease: pending` и `autorelease: tagged`) и `pull-requests: write`. Кроме того, нужна настройка «Allow GitHub Actions to create and approve pull requests» в Settings → Actions → General ([README action, Workflow Permissions](https://github.com/googleapis/release-please-action/blob/main/README.md#workflow-permissions)). **Сейчас в репозитории она выключена:** `GET /repos/.../actions/permissions/workflow` возвращает `"can_approve_pull_request_reviews": false`, `"default_workflow_permissions": "read"`. Блок `permissions` в workflow поднимает права, но саму настройку нужно включить вручную.

### Ограничение `GITHUB_TOKEN` и обходные пути

README action предупреждает, что тег и release PR, созданные через `GITHUB_TOKEN`, не запускают другие workflow ([README action, Other Actions on Release Please PRs](https://github.com/googleapis/release-please-action/blob/main/README.md#other-actions-on-release-please-prs)). Документация GitHub теперь уточняет это правило ([Trigger a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)):

- `pull_request` с типами `opened`, `synchronize`, `reopened` от `GITHUB_TOKEN` **создаёт запуски в состоянии approval-required**. Пользователь с правом записи запускает их кнопкой «Approve workflows to run» в PR.
- `push` (ветка release PR, тег релиза) от `GITHUB_TOKEN` workflow **не запускает**. Исключения: `workflow_dispatch` и `repository_dispatch`.

Для этого репозитория:

- `check.yml` (`pull_request`) пойдёт на release PR после одного клика «Approve». Этого достаточно, PAT не нужен.
- Обходные пути, если нужен автоматический запуск без клика: fine-grained PAT в секрете (вход `token`) или токен GitHub App через `actions/create-github-app-token`. Оба варианта GitHub называет штатными ([там же](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)). С PAT push в ветку release PR запустит `check.yml` дважды (`push: branches: ["**"]` и `pull_request`), а push тега запустит `hexlet-check.yml` (`tags: '**'`).

## 3. Conventional Commits, scope и hk

- Релизные единицы: `feat` (minor), `fix` (patch) и `deps`. `!` или футер `BREAKING CHANGE` дают major. `chore`, `build`, `docs`, `ci`, `test` и подобные релиз не создают ([README release-please](https://github.com/googleapis/release-please/blob/main/README.md#release-please-bot-does-not-create-a-release-pr-why)). Значит, release PR появится только после первого `feat:` или `fix:` после бутстрапа. В этом и состоит «включить после первой функции».
- Scope (`feat(frontend):`) только попадает в changelog как `**frontend:**`. На выбор пакета он не влияет, см. раздел 1.
- До 1.0.0: с `bump-minor-pre-major: true` breaking change поднимает minor, а не major. `bump-patch-for-minor-pre-major` делает `feat` patch-изменением ([manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#configfile)).
- `Release-As: x.y.z` в теле коммита задаёт версию вручную ([README](https://github.com/googleapis/release-please/blob/main/README.md)).
- Авторы рекомендуют squash-merge ([README, Linear git commit history](https://github.com/googleapis/release-please/blob/main/README.md#linear-git-commit-history-use-squash-merge)). Хук hk `commit-msg` проверяет только локальные коммиты. При squash-merge в интерфейсе GitHub сообщением коммита становится заголовок PR, и hk его не видит, поэтому заголовки PR тоже должны следовать Conventional Commits. Сейчас в репозитории разрешены все три способа слияния.
- Свои коммиты release-please делает через API. Хуки hk на них не срабатывают, а их сообщения и так конвенциональные: `chore: release main` по умолчанию в `group-pull-request-title-pattern` ([manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#configfile)).

### Конфликт с Biome (проверено)

Biome в этом репозитории форматирует `*.md` (`biome.json`, `files.includes: ["**", ...]`). Фрагмент в формате настоящего changelog release-please (пустые строки подряд перед `###`, маркеры списка `*`, как в [CHANGELOG release-please-action](https://github.com/googleapis/release-please-action/blob/main/CHANGELOG.md)) прогнан через `node_modules/.bin/biome check` с конфигом репозитория (Biome 2.6.10). Результат: `CHANGELOG.md format ... Found 1 error`. Biome хочет убрать двойные пустые строки и заменить `*` на `-`. `.release-please-manifest.json` проверку прошёл.

Что нужно сделать при включении: добавить `"!**/CHANGELOG.md"` в `files.includes` файла `biome.json`, как уже сделано для `pnpm-lock.yaml`. CHANGELOG генерируется, а правило репозитория запрещает править сгенерированный код руками. Иначе после слияния первого release PR упадут `mise run check` в CI и pre-push хук.

## 4. Бутстрап в репозитории с историей

- **Начальная версия.** Если в манифесте нет версии и релиз не найден, берётся `initialReleaseVersion()`, по умолчанию `1.0.0`. Стратегия `node` его не переопределяет ([src/strategies/base.ts](https://github.com/googleapis/release-please/blob/main/src/strategies/base.ts), [src/strategies/node.ts](https://github.com/googleapis/release-please/blob/main/src/strategies/node.ts)). **Документация говорит обратное** («currently 0.1.0 for "node"», [manifest-releaser.md, Bootstrap manually](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#bootstrap-manually)), она устарела. Версию надо задать явно: записать `{".": "0.0.0"}` в манифест (первый `feat` даст `0.1.0`, `fix` даст `0.0.1`) или указать `"initial-version": "0.1.0"` в конфиге ([schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json)).
- **Начальный коммит.** `bootstrap-sha` (полный SHA, только на верхнем уровне конфига) ограничивает сбор коммитов, граница исключающая. После слияния первого release PR ключ игнорируется, его можно удалить ([manifest-releaser.md, Starting commit](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#starting-commit)). Если ключа нет, release-please соберёт всю историю (сейчас 17 коммитов). Неконвенциональные ранние коммиты (`Add README.md`, `Add hexlet-check.yml`) не разбираются и в changelog не попадут, а все прошлые `feat:` попадут. Хотите, чтобы первый changelog начинался с «первой функции»: поставьте `bootstrap-sha` на коммит прямо перед ней.
- **Манифест** должен существовать на вершине целевой ветки, хотя бы `{}`. Руками его правят только при бутстрапе ([manifest-releaser.md, Manifest](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#manifest)).
- Альтернатива ручной настройке: `release-please bootstrap --release-type=node ...` из CLI открывает PR с обоими файлами ([manifest-releaser.md, Bootstrap with CLI](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#bootstrap-with-cli)). Ручная настройка проще и проходит через hk.

## 5. Взаимодействие с `hexlet-check.yml`

`hexlet-check.yml` запускается на `push` в любую ветку и любой тег. release-please живёт в отдельном файле и `hexlet-check.yml` не трогает. С `GITHUB_TOKEN`:

- push в ветку release PR (`release-please--branches--main`) и push тега `v0.1.0` hexlet-check **не запускают**: push от `GITHUB_TOKEN` запусков не создаёт;
- слияние release PR человеком — обычный push в `main`, после него запускаются hexlet-check, `check.yml` и сам release-please (он создаст тег и GitHub Release).

С PAT или токеном GitHub App hexlet-check добавочно запустится на ветке release PR и на теге. Это безвредно, просто лишние прогоны. В обоих случаях `hexlet-check.yml` менять не нужно.

## Что сделать при включении (чеклист)

1. Включить в Settings → Actions → General «Allow GitHub Actions to create and approve pull requests».
2. Добавить `release-please-config.json`, `.release-please-manifest.json` (`{".": "0.0.0"}`) и `.github/workflows/release-please.yml` (вариант A, раздел 2). При желании указать `bootstrap-sha`.
3. Добавить `"!**/CHANGELOG.md"` в `biome.json`.
4. Договориться о squash-merge с конвенциональными заголовками PR (или оставить только squash в настройках).
5. После первого `feat:` или `fix:` в `main` появится release PR. Запустить на нём `check.yml` кнопкой «Approve workflows to run», затем влить PR.
