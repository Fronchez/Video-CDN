# Security и безопасная эксплуатация

Этот документ описывает базовые практики безопасности для проекта.

## Когда читать этот документ

Открывай его, если:

- готовишь production
- настраиваешь внешние домены и доступы
- хочешь проверить, не оставил ли опасные дефолты

## Что уже есть в проекте

Сейчас в проекте уже используются:

- JWT access token
- JWT refresh token
- роли
- permission map
- audit log
- asset token для player-assets
- ограничение прямого доступа к media
- compat API token requirements
- throttling на auth и compat surface

## Что обязательно поменять перед production

Никогда не оставляй production на дефолтных секретах.

Обязательно замени:

- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_EMBED_SECRET`
- `JWT_PLAYBACK_SECRET`
- `COOKIE_SECRET`
- дефолтные пароли тестовых пользователей
- дефолтные S3/MinIO креды

## HTTPS

В production нужно использовать HTTPS.

Лучшие варианты:

- Cloudflare + origin cert
- reverse proxy / load balancer + TLS

## Разделяй публичные hostname

Для production лучше не держать всё на одном домене и одном path-space.

Рекомендуемая схема:

- `app.example.com` — основной сайт и админка
- `api.example.com` — backend API и compat API
- `player.example.com` — iframe player
- `media.example.com` — `player-assets`, MP4 и HLS

Это полезно сразу по двум причинам:

- проще ограничивать CORS и iframe-origin
- проще вешать отдельные cache rules, WAF и rate limits на media

## Какие порты нельзя светить наружу

Не публикуй напрямую:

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

Снаружи лучше оставить только:

- `80`
- `443`

## Храни access token аккуратно

Сейчас проект допускает схему, удобную для локальной разработки.

Для production желательно перейти к более строгому варианту:

- first-party cookies
- BFF-схема
- более жёсткий refresh flow

В проекте уже добавлен `cookie-first` режим для `web`, а возврат токенов в теле ответа можно отключить через:

```env
AUTH_EXPOSE_TOKENS_IN_RESPONSE=false
```

## Ограничивай CORS

Не оставляй CORS слишком широким.

Разрешай только:

- реальные домены кабинета
- реальные домены сайта
- нужные embed-источники

Для production используй:

```env
CORS_ALLOWED_ORIGINS=https://app.example.com,https://player.example.com
```

## Ограничивай compat API

Compat API нужно:

- защищать token’ом
- rate-limit’ить
- логировать denied и suspicious access

## Ограничивай admin surface

Админка должна быть доступна только тем, кому она реально нужна.

На проекте уже есть:

- скрытие UI
- route guards
- backend permission checks

Но организационно всё равно нужно следить:

- кому выданы админские роли
- кто имеет доступ к production

## Storage security

Важно:

- не хранить исходники дольше, чем нужно
- закрывать приватные bucket paths
- следить за токенами доступа к player-assets
- не раздавать прямые ссылки на origin без контроля

В проекте уже добавлены:

- asset token для media
- window-based token strategy, которая лучше подходит для cache layer
- `nginx` cache на player-assets и HLS playlists
- production-friendly split `app/api/player/media`

## Бэкапы

Безопасность — это не только защита от атак, но и защита от потери данных.

Нужны бэкапы:

- PostgreSQL
- object storage metadata
- конфигурации и `.env`

## Логи и аудит

Проект уже умеет:

- аудит действий
- denied access logging

Для production стоит:

- хранить логи централизованно
- отслеживать подозрительные denied-patterns
- настроить alerting

## Реклама и внешние ссылки

Если используешь preroll и кликабельные ссылки:

- проверяй, что ссылки корректны
- не давай недоверенным пользователям вставлять произвольный вредный код

## Metadata providers

Внешние провайдеры — это внешний ввод.

Поэтому:

- не доверяй им как “абсолютной истине”
- нормализуй данные
- не рендери опасный HTML без фильтрации

## Минимальный security checklist

Перед production проверь:

- секреты заменены
- HTTPS включён
- наружу открыт только `80/443`
- CORS ограничен
- роли и permissions проверены
- backup policy настроена
- rate limits настроены
- audit включён

## Что читать дальше

- [Production deploy guide](./deploy.md)
- [Cloudflare и edge-слой](./cloudflare.md)
- [FAQ](./faq.md)
