# Production: запуск на нескольких серверах

Этот документ описывает production-схему, где проект разделён на несколько серверов: edge/web/API, worker для обработки видео и отдельный DB/storage сервер. Такой вариант заметно надёжнее, чем запуск всего на одной машине: тяжёлое кодирование видео не душит сайт, база и MinIO живут отдельно, а nginx/CDN можно масштабировать независимо.

## Что входит в проект

Проект состоит из нескольких частей:

- `web` — админка и публичный интерфейс.
- `player` — отдельное iframe-приложение плеера.
- `api` — backend, авторизация, видео, метаданные, выдача player config и media assets.
- `worker` — обработка загруженных видео через FFmpeg, генерация качеств, HLS/MP4, timeline/screenshot assets.
- `postgres` — основная база данных.
- `redis` — очередь и служебное состояние.
- `minio` — S3-совместимое хранилище исходников и готовых файлов.
- `pgadmin` — web-интерфейс для PostgreSQL.
- `nginx` — reverse proxy на edge-сервере.

## Рекомендуемая схема серверов

Минимальная production-схема на 3 VPS:

- `edge-1`: `web`, `api`, `player`, `nginx`.
- `worker-1`: `worker` и FFmpeg.
- `db-1`: `postgres`, `redis`, `minio`, `pgadmin`.

Для роста можно расширить:

- `edge-2`, `edge-3`: дополнительные edge/API узлы за балансировщиком.
- `worker-2`, `worker-3`: дополнительные кодировщики видео.
- отдельный `storage-1`: MinIO на большом SSD/NVMe или S3-compatible object storage.
- отдельный managed PostgreSQL вместо локального `postgres`.

## Железо и ресурсы

Для теста и маленького запуска:

- `edge`: 2 vCPU, 2-4 GB RAM, 20-40 GB SSD.
- `worker`: 4 vCPU, 4-8 GB RAM, 40-80 GB SSD/NVMe.
- `db/storage`: 4 vCPU, 8 GB RAM, 200+ GB SSD/NVMe.

Для 1000+ видео:

- `edge`: 4 vCPU, 4-8 GB RAM, 40+ GB SSD.
- `worker`: 8-16 vCPU, 16-32 GB RAM, 100+ GB NVMe для временных файлов FFmpeg.
- `db/storage`: 4-8 vCPU, 16-32 GB RAM, 1-4 TB SSD/NVMe под MinIO.

Для 10000+ одновременных просмотров:

- Используй CDN перед `media.example.com`.
- Не отдавай видео напрямую через слабый HDD.
- Храни media assets на SSD/NVMe или внешнем S3/CDN.
- Edge лучше держать минимум 2 узлами за балансировщиком.
- Worker не обязан масштабироваться под просмотры, он масштабируется под скорость обработки новых загрузок.

Ориентир по сети:

- Edge/media: 1 Gbit/s минимум, лучше 10 Gbit/s или CDN.
- DB/storage внутри LAN: 1 Gbit/s минимум.
- Для HDD лучше не рассчитывать на 10000 одновременных проигрываний без CDN: случайное чтение HLS/MP4 быстро упрётся в диск.

## Домены

Рекомендуемая схема:

- `app.example.com` — web/admin.
- `api.example.com` — API.
- `player.example.com` — iframe player.
- `media.example.com` — media assets, HLS/MP4/posters/timeline.
- `pgadmin.example.com` — только через VPN или reverse proxy с дополнительной защитой.

Если у тебя белый IP находится на отдельной VM с Nginx Proxy Manager, сделай так:

- `app.example.com` -> edge VM `http://EDGE_IP:80`
- `api.example.com` -> edge VM `http://EDGE_IP:80`
- `player.example.com` -> edge VM `http://EDGE_IP:80`
- `media.example.com` -> edge VM `http://EDGE_IP:80`
- `pgadmin.example.com` -> DB VM `http://DB_IP:5050`, но лучше ограничить доступ по IP/VPN

В Nginx Proxy Manager обязательно включи SSL для всех публичных доменов, иначе браузер заблокирует iframe/API как mixed content.

## Что открыть в firewall

Наружу в интернет:

- `80/tcp` и `443/tcp` только на публичном reverse proxy.

Между серверами в приватной сети:

- edge -> db: `5432/tcp`, `6379/tcp`, `9000/tcp`.
- worker -> db: `5432/tcp`, `6379/tcp`, `9000/tcp`.
- admin/VPN -> db: `5050/tcp` для pgAdmin, если нужен.
- edge -> db: `9001/tcp` только если хочешь проксировать MinIO Console.

Не публикуй напрямую в интернет:

