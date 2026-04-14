# Video CDN Platform

Платформа видеохостинга с каталогом, личным кабинетом, админкой, iframe-плеером, импортом метаданных, сериалами/сезонами/озвучками, compat API в стиле Kodik и Docker-инфраструктурой для локального запуска и дальнейшего деплоя.

## Что умеет проект

- витрина, кабинет пользователя и админка на `Next.js`
- API и worker на `NestJS`
- iframe-плеер с `HLS`, качествами, сериями, озвучками, preroll и кастомизацией
- загрузка фильмов и сериалов, в том числе массовый импорт и `watch folder`
- метаданные из `KinoPoisk`, `Shikimori`, `OMDb/IMDb`, `WorldArt`, `MDL`
- роли, права, аудит, compat API и аналитика
- локальная инфраструктура через `Docker Compose`

## Стек

- `apps/api` — NestJS API, Prisma, worker, FFmpeg pipeline
- `apps/web` — Next.js витрина, кабинет, админка
- `apps/player` — Vite iframe-плеер
- `PostgreSQL` — база данных
- `Redis` — очереди и фоновые задачи
- `MinIO` — S3-совместимое хранилище
- `Nginx` — единая точка входа
- `Prometheus + Grafana` — метрики
- `Mailpit` — локальная почта

## Структура проекта

```text
apps/
  api/         backend API, prisma, worker
  web/         витрина, кабинет, админка
  player/      iframe player
infra/
  nginx/       reverse proxy
  prometheus/  scrape config
  grafana/     provisioning
docs/
  index.md
  architecture.md
  api-overview.md
  deploy.md
  faq.md
  getting-started-linux.md
  cloudflare.md
  production-multiserver.md
  imports.md
  metadata-providers.md
  player-customization.md
  performance.md
  security.md
  troubleshooting.md
  kodik-compat.postman_collection.json
scripts/
  bootstrap.ps1
  dev.ps1
  player-loadtest.js
```

## Быстрый старт

Если ты уже умеешь работать с Docker и Node.js:

```powershell
Copy-Item .env.example .env
npm install
docker compose up -d postgres redis minio createbuckets mailpit
npm run prisma:generate --workspace @videocdn/api
npm run prisma:migrate --workspace @videocdn/api -- --name init
npm run prisma:seed --workspace @videocdn/api
docker compose up -d --build api worker web player nginx prometheus grafana
```

Если ты вообще первый раз открыл Linux-консоль, начни отсюда:

- [Подробный гайд запуска для новичков на Linux](./docs/getting-started-linux.md)
- [Production на нескольких серверах](./docs/production-multiserver.md)

## Основные адреса после запуска

- сайт через `nginx`: `http://localhost/`
- web напрямую: `http://localhost:3000`
- API напрямую: `http://localhost:4000`
- Swagger: `http://localhost/api/docs`
- iframe player: `http://localhost/embed/<publicId>`
- MinIO Console: `http://localhost/minio/`
- pgAdmin в multi-server production: `http://DB_PRIVATE_IP:5050`
- Mailpit: `http://localhost/mailpit/`
- Prometheus: `http://localhost/prometheus/`
- Grafana: `http://localhost/grafana/`

## Тестовые аккаунты

- `owner@videocdn.local` / `ChangeMe123!` — `SUPER_ADMIN`
- `admin@videocdn.local` / `ChangeMe123!` — `ADMIN`
- `uploader@videocdn.local` / `ChangeMe123!` — `UPLOADER`
- `viewer@videocdn.local` / `ChangeMe123!` — `USER`

## Основные сценарии

### Загрузка видео

1. Войди в `http://localhost/login`
2. Открой `Админка -> Видео` или `Кабинет`
3. Выбери файл `mp4 / mkv / mov / webm`
4. При желании укажи внешние ID
5. Нажми кнопку импорта метаданных
6. Запусти загрузку
7. Дождись обработки `MP4/HLS`

### Сериалы

1. Сначала создай сериал
2. Затем загружай серии по сезонам
3. Для одной серии можно добавить несколько озвучек
4. Для большого объёма используй `Массовый импорт` или `watch folder`

### Массовый импорт

Поддерживается:

- импорт из `JSON`
- импорт из `CSV`
- автосканирование `watch folder`
- автопубликация после обработки
- импорт постеров и субтитров

## Compat API в стиле Kodik

В проекте есть отдельный совместимый слой:

- `GET /compat/kodik/categories`
- `GET /compat/kodik/list`
- `GET /compat/kodik/search`
- `GET /compat/kodik/search-by-id`
- `GET /compat/kodik/details/:id`
- `GET /compat/kodik/players/:id`
- `GET /compat/kodik/player/:id`
- `GET /compat/kodik/translations/:id`
- `GET /compat/kodik/episodes/:id`
- `GET /compat/kodik/list/updates`

Важно:

- без `token` compat API ничего не отдаёт
- с `token` результаты ограничиваются контентом владельца API-ключа

