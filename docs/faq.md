# FAQ

## Когда читать этот документ

Открывай его, если:

- нужен быстрый ответ без чтения длинных гайдов
- хочешь понять “умеет ли проект X”
- надо быстро сориентироваться перед запуском

## Что это за проект?

Это self-hosted video platform:

- каталог
- кабинет
- админка
- iframe-плеер
- HLS/MP4 playback
- сериалы, сезоны, серии, озвучки
- compat API

## На чём он написан?

- `NestJS`
- `Next.js`
- `Vite`
- `Prisma`
- `PostgreSQL`
- `Redis`
- `MinIO/S3`

## Можно ли загружать сериалы?

Да.

Поддерживаются:

- сериалы
- сезоны
- серии
- несколько озвучек у одной серии

## Можно ли загружать не только MP4?

Да.

Сейчас поддерживаются:

- `mp4`
- `mkv`
- `mov`
- `webm`

## Есть ли HLS?

Да.

Проект генерирует:

- playback mp4
- quality variants
- HLS master/variant playlists

## Поддерживаются ли метаданные?

Да.

Проект умеет импортировать метаданные из:

- `KinoPoisk`
- `Shikimori`
- `IMDb / OMDb`
- `WorldArt`
- `MDL`

## Можно ли автоматически добавлять контент?

Да.

Есть:

- массовый импорт
- CSV/JSON import
- watch folder

## Можно ли использовать Cloudflare?

Да.

Cloudflare хорошо подходит для:

- DNS
- HTTPS
- WAF
- rate limiting
- cache layer

Но для really large-scale video delivery одного Cloudflare поверх origin обычно недостаточно.

## Потянет ли проект 10000+ одновременных просмотров?

Не “из коробки” на одной локальной машине.

Для такого сценария нужно:

- правильное media delivery
- отдельный storage / CDN path
- переработка hot path
- возможно Cloudflare Stream или другой video-oriented delivery layer

## Можно ли удалить исходники после обработки?

Да.

В проекте уже есть автоочистка исходников после успешной генерации `MP4/HLS`.

## Есть ли роли и права?

Да.

Есть:

- роли
- permission map
- аудит denied-доступов
- UI + backend enforcement

## Есть ли API в стиле Kodik?

Да.

Есть отдельный compat layer `/compat/kodik/*`.

Без `token` он ничего не отдаёт.

## Можно ли использовать проект дома, без белого IP?

Да.

Самый реальный путь:

- локальный запуск
- Cloudflare Tunnel

## Где искать типовые ошибки?

Смотри:

- [Troubleshooting](./troubleshooting.md)

## Что читать дальше

- [Гайд запуска для новичков](./getting-started-linux.md)
- [Troubleshooting](./troubleshooting.md)
- [README](../README.md)
