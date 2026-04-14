# Импорт фильмов, сериалов и watch folder

Этот документ про массовое добавление контента в проект.

## Когда читать этот документ

Открывай его, если:

- нужно загрузить много фильмов или серий
- хочешь использовать `watch folder`
- хочешь автоматизировать импорт

## Какие способы импорта есть

Сейчас проект умеет:

- обычную загрузку одного видео через UI
- создание сериалов и загрузку серий
- массовый импорт из `JSON`
- массовый импорт из `CSV`
- импорт из `watch folder`

## Где находится массовый импорт

В админке:

- `Админка -> Видео -> Массовый импорт`

## Какие типы контента поддерживаются

- фильм
- сериал
- эпизод сериала
- разные озвучки для одной серии

## Импорт из JSON

JSON подходит, если хочешь управлять импортом точно и подробно.

Пример фильма:

```json
[
  {
    "type": "movie",
    "title": "Интерстеллар",
    "sourcePath": "/watch/movies/Interstellar.2014.mp4",
    "posterPath": "/watch/posters/Interstellar.2014.jpg",
    "categorySlugs": ["films"],
    "imdbId": "tt0816692"
  }
]
```

Пример сериала и эпизода:

```json
[
  {
    "type": "series",
    "title": "Аркейн",
    "slug": "arkeyn",
    "categorySlugs": ["serials"]
  },
  {
    "type": "episode",
    "title": "Аркейн",
    "parentSeriesSlug": "arkeyn",
    "seasonNumber": 1,
    "episodeNumber": 1,
    "episodeTitle": "Добро пожаловать",
    "dubbingLabel": "AniLibria",
    "sourcePath": "/watch/series/Arcane/Season 1/S01E01 - AniLibria.mkv",
    "categorySlugs": ["serials"]
  }
]
```

## Импорт из CSV

CSV удобен, если контент приходит из таблиц.

Типичные поля:

- `type`
- `title`
- `slug`
- `parentSeriesSlug`
- `seasonNumber`
- `episodeNumber`
- `episodeTitle`
- `dubbingLabel`
- `sourcePath`
- `posterPath`
- `categorySlugs`
- `kinopoiskId`
- `imdbId`
- `shikimoriId`

## Watch folder

`watch folder` — это папка, которую проект умеет сканировать и импортировать оттуда видео автоматически.

Настройки в `.env`:

```env
WATCH_FOLDER_PATH=/watch
WATCH_FOLDER_AUTO_SCAN=false
WATCH_FOLDER_SCAN_INTERVAL_SECONDS=120
WATCH_FOLDER_IMPORT_USER_EMAIL=owner@videocdn.local
WATCH_FOLDER_AUTO_PUBLISH=false
```

## Рекомендуемая структура папок

```text
watch/
  movies/
    Interstellar.2014.mkv
  series/
    Arcane/
      Season 1/
        S01E01 - AniLibria.mkv
        S01E01 - TVShows.mp4
        S01E02 - AniLibria.mkv
  anime/
    Solo Leveling/
      Season 1/
        S01E01 - JAM CLUB.mkv
```

## Что умеет авторазбор

Система старается сама понять:

- фильм это или серия
- номер сезона
- номер серии
- название озвучки
- slug

Особенно хорошо работают имена файлов вида:

- `S01E01 - AniLibria.mkv`
- `S02E10 - DubName.mp4`

## Автопубликация

Если включена автопубликация:

```env
WATCH_FOLDER_AUTO_PUBLISH=true
```

то после успешной обработки видео могут публиковаться автоматически.

Если не хочешь такого поведения, оставляй `false`.

## Постеры и субтитры

Импорт поддерживает:

- `posterPath`
- `subtitles`

Пример:

```json
{
  "type": "movie",
  "title": "Интерстеллар",
  "sourcePath": "/watch/movies/Interstellar.2014.mkv",
  "posterPath": "/watch/posters/Interstellar.2014.jpg",
  "subtitles": [
    {
      "language": "ru",
      "label": "Русские",
      "format": "vtt",
      "sourcePath": "/watch/subtitles/Interstellar.2014.ru.vtt"
    }
  ]
}
```

## Какие форматы видео поддерживаются

Сейчас проект принимает:

- `mp4`
- `mkv`
- `mov`
- `webm`

## Что происходит после импорта

1. создаётся `Video`
2. создаётся upload session
3. бинарник попадает в storage
4. создаётся processing job
5. worker генерирует `MP4/HLS`
6. после успеха исходник может быть удалён

## Когда использовать какой способ

### UI-загрузка

Подходит, если:

- контента мало
- нужно много ручных правок

### JSON

Подходит, если:

- нужен точный контроль
- есть свои скрипты подготовки данных

### CSV

Подходит, если:

- данные живут в таблице
- импорт делают контент-менеджеры

### Watch folder

Подходит, если:

- файлы поступают регулярно
- хочешь минимизировать ручную работу

## Практический совет

Для небольшого проекта:

- используй UI и JSON

Для постоянного пополнения библиотеки:

- делай `watch folder`

Для крупного потока сериалов:

- отдельные папки по сериалу
- чёткие имена файлов
- единый шаблон названия озвучки

## Что читать дальше

- [Провайдеры метаданных](./metadata-providers.md)
- [Гайд по deploy](./deploy.md)
- [Troubleshooting](./troubleshooting.md)
