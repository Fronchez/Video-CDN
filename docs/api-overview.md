# Обзор API

Этот документ даёт обзор основных HTTP endpoint’ов проекта.

Он не заменяет Swagger, а помогает быстро понять структуру API.

## Когда читать этот документ

Открывай его, если тебе нужно быстро понять:

- какие группы endpoint’ов вообще есть
- куда ходит `web`
- куда ходит `player`
- какие маршруты использовать для интеграций

Swagger:

- `http://localhost/api/docs`

## Группы endpoint’ов

## Auth

Маршруты:

- `/auth/login`
- `/auth/register`
- `/auth/refresh`
- `/auth/logout`
- `/auth/me`

Назначение:

- вход
- регистрация
- refresh access token
- выход
- получение текущего пользователя

## Users

Маршруты:

- `/users/me`
- `/users/:id`
- `/users/roles/list`
- self-settings routes

Назначение:

- профиль пользователя
- роли
- API key
- личные настройки
- сайты пользователя
- player customization per site

## Videos

Маршруты:

- `/videos`
- `/videos/:publicId`
- `/videos`
- `/videos/series`
- `/videos/:id`
- `/videos/:id/moderate`
- `/videos/:id/embed`
- `/videos/:id/import-metadata`
- `/videos/:id/poster`
- `/videos/metadata/resolve`
- `/videos/metadata/providers`

Назначение:

- каталог
- карточка видео
- создание фильма/эпизода
- создание сериала
- обновление
- модерация
- embed-настройки
- импорт метаданных
- работа с постером

## Uploads

Маршруты:

- `/uploads/sessions`
- `/uploads/sessions/:id/file`
- `/uploads/sessions/:id/complete`

Назначение:

- создать upload session
- отправить бинарник
- завершить загрузку

## Player

Маршруты:

- `/player/:publicId`
- `/player/:publicId/preview`
- `/player/:publicId/hls/master.m3u8`
- `/player-assets/...`

Назначение:

- конфиг iframe-плеера
- preview-доступ
- HLS playlists
- media assets

## Categories

Маршруты:

- `/categories`
- CRUD routes для категорий

## Settings

Маршруты:

- `/settings/public`
- `/settings/admin`

Назначение:

- системные настройки платформы
- глобальные правила плеера
- preroll
- GEO-политики

## Analytics

Маршруты:

- `/analytics/*`
- `/admin/dashboard`
- `/admin/access-denied`

Назначение:

- dashboard
- просмотры
- preroll analytics
- denied RBAC audit

## Imports

Маршруты:

- `/imports/manifest`
- `/imports/watch-folder/preview`
- `/imports/watch-folder/run`

Назначение:

- массовый импорт
- предпросмотр watch folder
- запуск импорта из watch folder

## Compat API

Маршруты:

- `/compat/kodik/categories`
- `/compat/kodik/list`
- `/compat/kodik/search`
- `/compat/kodik/search-by-id`
- `/compat/kodik/details/:id`
- `/compat/kodik/players/:id`
- `/compat/kodik/player/:id`
- `/compat/kodik/translations/:id`
- `/compat/kodik/episodes/:id`
- `/compat/kodik/list/updates`

Важно:

- без `token` compat API ничего не отдаёт
- с `token` возвращается каталог владельца API key

## Health и monitoring

Маршруты:

- `/health`
- `/health/metrics`

Назначение:

- liveness/readiness
- Prometheus metrics

## Как читать права доступа

На проекте есть:

- RBAC по ролям
- permission map

То есть доступ к endpoint’у может зависеть:

- от роли
- от конкретного permission-key

Из-за этого не стоит ориентироваться только на видимость кнопки в UI. Backend тоже режет доступ.

## Что использовать в обычной интеграции

Если ты пишешь собственный frontend или интеграцию:

- основной каталог — `/videos`
- карточка — `/videos/:publicId`
- плеер — `/player/:publicId`

Если ты пишешь совместимый внешний клиент в стиле Kodik:

- используй `/compat/kodik/*`

## Советы

- для изучения структуры используй Swagger
- для compat API удобнее использовать Postman collection из `docs/`
- для production-скриптов всегда учитывай RBAC и token requirements

## Что читать дальше

- [Архитектура проекта](./architecture.md)
- [Production deploy guide](./deploy.md)
- [Troubleshooting](./troubleshooting.md)