Готовая коллекция:

- [Postman collection](./docs/kodik-compat.postman_collection.json)

## Полезные документы

- [Оглавление всей документации](./docs/index.md)
- [Гайд запуска для новичков на Linux](./docs/getting-started-linux.md)
- [Гайд по деплою и production-настройке](./docs/deploy.md)
- [Архитектура проекта](./docs/architecture.md)
- [Обзор API](./docs/api-overview.md)
- [Как использовать Cloudflare с проектом](./docs/cloudflare.md)
- [Импорт фильмов, сериалов и watch folder](./docs/imports.md)
- [Провайдеры метаданных и внешние ID](./docs/metadata-providers.md)
- [Кастомизация iframe-плеера](./docs/player-customization.md)
- [Performance и масштабирование](./docs/performance.md)
- [Security и безопасная эксплуатация](./docs/security.md)
- [FAQ](./docs/faq.md)
- [Troubleshooting и типовые проблемы](./docs/troubleshooting.md)

## Метаданные и внешние API

Поддерживаются:

- `KinoPoisk`
- `Shikimori`
- `OMDb / IMDb`
- `WorldArt`
- `MDL`

Проект умеет:

- подтягивать описание, жанры, страны, тип, статус релиза, возрастной рейтинг
- сохранять постер из metadata API
- автоматически добирать внешние ID из других источников

Все ключи и URL настраиваются в `.env`.

## Переменные окружения

Основой служит файл `.env.example`.

Для настоящего production используй:

- [.env.production.example](./.env.production.example)

Самые важные блоки:

- домены и порты
- PostgreSQL и Redis
- S3 / MinIO
- JWT secrets
- видео pipeline (`FFmpeg`, GPU/CPU, HLS, storage profile)
- внешние metadata API
- watch folder
- seed-пользователи

## Важная заметка про GPU

В `docker-compose.yml` worker сейчас настроен под `NVIDIA GPU`.

Если у тебя нет `NVIDIA`:

1. в `.env` поставь:

```env
VIDEO_TRANSCODE_ACCEL=cpu
```

2. в `docker-compose.yml` временно убери у сервиса `worker`:

- `gpus: all`
- `NVIDIA_VISIBLE_DEVICES`
- `NVIDIA_DRIVER_CAPABILITIES`

Иначе worker может не стартовать на машине без GPU passthrough.

## Проверка работоспособности

После запуска проверь:

- `http://localhost/`
- `http://localhost/api/docs`
- `http://localhost/health`
- `http://localhost/embed/70394cf6-6d48-4a80-b260-d2a0d4bed6cc`

## Тесты и сборка

```powershell
npm run build
npm run test
```

Отдельно:

- `npm run build --workspace @videocdn/api`
- `npm run build --workspace @videocdn/web`
- `npm run build --workspace @videocdn/player`

## Для production

Не используй локальные demo-настройки как есть. Перед реальным деплоем обязательно:

- замени все секреты
- замени MinIO на реальное S3-совместимое хранилище
- настрой TLS
- закрой прямой доступ к внутренним портам
- вынеси media delivery отдельно от admin/API-path

Подробно:

- [Production deploy guide](./docs/deploy.md)
- [Production на нескольких серверах](./docs/production-multiserver.md)

Рекомендованная production-топология под большой онлайн:

- `app.example.com` — сайт и админка
- `api.example.com` — backend API и compat API
- `player.example.com` — iframe player
- `media.example.com` — постеры, timeline, MP4 и HLS

Даже если сначала все hostname смотрят в один `nginx`, такой split сильно упрощает кэширование, Cloudflare rules и дальнейшее масштабирование к `10000+` одновременных просмотров.

## Подготовка к GitHub

Перед публикацией репозитория проверь:

- в репозитории нет `.env`, `.env.*`, `.codex-tmp`, SSH-ключей и архивов деплоя
- в репозитории нет `node_modules`, `dist`, `.next`, `coverage`
- реальные API keys не лежат в `.env.example`
- production-секреты заменены на `replace_me_*` / `replace_with_*`
- для production используется `.env.production.example` или `deploy/proxmox/.env.*.example` как шаблон, а не локальный `.env`

## Production hardening, который уже добавлен

В проекте уже есть production-aware поведение:

- stricter CORS через `CORS_ALLOWED_ORIGINS`
- `trust proxy` и secure cookie env-настройки
- Swagger можно отключить через `SWAGGER_ENABLED=false`
- public registration можно отключить через `AUTH_ALLOW_PUBLIC_REGISTRATION=false`
- auth routes отдельно throttled
- `cookie-first` auth flow для `web`
- отдельный [docker-compose.prod.yml](./docker-compose.prod.yml), чтобы не публиковать внутренние сервисы наружу
- стабильные `asset`-токены для лучшего cache hit ratio на media
- `MEDIA_PUBLIC_URL` для отдельного media-host/path
- `nginx proxy_cache` для `player-assets` и HLS playlists
