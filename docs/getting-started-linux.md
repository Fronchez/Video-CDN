# Подробный запуск проекта на Linux для новичков

Этот документ написан для человека, который:

- первый раз открыл Linux-консоль
- не очень понимает, что такое Docker, Node.js и `.env`
- хочет просто поднять проект локально и увидеть, что он работает

## Когда читать этот документ

Открывай его, если:

- ты раньше не работал с Linux-консолью
- хочешь пошаговую инструкцию без пропусков
- тебе нужно просто запустить проект и проверить, что он живой

Если ты опытный разработчик, тебе, скорее всего, хватит [README](../README.md).

## Что мы будем делать

Мы пройдём весь путь с нуля:

1. установим нужные программы
2. откроем терминал
3. перейдём в папку проекта
4. создадим `.env`
5. запустим базовые сервисы
6. подготовим базу
7. поднимем сайт, API и плеер
8. проверим, что всё работает

## Что такое терминал

Терминал — это окно, куда ты вводишь команды текстом.

Примеры простых команд:

```bash
pwd
ls
cd
```

Что они делают:

- `pwd` — показывает, в какой папке ты сейчас находишься
- `ls` — показывает файлы и папки в текущей папке
- `cd имя_папки` — перейти в папку

## Что должно быть установлено

Тебе нужны:

- `Git`
- `Docker`
- `Docker Compose plugin`
- `Node.js 20+`
- `npm`

## Установка на Ubuntu / Debian

### 1. Обнови список пакетов

```bash
sudo apt update
```

### 2. Установи Git, curl и nano

```bash
sudo apt install -y git curl nano
```

Что это такое:

- `git` — скачать проект
- `curl` — проверять адреса
- `nano` — простой редактор файлов в терминале

### 3. Установи Node.js

Самый простой путь — через NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

Проверь:

```bash
node -v
npm -v
```

### 4. Установи Docker

Если Docker ещё не установлен:

```bash
sudo apt install -y ca-certificates gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Проверь:

```bash
docker --version
docker compose version
```

### 5. Разреши запуск Docker без `sudo`

```bash
sudo usermod -aG docker $USER
```

После этого:

- выйди из системы
- снова зайди

Или перезагрузи компьютер.

Потом проверь:

```bash
docker ps
```

Если не ругается на permission denied, всё хорошо.

## Как скачать проект

Если проект уже у тебя на диске, просто перейди в папку проекта.

Если надо клонировать:

```bash
git clone <URL_РЕПОЗИТОРИЯ>
cd <ИМЯ_ПАПКИ_ПРОЕКТА>
```

Проверить, что ты в нужной папке:

```bash
pwd
ls
```

Ты должен видеть файлы вроде:

- `README.md`
- `docker-compose.yml`
- `.env.example`
- папки `apps`, `infra`, `docs`

## Создай файл .env

В проекте уже есть шаблон:

```bash
cp .env.example .env
```

Проверить:

```bash
ls -a
```

Ты должен увидеть `.env`.

### Открыть .env и посмотреть

```bash
nano .env
```

Полезные клавиши в `nano`:

- `Ctrl + O` — сохранить
- `Enter` — подтвердить
- `Ctrl + X` — выйти

### Что важно в .env

Для локального запуска обычно достаточно оставить большую часть значений как есть.

Но обрати внимание на:

- `VIDEO_TRANSCODE_ACCEL`
- `DATABASE_URL`
- `REDIS_URL`
- `S3_ENDPOINT`
- `S3_PUBLIC_ENDPOINT`

### Если у тебя нет NVIDIA GPU

Открой `.env` и поменяй:

```env
VIDEO_TRANSCODE_ACCEL=cpu
```

Потом открой `docker-compose.yml` и у сервиса `worker` убери строки:

```yaml
gpus: all
environment:
  NVIDIA_VISIBLE_DEVICES: all
  NVIDIA_DRIVER_CAPABILITIES: compute,video,utility