- `3000`, `3001`, `4000`.
- `5432`, `6379`.
- `9000`, `9001`.
- `5050`, если pgAdmin не закрыт VPN/allowlist/basic auth.

## Подготовка всех серверов

На каждом сервере установи Docker и Compose plugin:

```bash
sudo apt update
sudo apt install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo tee /etc/apt/keyrings/docker.asc >/dev/null
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```

После этого перелогинься по SSH.

## Подготовка репозитория

На каждом сервере:

```bash
git clone https://github.com/your-org/video-cdn-platform.git /opt/videocdn
cd /opt/videocdn/deploy/proxmox
```

Если репозиторий приватный, используй deploy key или GitHub token. Не клади приватные ключи внутрь репозитория.

## Настройка DB/storage сервера

На `db-1`:

```bash
cd /opt/videocdn/deploy/proxmox
cp .env.db.example .env.db
nano .env.db
```

Обязательно поменяй:

- `POSTGRES_PASSWORD`
- `S3_ACCESS_KEY`
- `S3_SECRET_KEY`
- `PGADMIN_DEFAULT_EMAIL`
- `PGADMIN_DEFAULT_PASSWORD`

Запуск:

```bash
docker compose --env-file .env.db -f db-compose.yml up -d postgres redis minio createbuckets pgadmin
docker compose --env-file .env.db -f db-compose.yml ps
```

Проверка:

```bash
curl -I http://127.0.0.1:9000/minio/health/live
curl -I http://127.0.0.1:5050/
docker logs --tail 100 proxmox-postgres-1
docker logs --tail 100 proxmox-minio-1
```

pgAdmin:

- URL: `http://DB_IP:5050/`
- Логин: значение `PGADMIN_DEFAULT_EMAIL`
- Пароль: значение `PGADMIN_DEFAULT_PASSWORD`
- Сервер PostgreSQL в pgAdmin: `videocdn-db2`
- Если пароль к PostgreSQL не подставлен, введи `POSTGRES_PASSWORD`

## Настройка edge сервера

На `edge-1`:

```bash
cd /opt/videocdn/deploy/proxmox
cp .env.edge.example .env.edge
nano .env.edge
```

Открой `nginx.edge.conf` и замени `db-storage.example.internal` на приватный IP или DNS DB/storage сервера. Например, если DB VM имеет приватный IP `10.10.0.30`, upstream для MinIO должен смотреть на `10.10.0.30:9000` и `10.10.0.30:9001`.

Поменяй:

