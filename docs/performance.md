# Performance и масштабирование

Этот документ объясняет, как думать о производительности проекта.

## Когда читать этот документ

Открывай его, если:

- у тебя растёт библиотека
- у тебя растёт число просмотров
- ты планируешь нагрузочные тесты и архитектурные изменения

## Основные узкие места

В video platform узкие места обычно не там, где у обычного сайта.

Главные bottleneck’и:

- transcoding
- storage I/O
- HLS segment delivery
- player config hot path
- metadata providers
- database under analytics / admin load

## Что уже оптимизировано в проекте

В проекте уже есть:

- HLS + MP4 pipeline
- storage cleanup исходников после обработки
- quality profiles
- GPU/CPU переключение
- caching в player config hot path
- стабильный window-based `asset` token
- `nginx proxy_cache` для manifests и player-assets

## Где чаще всего будет bottleneck

### 1. Worker / FFmpeg

Если видео много:

- transcoding быстро упрётся в CPU/GPU

### 2. Media delivery

Если зрителей много:

- bottleneck почти всегда в доставке `.m3u8`, `.ts`, `.mp4`
- поэтому media URL не должны быть полностью уникальными на каждого зрителя

### 3. Storage

Если хранить всё без очистки:

- storage и disk I/O начинают расти слишком быстро

## Что делать при росте библиотеки

Если у тебя `1000+` видео:

- удаляй исходники после успешной обработки
- не генерируй лишние качества
- внимательно выбирай storage profile
- не держи API в роли media proxy без нужды

## Что делать при росте просмотров

Если у тебя растёт онлайн:

1. вынеси media delivery отдельно
2. используй отдельный hostname вроде `media.example.com`
3. не заставляй `api` обслуживать каждый сегмент тяжёлой логикой
4. кэшируй постеры, preview и часть playlists/assets
5. держи `web`, `api`, `worker` отдельно

Рекомендуемая схема:

- `app.example.com` -> `web`
- `api.example.com` -> `api`
- `player.example.com` -> iframe player
- `media.example.com` -> `poster`, `timeline`, `mp4`, `HLS`

## Cloudflare

Cloudflare полезен для:

- DNS
- edge proxy
- WAF
- rate limits
- cache layer

Но для really big video load его надо использовать как часть архитектуры, а не как единственную магическую кнопку.

## GPU

Если есть `NVIDIA`, GPU-транскодинг сильно помогает.

Но помни:

- GPU ускоряет обработку
- GPU не заменяет правильную media delivery архитектуру

## Настройки, влияющие на размер и скорость

На pipeline влияют:

- `VIDEO_STORAGE_PROFILE`
- `VIDEO_CPU_PRESET`
- `VIDEO_CPU_CRF`
- `VIDEO_NVENC_PRESET`
- `VIDEO_NVENC_CQ`
- `VIDEO_AUDIO_BITRATE_KBPS`
- `VIDEO_HLS_SEGMENT_SECONDS`
- `PLAYER_ASSET_TOKEN_TTL_SECONDS`
- `MEDIA_PUBLIC_URL`

## Практические режимы

### Локальная разработка

Подходит:

- `cpu`
- умеренные quality profiles
- базовая инфраструктура

### Маленький production

Подходит:

- один `api`
- один `worker`
- object storage
- nginx
- Cloudflare спереди

### Growing production

Нужно:

- отдельно scale `worker`
- отдельно scale `api`
- отдельно scale media delivery
- кэширование
- наблюдаемость

### Большой production

Нужно:

- отдельный media hostname
- разные cache policies для `api` и `media`
- object storage / CDN path
- origin разгружен
- compat API ограничен
- player-assets быстро отдаются

## Что смотреть в метриках

Минимум стоит следить за:

- доступностью `api`
- доступностью `worker`
- временем отклика player config
- storage usage
- очередью processing jobs
- ошибками transcoding
- ошибками playback assets

## Что не стоит делать

Не стоит:

- хранить исходники вечно
- проксировать всё видео через тяжёлый API-контур
- публиковать много лишних качеств “на всякий случай”
- смешивать worker и web на одном слабом узле при большой библиотеке

## Хорошая стратегия роста

1. сначала локальный запуск
2. потом нормальный object storage
3. потом edge/cache layer
4. потом переработка media delivery
5. потом очередной нагрузочный тест

## Главный принцип

Масштабировать надо не “всё сразу”, а конкретный bottleneck.

Для этого:

- измеряй
- смотри логи
- смотри метрики
- повторяй тест после изменения архитектуры

## Что читать дальше

- [Архитектура проекта](./architecture.md)
- [Cloudflare и edge-слой](./cloudflare.md)
- [Troubleshooting](./troubleshooting.md)
