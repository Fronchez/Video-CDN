'use client';

import { FolderSync, ListPlus, LoaderCircle, PlaySquare, Sparkles, UploadCloud } from 'lucide-react';
import { useMemo, useState } from 'react';
import { clientGet, clientPost } from '../lib/auth';

type ImportMode = 'json' | 'csv';

type WatchPreviewItem = {
  relativePath: string;
  type: 'movie' | 'episode';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  dubbingLabel?: string;
  categorySlugs: string[];
};

const jsonMovieTemplate = `[
  {
    "type": "movie",
    "title": "Интерстеллар",
    "originalTitle": "Interstellar",
    "releaseYear": 2014,
    "sourcePath": "/watch/movies/Interstellar.2014.mp4",
    "posterPath": "/watch/posters/Interstellar.2014.jpg",
    "categorySlugs": ["films"],
    "imdbId": "tt0816692",
    "subtitles": [
      {
        "language": "ru",
        "label": "Русские",
        "format": "vtt",
        "sourcePath": "/watch/subtitles/Interstellar.2014.ru.vtt"
      }
    ]
  }
]`;

const jsonSeriesTemplate = `[
  {
    "type": "series",
    "title": "Аркейн",
    "slug": "arkeyn",
    "originalTitle": "Arcane",
    "releaseYear": 2021,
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
    "sourcePath": "/watch/series/Arcane/Season 1/S01E01 - AniLibria.mp4",
    "posterPath": "/watch/series/Arcane/posters/S01E01.jpg",
    "categorySlugs": ["serials"],
    "subtitles": [
      {
        "language": "ru",
        "label": "Русские",
        "format": "srt",
        "sourcePath": "/watch/series/Arcane/subtitles/S01E01.ru.srt"
      }
    ]
  }
]`;

function parseCsvLine(line: string) {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  result.push(current.trim());
  return result;
}

function parseManifest(text: string, mode: ImportMode) {
  if (mode === 'json') {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : parsed.items;
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return [];
  }

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
    return {
      ...row,
      releaseYear: row.releaseYear ? Number(row.releaseYear) : undefined,
      seasonNumber: row.seasonNumber ? Number(row.seasonNumber) : undefined,
      episodeNumber: row.episodeNumber ? Number(row.episodeNumber) : undefined,
      dubbingOrder: row.dubbingOrder ? Number(row.dubbingOrder) : undefined,
      categorySlugs: row.categorySlugs ? String(row.categorySlugs).split('|').map((item) => item.trim()).filter(Boolean) : [],
      subtitles: row.subtitlesJson ? JSON.parse(String(row.subtitlesJson)) : undefined,
    };
  });
}

const csvMovieTemplate = `type,title,originalTitle,releaseYear,sourcePath,posterPath,parentSeriesSlug,seasonNumber,episodeNumber,episodeTitle,dubbingLabel,accessLevel,categorySlugs,kinopoiskId,imdbId,subtitlesJson
movie,Дюна,Dune,2021,/watch/movies/Dune.2021.mp4,/watch/posters/Dune.2021.jpg,,,,,,PRIVATE,films,,tt1160419,"[{""language"":""ru"",""label"":""Русские"",""format"":""vtt"",""sourcePath"":""/watch/subtitles/Dune.2021.ru.vtt""}]"`;

const csvSeriesTemplate = `type,title,originalTitle,releaseYear,sourcePath,posterPath,parentSeriesSlug,seasonNumber,episodeNumber,episodeTitle,dubbingLabel,accessLevel,categorySlugs,kinopoiskId,imdbId,subtitlesJson
series,Аркейн,Arcane,2021,,,,,,,,PRIVATE,serials,,
episode,Аркейн,Arcane,2021,/watch/series/Arcane/Season 1/S01E01 - AniLibria.mp4,/watch/series/Arcane/posters/S01E01.jpg,arkeyn,1,1,Добро пожаловать,AniLibria,PRIVATE,serials,,,"[{""language"":""ru"",""label"":""Русские"",""format"":""srt"",""sourcePath"":""/watch/series/Arcane/subtitles/S01E01.ru.srt""}]"`;

