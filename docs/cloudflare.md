# Cloudflare и Video CDN Platform

Этот документ объясняет, как использовать Cloudflare вместе с проектом.

Он нужен, если ты хочешь:

- спрятать origin за Cloudflare
- подключить HTTPS
- включить WAF и rate limiting
- кэшировать часть статики и media assets
- понять, может ли Cloudflare помочь с большой нагрузкой на видео

## Когда читать этот документ

Открывай его, если:

- хочешь повесить проект на домен
- думаешь про HTTPS, WAF и rate limiting
- планируешь CDN/edge слой

## Что Cloudflare даст проекту

Cloudflare полезен для:

- DNS
- HTTPS на домене
- проксирования трафика
- базовой защиты от мусорных запросов
- WAF
- rate limiting
- кэширования статики, постеров и части media

Cloudflare не решает автоматически все проблемы video delivery. Для очень больших видеонагрузок нужен либо грамотно вынесенный media delivery, либо Cloudflare Stream.

## Два способа использовать Cloudflare

### 1. Домен + Cloudflare Proxy

Подходит, если проект уже стоит на VPS или сервере с внешним IP.

Схема:

- пользователь открывает твой домен
- Cloudflare принимает запрос
- Cloudflare проксирует его в `nginx`
- `nginx` отправляет запрос во `web`, `api` или `player`

### 2. Cloudflare Tunnel

Подходит, если проект стоит:

- дома
- за роутером
- без белого IP
- на тестовой машине

Тогда не нужно открывать порты наружу, Cloudflare сам соединяется с локальным сервером через `cloudflared`.

## Что публиковать через Cloudflare

Для production под видео лучше публиковать несколько hostname, даже если они сначала смотрят в один и тот же `nginx`.

Рекомендуемая схема:

- `app.example.com` -> `nginx`
- `api.example.com` -> `nginx`
- `player.example.com` -> `nginx`
- `media.example.com` -> `nginx` или отдельный media ingress

А внутри `nginx` уже разруливать:

- `app.example.com/` -> `web`
- `api.example.com/` -> `api`
- `player.example.com/embed/` -> `player`
- `media.example.com/player-assets/` -> media assets
- `media.example.com/player/.../hls/...` -> HLS playlists
- `api.example.com/compat/` -> compat API

## Базовая схема для production

```text
Пользователь
   |
Cloudflare
   |
Nginx / edge ingress
 ├─ app.example.com -> web
 ├─ api.example.com -> api
 ├─ player.example.com -> player
 └─ media.example.com -> player-assets + HLS
```

## Рекомендуемые Cloudflare-настройки

### SSL/TLS

Если используешь обычный сервер:

- включить `Full (strict)`
- использовать origin certificate

Если используешь Tunnel:

- edge HTTPS всё равно будет через Cloudflare

### DNS

Основная запись домена должна быть `Proxied`, а не `DNS only`.

### Always Use HTTPS

Включить.

### WAF

Включить хотя бы базовый уровень.

### Rate limiting

Имеет смысл ограничить:

- `/auth/login`
- `/compat/kodik/*`
- возможно `/api/*`

Но не ставь агрессивные лимиты на плеер и media assets, иначе сломаешь воспроизведение.

## Что кэшировать

Cloudflare особенно полезен для:

- `/player-assets/.../poster`
- `/player-assets/.../timeline`
- `/player/.../hls/master.m3u8`
- `/player/.../hls/<quality>.m3u8`
- статики сайта
- части HLS-ассетов

Осторожно с кэшированием:

- `/api/*`
- приватных player-config запросов
- токенизированных dynamic endpoint’ов

## Какой путь лучше для больших просмотров

### Если хочешь оставить свой текущий стек

Рекомендуется:

1. Cloudflare спереди
2. `nginx` как entrypoint
3. отдельный `media.example.com`
4. media delivery максимально вынести из тяжёлого API-path
5. HLS/mp4/posters хранить в object storage
6. API оставить для auth, config и бизнес-логики

Практически это значит:

- player config приходит с `api.example.com`
- iframe живёт на `player.example.com`
- `poster`, `timeline`, `mp4`, `HLS master`, `HLS variant`, `segments` идут через `media.example.com`

Это лучший стартовый split для роста к `10000+` одновременных просмотров.

### Если хочешь самый простой путь к большим просмотрам

Тогда рассматривай:

- `Cloudflare Stream`

Он лучше подходит, если нужен большой онлайн и меньше DevOps на видео-доставке.

## Что не делать

Не стоит:

- использовать `Flexible SSL`
- отдавать наружу `:4000`, `:3001`, `:9000`
- надеяться, что один только Cloudflare magically решит `10000+` concurrent views на текущем origin

## Что уже хорошо подходит в этом проекте

У проекта уже есть:

- `nginx` как единая точка входа
- отдельный `player`
- отдельный `api`
- media assets через `/player-assets`
- compat API

Это значит, что Cloudflare сюда встраивается нормально.

## Практический совет

Если хочешь production-путь:

1. сначала поставь Cloudflare перед проектом
2. потом отдели media delivery на отдельный `media` hostname
3. потом снова прогоняй нагрузочный тест
4. если нужен реально большой онлайн — смотри в сторону `Cloudflare Stream`

## Что читать дальше

- [Production deploy guide](./deploy.md)
- [Performance и масштабирование](./performance.md)
- [Security и безопасная эксплуатация](./security.md)