```

Если этого не сделать на машине без NVIDIA, worker может не запуститься.

## Установи npm-зависимости

Из корня проекта:

```bash
npm install
```

Это может занять несколько минут.

## Подними базовые контейнеры

Сначала запускаем то, от чего зависят остальные сервисы:

```bash
docker compose up -d postgres redis minio createbuckets mailpit
```

Проверить:

```bash
docker compose ps
```

Ты должен увидеть как минимум:

- `postgres`
- `redis`
- `minio`
- `mailpit`

## Подготовь Prisma и базу данных

### 1. Сгенерируй Prisma client

```bash
npm run prisma:generate --workspace @videocdn/api
```

### 2. Примени миграции

Для первого локального запуска обычно используют:

```bash
npm run prisma:migrate --workspace @videocdn/api -- --name init
```

Если база уже существует и миграции были раньше применены, могут быть нюансы. Для чистого старта локалки эта команда подходит.

### 3. Заполни базу тестовыми данными

```bash
npm run prisma:seed --workspace @videocdn/api
```

После этого в базе появятся:

- тестовые пользователи
- demo-видео
- базовые категории

## Подними проект целиком

Теперь запускаем сервисы приложения:

```bash
docker compose up -d --build api worker web player nginx prometheus grafana
```

Если всё хорошо, проверь:

```bash
docker compose ps
```

Ты должен увидеть:

- `api`
- `worker`
- `web`
- `player`
- `nginx`
- `prometheus`
- `grafana`

## Куда заходить в браузере

Открой:

- `http://localhost/` — основной вход через nginx
- `http://localhost/api/docs` — документация API
- `http://localhost/health` — health-check
- `http://localhost/embed/70394cf6-6d48-4a80-b260-d2a0d4bed6cc` — demo player
- `http://localhost/minio/` — MinIO console
- `http://localhost/mailpit/` — локальная почта
- `http://localhost/prometheus/`
- `http://localhost/grafana/`

## Как войти в систему

Тестовые аккаунты:

- `owner@videocdn.local` / `ChangeMe123!`
- `admin@videocdn.local` / `ChangeMe123!`
- `uploader@videocdn.local` / `ChangeMe123!`
- `viewer@videocdn.local` / `ChangeMe123!`

Для полного доступа бери:

- `owner@videocdn.local`

## Как загрузить первое видео

1. Открой `http://localhost/login`
2. Войди под `owner@videocdn.local`
3. Перейди в `Админка -> Видео`
4. Выбери файл
5. Нажми загрузку

Поддерживаются:

- `mp4`
- `mkv`
- `mov`
- `webm`

## Что делать, если что-то не запускается

### 1. Посмотреть список контейнеров

```bash
docker compose ps
```

### 2. Посмотреть логи сервиса

Примеры:

```bash
docker compose logs api --tail=100
docker compose logs worker --tail=100
docker compose logs web --tail=100
docker compose logs nginx --tail=100
```

### 3. Если не открывается сайт

Проверь:

```bash
curl -I http://localhost
curl -I http://localhost/api/docs
curl -I http://localhost/health
```

### 4. Если не стартует worker

Почти всегда причины такие:

- нет NVIDIA GPU, а worker запущен в GPU-режиме
- неверный `VIDEO_TRANSCODE_ACCEL`
- сломан `ffmpeg`

Если у тебя обычный CPU-only запуск:

1. в `.env` поставь:

```env
VIDEO_TRANSCODE_ACCEL=cpu
```

2. убери `gpus: all` из `docker-compose.yml`
3. перезапусти worker

### 5. Если ошибка про занятый порт

Например, порт `3000`, `4000` или `80` уже кем-то занят.

Проверить:

```bash
sudo ss -tulpn | grep ':3000\|:4000\|:80\|:3001'
```

Нужно либо остановить конфликтующий процесс, либо поменять порты.

## Как перезапустить проект

### Остановить

```bash
docker compose down
```

### Запустить снова

```bash
docker compose up -d
```

### Пересобрать после изменения кода

```bash
docker compose up -d --build
```

### Пересобрать только один сервис

```bash
docker compose up -d --build web
docker compose up -d --build api
docker compose up -d --build player
```

## Как обновить зависимости проекта

Если ты обновил код из git и хочешь освежить зависимости:

```bash
npm install
docker compose up -d --build
```

## Что безопасно удалить, если закончил место

Если Docker занял много места:

```bash
docker builder prune -af
docker system df
```

Но не удаляй без понимания:

- `postgres_data`
- `minio_data`

Это тома с данными.

## Если хочешь просто самый короткий сценарий

Вот минимальный набор команд:

```bash
cp .env.example .env
npm install
docker compose up -d postgres redis minio createbuckets mailpit
npm run prisma:generate --workspace @videocdn/api
npm run prisma:migrate --workspace @videocdn/api -- --name init
npm run prisma:seed --workspace @videocdn/api
docker compose up -d --build api worker web player nginx prometheus grafana
```

Потом открывай:

```text
http://localhost/
```

## Куда идти дальше

После первого успешного запуска:

- прочитай [README](../README.md)
- для production смотри [deploy guide](./deploy.md)
- для частых проблем смотри [troubleshooting](./troubleshooting.md)