export function BulkImportPanel({ onImported }: { onImported?: () => void }) {
  const [mode, setMode] = useState<ImportMode>('json');
  const [manifestText, setManifestText] = useState(jsonMovieTemplate);
  const [autoResolveMetadata, setAutoResolveMetadata] = useState(true);
  const [moveImportedFiles, setMoveImportedFiles] = useState(true);
  const [publishAfterImport, setPublishAfterImport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [watchLoading, setWatchLoading] = useState(false);
  const [results, setResults] = useState<Array<Record<string, any>>>([]);
  const [watchPreview, setWatchPreview] = useState<WatchPreviewItem[]>([]);
  const [watchRoot, setWatchRoot] = useState<string>('/watch');
  const [error, setError] = useState<string | null>(null);

  const parsedPreview = useMemo(() => {
    try {
      return parseManifest(manifestText, mode);
    } catch {
      return [];
    }
  }, [manifestText, mode]);

  async function handleImportManifest() {
    setLoading(true);
    setError(null);
    try {
      const items = parseManifest(manifestText, mode);
      const payload = await clientPost<{
        imported: number;
        failed: number;
        results: Array<Record<string, any>>;
      }>('/imports/manifest', {
        items,
        autoResolveMetadata,
        publishAfterImport,
      });
      setResults(payload.results);
      onImported?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось импортировать манифест');
    } finally {
      setLoading(false);
    }
  }

  async function handlePreviewWatch() {
    setWatchLoading(true);
    setError(null);
    try {
      const payload = await clientGet<{ root: string; files: WatchPreviewItem[] }>('/imports/watch-folder/preview');
      setWatchRoot(payload.root);
      setWatchPreview(payload.files);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось просканировать watch folder');
    } finally {
      setWatchLoading(false);
    }
  }

  async function handleRunWatchImport() {
    setWatchLoading(true);
    setError(null);
    try {
      const payload = await clientPost<{
        imported: number;
        failed: number;
        results: Array<Record<string, any>>;
      }>('/imports/watch-folder/run', {
        autoResolveMetadata,
        moveImportedFiles,
        publishAfterImport,
      });
      setResults(payload.results);
      await handlePreviewWatch();
      onImported?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось выполнить import watch folder');
    } finally {
      setWatchLoading(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Пакетный импорт</div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">CSV / JSON и watch-folder</div>
            <div className="mt-2 text-sm leading-6 text-slate-500">
              Массово добавляй фильмы, контейнеры сериалов и серии по манифесту. Для полной автоматизации складывай файлы в watch-folder, и система сама создаст контейнеры, эпизоды и озвучки.
            </div>
          </div>
          <div className="grid gap-2 text-sm text-slate-500">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-2">
              <Sparkles className="h-4 w-4 text-sky-500" />
              Авто-обогащение метаданными
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-2">
              <FolderSync className="h-4 w-4 text-violet-500" />
              Watch root: {watchRoot}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold text-slate-950">Импорт из манифеста</div>
              <div className="mt-1 text-sm text-slate-500">Поддерживаются `movie`, `series` и `episode`.</div>
            </div>
            <div className="inline-flex rounded-[1rem] border border-slate-200 bg-slate-100 p-1">
              {(['json', 'csv'] as const).map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => setMode(entry)}
                  className={`rounded-[0.8rem] px-3 py-2 text-sm font-semibold transition ${
                    mode === entry ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {entry.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={manifestText}
            onChange={(event) => setManifestText(event.target.value)}
            className="mt-4 min-h-[320px] w-full rounded-[1.4rem] border border-slate-200 bg-slate-950 px-4 py-4 font-mono text-sm leading-6 text-slate-100 outline-none transition focus:border-sky-300"
          />

          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={autoResolveMetadata} onChange={(event) => setAutoResolveMetadata(event.target.checked)} />
              Автоматически подтягивать метаданные по ID/названию
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={publishAfterImport} onChange={(event) => setPublishAfterImport(event.target.checked)} />
              Автопубликация после успешной обработки
            </label>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleImportManifest()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-[1rem] bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
              {loading ? 'Импортируем...' : 'Импортировать манифест'}
            </button>
            <button
              type="button"
              onClick={() => setManifestText(mode === 'csv' ? csvMovieTemplate : jsonMovieTemplate)}
              className="inline-flex items-center gap-2 rounded-[1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
            >
              <ListPlus className="h-4 w-4" />
              Шаблон фильмов
            </button>
            <button
              type="button"
              onClick={() => setManifestText(mode === 'csv' ? csvSeriesTemplate : jsonSeriesTemplate)}
              className="inline-flex items-center gap-2 rounded-[1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
            >
              <ListPlus className="h-4 w-4" />
              Шаблон сериалов
            </button>
          </div>

          <div className="mt-5 rounded-[1.4rem] border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm font-semibold text-slate-950">Предпросмотр манифеста</div>
            <div className="mt-2 text-sm text-slate-500">Строк к импорту: {parsedPreview.length}</div>
            <div className="mt-2 text-xs leading-5 text-slate-400">
              Поддерживаются `posterPath` и `subtitles`/`subtitlesJson`, чтобы импорт сразу подхватывал постеры и дорожки субтитров.
            </div>
          </div>
        </div>

        <div className="grid gap-6">
          <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
            <div className="text-lg font-semibold text-slate-950">Watch-folder</div>
            <div className="mt-1 text-sm leading-6 text-slate-500">
              Клади файлы в `{watchRoot}`. Рекомендуемые папки: `/watch/movies`, `/watch/series/&lt;Название&gt;/Season 1`, `/watch/anime/&lt;Название&gt;/Season 1`.
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={moveImportedFiles} onChange={(event) => setMoveImportedFiles(event.target.checked)} />
                Перемещать успешно импортированные файлы в `_processed`
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={publishAfterImport} onChange={(event) => setPublishAfterImport(event.target.checked)} />
                Автопубликация после обработки
              </label>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handlePreviewWatch()}
                disabled={watchLoading}
                className="inline-flex items-center gap-2 rounded-[1rem] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 disabled:opacity-60"
              >
                {watchLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FolderSync className="h-4 w-4" />}
                Сканировать папку
              </button>
              <button
                type="button"
                onClick={() => void handleRunWatchImport()}
                disabled={watchLoading}
                className="inline-flex items-center gap-2 rounded-[1rem] bg-sky-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
              >
                <PlaySquare className="h-4 w-4" />
                Импортировать найденное
              </button>
            </div>
            <div className="mt-5 max-h-[260px] overflow-auto rounded-[1.4rem] border border-slate-200 bg-slate-50">
              {watchPreview.length ? (
                <div className="divide-y divide-slate-200">
                  {watchPreview.map((item) => (
                    <div key={item.relativePath} className="grid gap-1 px-4 py-3 text-sm text-slate-600">
                      <div className="font-medium text-slate-900">{item.title}</div>
                      <div>{item.relativePath}</div>
                      <div className="text-xs uppercase tracking-[0.14em] text-slate-400">
                        {item.type}
                        {item.seasonNumber ? ` • S${item.seasonNumber}` : ''}
                        {item.episodeNumber ? `E${item.episodeNumber}` : ''}
                        {item.dubbingLabel ? ` • ${item.dubbingLabel}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6 text-sm text-slate-500">Сначала просканируй папку, чтобы увидеть найденные фильмы и серии.</div>
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
            <div className="text-lg font-semibold text-slate-950">Результаты</div>
            {error ? <div className="mt-3 rounded-[1rem] bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
            <div className="mt-4 max-h-[280px] overflow-auto rounded-[1.4rem] border border-slate-200 bg-slate-50">
              {results.length ? (
                <div className="divide-y divide-slate-200">
                  {results.map((item, index) => (
                    <div key={`${item.title ?? item.sourcePath ?? index}`} className="px-4 py-3 text-sm">
                      <div className={`font-medium ${item.success ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {item.success ? 'Успешно' : 'Ошибка'}: {String(item.title ?? item.sourcePath ?? 'Импорт')}
                      </div>
                      <div className="mt-1 text-slate-500">
                        {item.publicId ? `publicId: ${String(item.publicId)}` : item.error ? String(item.error) : String(item.kind ?? '')}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6 text-sm text-slate-500">Здесь появится журнал пакетного импорта.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