- `APP_DOMAIN`
- `WEB_PUBLIC_URL`
- `API_PUBLIC_URL`
- `PLAYER_PUBLIC_URL`
- `MEDIA_PUBLIC_URL`
- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_PLAYER_URL`
- `VITE_API_URL`
- `DATABASE_URL`, где host должен указывать на приватный IP DB сервера
- `REDIS_URL`
- `S3_ENDPOINT`
- все `JWT_*_SECRET`
- `COOKIE_SECRET`
- `COOKIE_DOMAIN`
- `CORS_ALLOWED_ORIGINS`
- `DEFAULT_EMBED_ALLOWED_DOMAINS`
- metadata provider ключи, если используешь Kinopoisk/OMDb/etc.

Запуск:

```bash
docker compose --env-file .env.edge -f edge-app-compose.yml up -d --build
docker compose --env-file .env.edge -f edge-app-compose.yml ps
```

Миграции и seed:

```bash
docker compose --env-file .env.edge -f edge-app-compose.yml exec api npm run prisma:generate --workspace @videocdn/api
docker compose --env-file .env.edge -f edge-app-compose.yml exec api npm run prisma:migrate --workspace @videocdn/api -- --name init
docker compose --env-file .env.edge -f edge-app-compose.yml exec api npm run prisma:seed --workspace @videocdn/api
```

Проверка:

```bash
curl -I http://127.0.0.1/health
curl -I http://127.0.0.1/api/docs
docker logs --tail 100 proxmox-api-1
docker logs --tail 100 proxmox-nginx-1
```

Если `SWAGGER_ENABLED=false`, `/api/docs` может быть недоступен. Это нормально для production.

## Настройка worker сервера

На `worker-1`:

```bash
cd /opt/videocdn/deploy/proxmox
cp .env.worker.example .env.worker
nano .env.worker
```

Поменяй:

- `DATABASE_URL`
- `REDIS_URL`
- `S3_ENDPOINT`
- `S3_ACCESS_KEY`
- `S3_SECRET_KEY`
- все `JWT_*_SECRET`
- `COOKIE_SECRET`
- `VIDEO_TRANSCODE_ACCEL=cpu`, если на сервере нет видеокарты
- `VIDEO_DELETE_SOURCE_AFTER_PROCESSING=true`, чтобы исходники удалялись после успешной обработки
- `VIDEO_STORAGE_PROFILE=compact`, если нужно экономить место

Запуск:

```bash
docker compose --env-file .env.worker -f worker-compose.yml up -d --build
docker compose --env-file .env.worker -f worker-compose.yml ps
docker logs -f proxmox-worker-1
```

## Важные настройки видео

Для CPU-only worker:

```env
VIDEO_TRANSCODE_ACCEL=cpu
VIDEO_CPU_PRESET=faster
VIDEO_CPU_CRF=24
VIDEO_STORAGE_PROFILE=compact
VIDEO_DELETE_SOURCE_AFTER_PROCESSING=true
VIDEO_ENABLE_MAXRATE=false
VIDEO_AUDIO_BITRATE_KBPS=96
```

Что это означает:

- `VIDEO_DELETE_SOURCE_AFTER_PROCESSING=true` удаляет исходный загруженный файл после успешной обработки.
- Готовые HLS/MP4 варианты не удаляются, потому что их отдаёт плеер.
- Если диск забивается, надо уменьшать число качеств/форматов или переносить MinIO на больший диск/S3.
- HDD может сильно тормозить FFmpeg и MinIO. Для production лучше SSD/NVMe.

## CDN и 10000+ просмотров

Чтобы выдерживать много одновременных просмотров:

- Используй `media.example.com` через Cloudflare/CDN.
- Включи cache rules для `/player-assets/*`, HLS playlists и сегментов.
- Не отдавай все медиа напрямую с API без кеша.
- Убедись, что iframe использует HTTPS `player.example.com/embed/...`.
- Убедись, что API/public URLs не содержат `http://192.168...`, иначе браузер заблокирует mixed content.

## Обновление проекта

На каждом сервере:

```bash
cd /opt/videocdn
git pull
cd deploy/proxmox
```

DB/storage:

```bash
docker compose --env-file .env.db -f db-compose.yml up -d
```

Edge:

```bash
docker compose --env-file .env.edge -f edge-app-compose.yml up -d --build
docker compose --env-file .env.edge -f edge-app-compose.yml exec api npm run prisma:migrate --workspace @videocdn/api
```

Worker:

```bash
docker compose --env-file .env.worker -f worker-compose.yml up -d --build
```

## Backup

PostgreSQL backup:

```bash
docker exec proxmox-postgres-1 pg_dump -U videocdn videocdn > videocdn-$(date +%F).sql
```

MinIO backup:

```bash
docker run --rm -v proxmox_minio_data:/data -v "$PWD:/backup" alpine tar czf /backup/minio-$(date +%F).tar.gz /data
```

Для большого production лучше делать backup в другой датацентр или S3 bucket.

## Чеклист перед GitHub/production

Перед заливкой в GitHub:

- Удали `.env`, `.env.*`, `.codex-tmp`, SSH-ключи, архивы деплоя.
- Удали `node_modules`, `dist`, `.next`, `coverage`.
- Проверь, что настоящие API keys не попали в `.env.example`.
- Проверь `.gitignore` и `.dockerignore`.
- Оставь только `.env.example`, `.env.production.example` и `deploy/proxmox/.env.*.example`.
- Запусти `npm install` и `npm run build` на чистой копии.

Перед production:

- Все домены работают по HTTPS.
- Внешний reverse proxy прокидывает `X-Forwarded-Proto`.
- `COOKIE_SECURE=true`.
- `TRUST_PROXY=true`.
- `AUTH_EXPOSE_TOKENS_IN_RESPONSE=false`.
- `SWAGGER_ENABLED=false`.
- `VIDEO_DELETE_SOURCE_AFTER_PROCESSING=true`.
- DB/storage диск не заполнен больше чем на 80%.
- У MinIO достаточно места под 1000+ видео.
- pgAdmin закрыт VPN/allowlist/basic auth и не торчит в открытый интернет.

## Быстрая диагностика

Проверить контейнеры:

```bash
docker ps
docker compose ps
```

Проверить место:

```bash
df -h
docker system df
docker volume ls
```

Проверить API:

```bash
curl -I https://api.example.com/health
```

Проверить player:

```bash
curl -I https://player.example.com/embed/PUBLIC_ID
```

Проверить media:

```bash
curl -I https://media.example.com/player-assets/PUBLIC_ID/mp4/360p
```

Если браузер пишет `Mixed Content`, значит где-то в env остался `http://` или `192.168.x.x` в публичном URL.
