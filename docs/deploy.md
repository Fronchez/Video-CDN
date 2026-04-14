# Production Deploy Guide

Этот документ про реальный серверный деплой, а не про первый локальный запуск. Если ты только знакомишься с проектом, сначала открой [гайд для новичков](./getting-started-linux.md).

Для подробной схемы на нескольких серверах с разделением `edge`, `worker` и `DB/storage` смотри [Production на нескольких серверах](./production-multiserver.md).

## Когда читать этот документ

Открывай его, если:

- проект уже работает локально
- нужно развернуть его на VPS или сервере
- ты хочешь подготовить production-конфигурацию

## Что деплоится

Проект состоит из нескольких сервисов:

- `api` — NestJS backend
- `worker` — обработка видео и фоновые задачи
- `web` — витрина, кабинет, админка
- `player` — iframe player
- `postgres` — база
- `redis` — очереди
- `object storage` — origin/media storage
- `nginx` — внешний вход

## Рекомендуемая production-схема

Минимально нормальная схема:

- `Cloudflare` или другой edge/proxy спереди
- `nginx` как entrypoint
- `web`, `player`, `api` внутри приватной сети
- `PostgreSQL` отдельно
- `Redis` отдельно
- `S3-compatible storage` вместо локального MinIO
- `worker` на отдельных узлах или хотя бы отдельным сервисом

Логика маршрутов:

- `https://app.example.com/` -> `web`
- `https://api.example.com/` -> `api`
- `https://player.example.com/embed/...` -> `player`
- `https://media.example.com/player-assets/...` -> media/assets
- `https://media.example.com/player/.../hls/...` -> HLS manifests
- `/health` -> liveness
- `/health/metrics` -> prometheus metrics

Такой split лучше локализует нагрузку:

- `web` отвечает за UI
- `api` отвечает за auth, catalog, admin и player config
- `player` отвечает только за iframe app
- `media` отвечает за постеры, timeline, mp4 и HLS

Даже если на первом этапе все четыре hostname смотрят в один и тот же `nginx`, уже полезно разделить их логически и зафиксировать в env.

## Что заменить перед production

Обязательно замени:

- все `JWT_*` секреты
- `COOKIE_SECRET`
- дефолтные пароли
- `minioadmin/minioadmin`
- demo SMTP
- локальные домены `localhost`

Не оставляй локальные значения из `.env.example` в production без проверки.

Для production удобнее начинать не с общего локального шаблона, а с отдельного файла:

- [`.env.production.example`](../.env.production.example)

## Production checklist

### 1. Секреты

Сгенерируй новые значения для:

- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_EMBED_SECRET`
- `JWT_PLAYBACK_SECRET`
- `COOKIE_SECRET`

### 2. База данных

Используй:

- managed PostgreSQL
- или отдельный защищённый PostgreSQL server

Нужны:

- backup policy
- отдельный пользователь
- доступ только из внутренней сети

### 3. Redis

Используй:

- managed Redis
- или отдельный Redis в приватной сети

### 4. Хранилище

Для production лучше:

- `AWS S3`
- `Cloudflare R2`
- `Backblaze B2 S3`
- `Hetzner Object Storage`
- другой S3-compatible storage

MinIO хорош для локалки, но не как универсальный production-совет по умолчанию.

### 5. HTTPS

Нужен TLS:

- через Cloudflare + origin cert
- или через reverse proxy / load balancer

### 6. Worker

Worker должен жить отдельно от web-трафика.

Почему:

- обработка видео тяжёлая
- FFmpeg нагружает CPU/GPU
- нельзя мешать её с фронтом и API

### 7. Мониторинг

Оставь:

- `/health`
- `/health/metrics`
- `Prometheus`
- `Grafana`

И заведи alerting хотя бы на:

- падение `api`
- падение `worker`
- падение `postgres`
- заполнение storage

## Рекомендуемые переменные окружения

Типичные production-изменения:

```env
NODE_ENV=production
APP_DOMAIN=example.com
NEXT_PUBLIC_API_URL=https://example.com/api
NEXT_INTERNAL_API_URL=http://api:4000
VITE_API_URL=https://example.com/api

DATABASE_URL=postgresql://...
REDIS_URL=redis://...

