# Troubleshooting

Этот документ помогает быстро найти и починить типовые проблемы проекта.

## Когда читать этот документ

Открывай его, если:

- что-то не запускается
- видео не играет
- не работают метаданные
- UI или Docker ведут себя странно

## 1. Не открывается сайт

Проверь:

```bash
docker compose ps
curl -I http://localhost
curl -I http://localhost/api/docs
curl -I http://localhost/health
```

Если `nginx` не отвечает:

```bash
docker compose logs nginx --tail=100
```

Если `web` не отвечает:

```bash
docker compose logs web --tail=100
```

## 2. Не запускается API

Проверь:

```bash
docker compose logs api --tail=100
```

Частые причины:

- ошибка в `.env`
- база недоступна
- Redis недоступен
- Prisma schema / migrate mismatch

## 3. Не запускается worker

Проверь:

```bash
docker compose logs worker --tail=100
```

Частые причины:

- включён `nvidia`, но на машине нет NVIDIA runtime
- `ffmpeg` недоступен
- storage недоступен

Если у тебя нет GPU:

1. в `.env` поставь `VIDEO_TRANSCODE_ACCEL=cpu`
2. убери GPU-поля у `worker`
3. перезапусти сервис

## 4. Видео загрузилось, но не воспроизводится

Проверь:

- завершилась ли обработка
- появились ли `MP4/HLS variants`
- не заблокирован ли asset token
- не сломан ли `player config`

Полезно:

```bash
docker compose logs api --tail=100
docker compose logs worker --tail=100
```

## 5. HLS не играет

Проверь:

- что `master.m3u8` реально открывается
- что variant playlist открывается
- что segment URLs доступны
- что player-assets не возвращают `401/403`

## 6. MKV не виден в выборе файла

Что проверить:

- браузер закешировал старый bundle
- не обновлён `web` контейнер

Что сделать:

1. `Ctrl+F5`
2. при необходимости пересобрать `web`

## 7. Не работают метаданные

Проверь:

- ключи в `.env`
- доступность внешнего API
- правильность ID

Особенно часто:

- пустой `KINOPOISK_API_KEY`
- пустой `OMDB_API_KEY`
- нестабильный `WorldArt`

## 8. Не подтягивается постер

Проверь:

- вернул ли провайдер `posterUrl`
- не относительный ли URL
- не блокируется ли скачивание постера извне

Если автоматом не вышло:

- загрузи постер вручную через админку

## 9. Не работают права доступа

Если UI что-то скрывает, а API всё равно пускает, или наоборот:

проверь:

- роли пользователя
- effective permissions
- denied events в audit

Полезные места:

- `Админка -> Роли и права`
- `Админка -> Пользователи`

## 10. CORS ошибка

Обычно проявляется как:

- `No Access-Control-Allow-Origin header`

Проверь:

- какой origin реально открыт в браузере
- разрешён ли он в API CORS
- не идёт ли запрос на прямой `:4000`, когда нужно через `nginx`

## 11. Занято много места

Проверь:

- не копятся ли build cache Docker
- не остались ли исходники видео
- сколько занимают `postgres_data` и `minio_data`

Полезно:

```bash
docker system df
docker builder prune -af
```

Проект уже умеет автоудалять исходники после успешной обработки, если это включено в `.env`.

## 12. WSL / Docker ест слишком много RAM

Актуально для Windows + Docker Desktop.

Что помогает:

- `.dockerignore`
- ограничение WSL через `.wslconfig`
- `wsl --shutdown`
- чистка Docker build cache

## 13. Не открывается логин / auth ошибка

Проверь:

- жив ли API
- не сломан ли CORS
- правильный ли `NEXT_PUBLIC_API_URL`
- доступен ли `/auth/login`

## 14. Compat API не отдаёт результаты

Это может быть нормально.

Проверь:

- передан ли `token`
- валиден ли API key
- есть ли у владельца ключа контент

Без `token` compat API специально ничего не отдаёт.

## 15. После изменений ничего не поменялось

Частая причина:

- браузер закешировал старый bundle

Сделай:

- `Ctrl+F5`

Если не помогло:

```bash
docker compose up -d --build web
docker compose up -d --build player
docker compose up -d --build api
```

## 16. Минимальный набор диагностических команд

```bash
docker compose ps
docker compose logs api --tail=100
docker compose logs worker --tail=100
docker compose logs web --tail=100
docker compose logs nginx --tail=100
curl -I http://localhost
curl -I http://localhost/api/docs
curl -I http://localhost/health
```

## 17. Если всё совсем сломалось

Базовый безопасный сценарий:

```bash
docker compose down
docker compose up -d postgres redis minio createbuckets mailpit
npm install
npm run prisma:generate --workspace @videocdn/api
npm run prisma:seed --workspace @videocdn/api
docker compose up -d --build api worker web player nginx prometheus grafana
```

Если проблема в данных или миграциях, сначала подумай, не потеряешь ли ты важную локальную базу.

## Что читать дальше

- [FAQ](./faq.md)
- [Гайд запуска для новичков](./getting-started-linux.md)
- [Production deploy guide](./deploy.md)
