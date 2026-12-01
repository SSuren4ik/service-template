# service-template

Шаблон микросервиса на NestJS: агентная система, доменный канон и рабочий
каркас. Форк этого репозитория сразу собирается, проходит ревью по тем же
правилам и не начинает с нуля инфраструктурные решения.

```bash
git clone <url> my-service && cd my-service
npm ci
cp .env.example .env
npm run start:dev
```

`GET /health` → `{"status":"ok",...}`, `GET /docs` — Swagger UI.

## Что внутри

| Слой | Состав |
|---|---|
| Каркас | `src/common`, `src/config`, `src/database`, `src/health`, `src/security`, `src/example` |
| Тесты | `test/` — unit и API-сюиты; Postgres-сюиты через Testcontainers |
| Инфраструктура | `Dockerfile`, `docker-compose.yml` (app + postgres + caddy), `deploy/Caddyfile`, `.env.example` |
| Агентная система | `.opencode/` (агенты, команды, скиллы, правила), `AGENTS.md`, `opencode.json`, `.orch/rules.toml` |
| Трекер задач | `issues/` — карточки, PRD, заметки по задачам, индекс спринта |
| Документация | `docs/` — продукт, стек, тестирование, API, канон, инвентарь референса |
| Решения | `.adr/` — ADR-001…011 |

Домена в шаблоне нет: `src/example/` — учебная фича, показывающая форму
(контроллер → use-case → типы). В форке она заменяется доменным срезом.

### Что не попадает в git

Под git — **код, тесты, инфраструктурные конфиги и этот `README.md`**.
Вне git (ADR-011) остаются:

| Каталог/файл | Что это |
|---|---|
| `docs/` | документация: карта, продукт, стек, тесты, API, канон, инвентарь референса |
| `issues/` | PRD, карточки задач, заметки по задачам, индекс спринта |
| `.adr/` | ADR-001…011 |
| `.opencode/`, `.orch/`, `opencode.json`, `AGENTS.md`, `PROJECT_CONTEXT.md` | агентная система |

Файлы остаются на диске и правятся локально — как в наших рабочих сервисах.
**Следствие для клона:** `git clone` этого репозитория даст только код и
`README.md`. Чтобы получить документацию, трекер и агентов:

1. скопировать их с машины, где шаблон развернут (каталоги `docs/`,
   `issues/`, `.adr/`, `.opencode/`, `.orch/` и файлы `opencode.json`,
   `AGENTS.md`, `PROJECT_CONTEXT.md`);
2. либо поставить агентную систему из форка
   `SSuren4ik/Agentic-structure` (скрипт `adapters/opencode.sh` ставит
   managed-блок, команды и скиллы), а `docs/`, `issues/`, `.adr/` и
   `PROJECT_CONTEXT.md` — написать под свой домен с нуля: в форке они и так
   переписываются.

Порядок превращения шаблона в сервис — в `docs/21_bootstrap.md` (файл лежит
на диске, не в репозитории).

## Команды

```bash
npm run build       # сборка (nest build)
npm run start:dev   # dev-сервер с watch
npm run lint        # eslint + prettier
npm run typecheck   # tsc --noEmit
npm test            # jest (unit + API; Postgres-сюиты через Testcontainers)
```

Postgres-сюиты используют контейнер `postgres:16-alpine`; если Docker
недоступен, они пропускаются с предупреждением. Чтобы задать внешнюю базу:

```bash
export TEST_DATABASE_URL=postgresql://service:service_dev_password@localhost:5432/service_test
npm test
```

## Деплой

```bash
cp .env.example .env      # заполнить секреты
docker compose up -d --build
```

Наружу опубликован только Caddy (TLS-терминация, reverse-proxy на `app:3000`);
приложение и Postgres живут только в сети compose. Секреты — в ENV, в образ
не попадают.

## Документация

| Файл | О чём |
|---|---|
| [`docs/01_index.md`](docs/01_index.md) | Карта документации. |
| [`docs/02_product_context.md`](docs/02_product_context.md) | Назначение, аудитория, границы. |
| [`docs/03_tech_stack.md`](docs/03_tech_stack.md) | Стек, версии, паттерны. |
| [`docs/04_testing.md`](docs/04_testing.md) | Стратегия и запуск тестов. |
| [`docs/05_api.md`](docs/05_api.md) | Контракт API: подпись, идемпотентность, ошибки, health. |
| [`docs/19_sharq_reference.md`](docs/19_sharq_reference.md) | Инвентарь референса: что переносится, что нет. |
| [`docs/20_conventions.md`](docs/20_conventions.md) | Нормативный канон разработки. |
| [`docs/21_bootstrap.md`](docs/21_bootstrap.md) | Как превратить шаблон в сервис. |
| [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) | Контекст проекта: решения, глоссарий, порядок работы. |
| [`AGENTS.md`](AGENTS.md) | Правила агента и проекта. |

## Правила

Правила разработки — в [`docs/20_conventions.md`](docs/20_conventions.md): слои,
ошибки, деньги, транзакции, идемпотентность, исходящие вызовы, конфиг, логи и
PII, входящая безопасность, тесты, стиль, документация. Каждое правило имеет
источник и пометку происхождения. Нарушение правила канона ревью считает
блокером.

Коротко:

- домен не знает про HTTP: сбой — `DomainError` с `code` и `httpStatus`, в
  HTTP его превращает единственный глобальный фильтр;
- деньги — десятичные строки, арифметика по фиксированной шкале (не float);
- статус операции меняется только через сервис переходов; статус + аудит +
  outbox — в одной транзакции;
- ровно один необратимый внешний вызов на операцию;
- ответ провайдера проверяется по форме на границе адаптера;
- вход защищён HMAC-SHA256 (каноническая строка v2), fail closed;
- идемпотентность: scope + ключ + хеш запроса, первый ответ сохраняется;
- логи — JSON, без PII и без тел запросов/ответов.

## Работа с агентом

В репозитории установлена агентная система OpenCode:

| Что | Где |
|---|---|
| Агенты (ревью кода, проверка задачи, проверка документации) | `.opencode/agents/` |
| Команды (`/next`, `/orch`, `/start_build`, `/check_what_done`) | `.opencode/commands/` |
| Скиллы (`grill-me`, `prd-to-issues`, `write-a-prd`) | `.opencode/skills/` |
| Правила токен-экономии | `.opencode/rules/token-efficiency.md` |
| Пайплайн проверок после коммита | `.orch/rules.toml` |

Типовой цикл: карточка задачи в `issues/` → реализация → коммит с путём
карточки в subject → пайплайн (ворота code-review → task-review → docs-check →
build → lint → typecheck → test) → заметка в `issues/notes/task-NNN.md`, карточка
в `issues/done/`.

## Лицензия

Внутренний шаблон. Перед использованием проверьте правила репозитория-источника
и агентной системы (`SSuren4ik/Agentic-structure`).