S3_ENDPOINT=https://...
S3_PUBLIC_ENDPOINT=https://media.example.com
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_BUCKET_ORIGIN=...
S3_BUCKET_PUBLIC=...
API_PUBLIC_URL=https://example.com/api
WEB_PUBLIC_URL=https://example.com
PLAYER_PUBLIC_URL=https://example.com
MEDIA_PUBLIC_URL=https://media.example.com
COOKIE_DOMAIN=.example.com
COOKIE_SECURE=true
COOKIE_SAME_SITE=lax
TRUST_PROXY=true
SWAGGER_ENABLED=false
AUTH_ALLOW_PUBLIC_REGISTRATION=false
AUTH_EXPOSE_TOKENS_IN_RESPONSE=false
CORS_ALLOWED_ORIGINS=https://example.com,https://www.example.com
PLAYER_ASSET_TOKEN_TTL_SECONDS=600
```

### Что означают публичные URL

- `API_PUBLIC_URL` — публичный URL backend API
- `WEB_PUBLIC_URL` — публичный URL основного сайта
- `PLAYER_PUBLIC_URL` — публичный URL iframe player
- `MEDIA_PUBLIC_URL` — публичный URL для media assets

Для большого онлайна лучше выделять media в отдельный hostname, а не оставлять его внутри общего `api` домена.

Рекомендованный набор DNS:

- `app.example.com` -> `nginx`
- `api.example.com` -> `nginx`
- `player.example.com` -> `nginx`
- `media.example.com` -> `nginx` или отдельный edge/media ingress

На раннем production-этапе они могут указывать на один и тот же IP. Потом `media` можно вынести отдельно без перелома приложения.

## Production compose override

В репозитории есть отдельный файл:

- [docker-compose.prod.yml](../docker-compose.prod.yml)

Его смысл:

- не публиковать наружу `api/web/player/db/redis/minio`
- оставить внешний вход через `nginx`
- спрятать служебные панели за отдельный профиль

Типичный запуск:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Если нужны служебные панели:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile ops up -d
```

### Что делает production override

- не публикует наружу `api`, `web`, `player`, `postgres`, `redis`, `minio`
- оставляет внешний вход через `nginx`
- прячет `grafana`, `prometheus`, `mailpit` за profile `ops`

## GPU и worker

Если у тебя есть `NVIDIA` и нужен аппаратный transcoding:

- оставляешь `VIDEO_TRANSCODE_ACCEL=nvidia`
- настраиваешь Docker + NVIDIA runtime

Если GPU нет:

- ставишь `VIDEO_TRANSCODE_ACCEL=cpu`
- убираешь GPU-специфичные поля из `worker`

## Как деплоить через Docker Compose

Базовый порядок:

1. подготовить `.env`
2. поднять базовые сервисы
3. применить Prisma миграции
4. при необходимости выполнить seed
5. поднять `api`, `worker`, `web`, `player`, `nginx`

Пример:

```bash
docker compose up -d postgres redis minio createbuckets
docker compose up -d --build api worker web player nginx prometheus grafana
```

## Prisma в production

Для production используй:

```bash
npm run prisma:generate --workspace @videocdn/api
npm run prisma:migrate --workspace @videocdn/api -- --name production
```

Если разворачиваешь внутри контейнера, можно запускать миграции внутри `api` container.

## Роли и доступ

Перед production проверь:

- кто имеет `SUPER_ADMIN`
- кто имеет `ADMIN`
- кто может `upload`
- кто видит compat API
- какие публичные API key выданы пользователям

## Видео и storage

Проект уже умеет:

- генерировать `MP4` и `HLS`
- удалять исходник после успешной обработки
- хранить poster/timeline отдельно

Для production это важно, потому что исходники обычно сильнее всего съедают место.

## Масштабирование под просмотры

Если планируются большие просмотры:

- не держи media delivery на тяжёлом API-path
- выноси media отдельно
- кэшируй постеры, preview и media assets
- не заставляй backend участвовать в каждом HLS segment request

Обычный Cloudflare полезен как edge, но сам по себе не решает весь вопрос больших видеонагрузок.

## Что публиковать наружу

Наружу обычно нужны только:

- `80/443`

Не публикуй напрямую в интернет:

- `3000`
- `3001`
- `4000`
- `5432`
- `6379`
- `5050`
- `9000`
- `9001`
- `9090`
- `3100`

## Рекомендуемая схема доменов

Лучший практический старт под рост:

- `app.example.com` — основной сайт, кабинет, админка
- `api.example.com` — backend API и compat layer
- `player.example.com` — iframe player
- `media.example.com` — HLS, MP4, постеры и timeline assets
- `pgadmin.example.com` — pgAdmin, только если закрыт авторизацией reverse proxy / VPN

Почему это лучше:

- проще ввести разные cache rules и rate limits
- проще повесить отдельный CDN policy на media
- легче масштабировать media delivery независимо от `api`
- проще разбирать логи и метрики по слоям

Если хочется один пользовательский домен, можно оставить:

- `https://example.com` -> `web`
- `https://example.com/api` -> `api`
- `https://example.com/embed` -> `player`

но media всё равно лучше держать на `media.example.com`.

## Backup plan

Минимум нужно бэкапить:

- PostgreSQL
- object storage metadata / buckets
- `.env`
- при необходимости volume MinIO

## После деплоя проверь

- главная страница
- логин
- админка
- загрузка видео
- worker pipeline
- воспроизведение `embed`
- HLS playback
- compat API с `token`
- `/health`
- `/health/metrics`

## Хороший следующий шаг

После успешного деплоя имеет смысл отдельно описать:

- домены
- Cloudflare rules
- media hostname
- backup strategy
- recovery plan

Если тебе нужен именно такой документ, сделай следующий шаг после этого гайда.

## Что читать дальше

- [Cloudflare и edge-слой](./cloudflare.md)
- [Security и безопасная эксплуатация](./security.md)
- [Performance и масштабирование](./performance.md)
