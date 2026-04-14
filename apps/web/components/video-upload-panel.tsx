'use client';

import { CloudUpload, FileVideo, LoaderCircle, Sparkles, Wand2 } from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { clientGet, clientPatch, clientPost, fetchCurrentUser, getStoredAccessToken, useAuthSession } from '../lib/auth';
import { detectVideoMimeType, SUPPORTED_VIDEO_ACCEPT } from '../lib/media';
import { getClientApiUrl } from '../lib/public-urls';

type Category = {
  id: string;
  name: string;
};

type SeriesOption = {
  id: string;
  title: string;
  originalTitle?: string | null;
};

type ResolvedMetadata = {
  title?: string;
  originalTitle?: string;
  description?: string;
  posterUrl?: string;
  releaseYear?: number;
  releaseStartText?: string;
  contentType?: string;
  productionStatus?: string;
  ageRating?: string;
  ageRestriction?: string;
  countries?: string[];
  genres?: string[];
  actors?: string[];
  directors?: string[];
  writers?: string[];
  studios?: string[];
  producers?: string[];
  operators?: string[];
  composers?: string[];
  artists?: string[];
  editors?: string[];
  metadataSource?: string;
  kinopoiskId?: string;
  imdbId?: string;
  shikimoriId?: string;
  worldArtId?: string;
  mdlId?: string;
};

type MetadataProviderStatus = {
  key: string;
  label: string;
  status: 'ready' | 'missing_config' | 'unstable';
  configured: boolean;
  note: string;
};

function providerBadgeClass(status: MetadataProviderStatus['status']) {
  if (status === 'ready') {
    return 'bg-emerald-100 text-emerald-800';
  }
  if (status === 'unstable') {
    return 'bg-amber-100 text-amber-800';
  }
  return 'bg-rose-100 text-rose-700';
}

function providerBadgeLabel(status: MetadataProviderStatus['status']) {
  if (status === 'ready') {
    return 'Готов';
  }
  if (status === 'unstable') {
    return 'Fallback';
  }
  return 'Нет ключа';
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function parseList(value: string) {
  return value
    .split(/[\n,;]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function stringifyList(values: string[]) {
  return values.join(', ');
}

function uploadWithProgress(url: string, file: File, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    const token = getStoredAccessToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) {
        return;
      }
      onProgress(Math.round((event.loaded / event.total) * 100));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      reject(new Error(xhr.responseText || `Ошибка загрузки (${xhr.status})`));
    };

    xhr.onerror = () => reject(new Error('Не удалось отправить файл на upload endpoint.'));
    xhr.send(file);
  });
}

export function VideoUploadPanel({ onUploaded }: { onUploaded?: () => void }) {
  const { session, ready } = useAuthSession();
  const apiUrl = getClientApiUrl();
  const [categories, setCategories] = useState<Category[]>([]);
  const [seriesOptions, setSeriesOptions] = useState<SeriesOption[]>([]);
  const [currentUser, setCurrentUser] = useState<{ canUpload: boolean } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [parentSeriesId, setParentSeriesId] = useState('');
  const [episodeTitle, setEpisodeTitle] = useState('');
  const [seasonNumber, setSeasonNumber] = useState('1');
  const [episodeNumber, setEpisodeNumber] = useState('1');
  const [dubbingLabel, setDubbingLabel] = useState('');
  const [dubbingOrder, setDubbingOrder] = useState('0');
  const [originalTitle, setOriginalTitle] = useState('');
  const [description, setDescription] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [releaseStartText, setReleaseStartText] = useState('');
  const [contentType, setContentType] = useState('');
  const [productionStatus, setProductionStatus] = useState('');
  const [ageRating, setAgeRating] = useState('');
  const [ageRestriction, setAgeRestriction] = useState('');
  const [kinopoiskId, setKinopoiskId] = useState('');
  const [imdbId, setImdbId] = useState('');
  const [shikimoriId, setShikimoriId] = useState('');
  const [worldArtId, setWorldArtId] = useState('');
  const [mdlId, setMdlId] = useState('');
  const [countries, setCountries] = useState('');
  const [genres, setGenres] = useState('');
  const [actors, setActors] = useState('');
  const [directors, setDirectors] = useState('');
  const [writers, setWriters] = useState('');
  const [studios, setStudios] = useState('');
  const [producers, setProducers] = useState('');
  const [operators, setOperators] = useState('');
  const [composers, setComposers] = useState('');
  const [artists, setArtists] = useState('');
  const [editors, setEditors] = useState('');
  const [accessLevel, setAccessLevel] = useState('PRIVATE');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importingMetadata, setImportingMetadata] = useState(false);
  const [providerStatuses, setProviderStatuses] = useState<MetadataProviderStatus[]>([]);
  const [uploadMode, setUploadMode] = useState<'standalone' | 'episode'>('standalone');
  const [editorTab, setEditorTab] = useState<'main' | 'metadata' | 'credits'>('main');
  const [metadataPosterUrl, setMetadataPosterUrl] = useState('');

  useEffect(() => {
    if (!ready || !session.isAuthenticated) {
      return;
    }
    clientGet<Category[]>('/categories').then(setCategories).catch(() => setCategories([]));
    clientGet<SeriesOption[]>('/videos?seriesOnly=true').then(setSeriesOptions).catch(() => setSeriesOptions([]));
    fetchCurrentUser().then(setCurrentUser).catch(() => setCurrentUser(null));
    clientGet<MetadataProviderStatus[]>('/videos/metadata/providers').then(setProviderStatuses).catch(() => setProviderStatuses([]));
  }, [ready, session.isAuthenticated]);

  const canUpload = currentUser?.canUpload ?? false;
  const fileSummary = useMemo(() => {
    if (!file) {
      return 'Перетащи MP4/MKV/MOV/WebM до 20 ГБ или выбери файл вручную.';
    }
    return `${file.name} • ${(file.size / 1024 / 1024).toFixed(1)} МБ`;
  }, [file]);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);

    if (nextFile && !title) {
      const baseName = nextFile.name.replace(/\.[^.]+$/, '');
      setTitle(baseName);
      setSlug(slugify(baseName));
    }
  }

  useEffect(() => {
    if (parentSeriesId) {
      setUploadMode('episode');
    }
  }, [parentSeriesId]);

  async function importMetadata() {
    if (![kinopoiskId, imdbId, shikimoriId, worldArtId, mdlId].some(Boolean)) {
      setStatus('Укажи хотя бы один внешний ID, чтобы подтянуть метаданные.');
      return;
    }

    setImportingMetadata(true);
    setStatus('Подтягиваем описание, жанры, состав и статусы из внешних источников...');

    try {
      const metadata = await clientPost<ResolvedMetadata>('/videos/metadata/resolve', {
        kinopoiskId: kinopoiskId || undefined,
        imdbId: imdbId || undefined,
        shikimoriId: shikimoriId || undefined,
        worldArtId: worldArtId || undefined,
        mdlId: mdlId || undefined,
      });

      if (metadata.title) {
        setTitle(metadata.title);
        setSlug((current) => (current ? current : slugify(metadata.title ?? '')));
      }
      if (metadata.originalTitle) setOriginalTitle(metadata.originalTitle);
      if (metadata.description) setDescription(metadata.description);
      if (metadata.posterUrl) setMetadataPosterUrl(metadata.posterUrl);
      if (metadata.releaseYear) setReleaseYear(String(metadata.releaseYear));
      if (metadata.releaseStartText) setReleaseStartText(metadata.releaseStartText);
      if (metadata.contentType) setContentType(metadata.contentType);
      if (metadata.productionStatus) setProductionStatus(metadata.productionStatus);
      if (metadata.ageRating) setAgeRating(metadata.ageRating);
      if (metadata.ageRestriction) setAgeRestriction(metadata.ageRestriction);
      if (metadata.kinopoiskId) setKinopoiskId(metadata.kinopoiskId);
      if (metadata.imdbId) setImdbId(metadata.imdbId);
      if (metadata.shikimoriId) setShikimoriId(metadata.shikimoriId);
      if (metadata.worldArtId) setWorldArtId(metadata.worldArtId);
      if (metadata.mdlId) setMdlId(metadata.mdlId);
      if (metadata.countries?.length) setCountries(stringifyList(metadata.countries));
      if (metadata.genres?.length) setGenres(stringifyList(metadata.genres));
      if (metadata.actors?.length) setActors(stringifyList(metadata.actors));
      if (metadata.directors?.length) setDirectors(stringifyList(metadata.directors));
      if (metadata.writers?.length) setWriters(stringifyList(metadata.writers));
      if (metadata.studios?.length) setStudios(stringifyList(metadata.studios));
      if (metadata.producers?.length) setProducers(stringifyList(metadata.producers));
      if (metadata.operators?.length) setOperators(stringifyList(metadata.operators));
      if (metadata.composers?.length) setComposers(stringifyList(metadata.composers));
      if (metadata.artists?.length) setArtists(stringifyList(metadata.artists));
      if (metadata.editors?.length) setEditors(stringifyList(metadata.editors));

      setStatus(`Метаданные импортированы из источника: ${metadata.metadataSource ?? 'external'}. Проверь поля и запускай загрузку.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось импортировать метаданные.');
    } finally {
      setImportingMetadata(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setStatus('Сначала выбери видеофайл.');
      return;
    }

    if (!canUpload) {
      setStatus('Для этого аккаунта загрузка отключена администратором.');
      return;
    }

    setSubmitting(true);
    setProgress(0);
    setStatus('Создаём сессию загрузки...');

    const autoSeriesSlug =
      uploadMode === 'episode' && parentSeriesId && title
        ? slugify(`${title}-s${seasonNumber || '1'}-e${episodeNumber || '1'}-${dubbingLabel || 'voice'}`)
        : slugify(title || file.name.replace(/\.[^.]+$/, ''));
    const effectiveSlug = !slug || (parentSeriesId && slug === slugify(title)) ? autoSeriesSlug : slug;

    const metadataPayload = {
      title,
      slug: effectiveSlug,
      parentSeriesId: uploadMode === 'episode' ? parentSeriesId || undefined : undefined,
      episodeTitle: uploadMode === 'episode' ? episodeTitle || undefined : undefined,
      seasonNumber: uploadMode === 'episode' && parentSeriesId ? Number(seasonNumber || '1') : undefined,
      episodeNumber: uploadMode === 'episode' && parentSeriesId ? Number(episodeNumber || '1') : undefined,
      dubbingLabel: uploadMode === 'episode' && parentSeriesId ? dubbingLabel || undefined : undefined,
      dubbingOrder: uploadMode === 'episode' && parentSeriesId ? Number(dubbingOrder || '0') : undefined,
      originalTitle: originalTitle || undefined,
      description: description || undefined,
      metadataPosterUrl: metadataPosterUrl || undefined,
      releaseYear: releaseYear ? Number(releaseYear) : undefined,
      releaseStartText: releaseStartText || undefined,
      contentType: contentType || undefined,
      productionStatus: productionStatus || undefined,
      ageRating: ageRating || undefined,
      ageRestriction: ageRestriction || undefined,
      kinopoiskId: kinopoiskId || undefined,
      imdbId: imdbId || undefined,
      shikimoriId: shikimoriId || undefined,
      worldArtId: worldArtId || undefined,
      mdlId: mdlId || undefined,
      countries: parseList(countries),
      genres: parseList(genres),
      actors: parseList(actors),
      directors: parseList(directors),
      writers: parseList(writers),
      studios: parseList(studios),
      producers: parseList(producers),
      operators: parseList(operators),
      composers: parseList(composers),
      artists: parseList(artists),
      editors: parseList(editors),
    };

    try {
      const payload = await clientPost<{
        session: { id: string };
        video: { id: string };
      }>('/uploads/sessions', {
        fileName: file.name,
        mimeType: detectVideoMimeType(file),
        sizeBytes: file.size,
        ...metadataPayload,
      });

      setStatus('Файл отправляется на сервер загрузки...');
      await uploadWithProgress(
        `${apiUrl}/uploads/sessions/${payload.session.id}/file`,
        file,
        setProgress,
      );

      setStatus('Завершаем загрузку и обновляем метаданные...');
      await clientPatch(`/uploads/sessions/${payload.session.id}/complete`);
      await clientPatch(`/videos/${payload.video.id}`, {
        ...metadataPayload,
        accessLevel,
        categoryIds,
      });

      setSlug(effectiveSlug);
      setStatus('Видео добавлено. Сейчас оно в очереди на обработку и модерацию.');
      setFile(null);
      setParentSeriesId('');
      setUploadMode('standalone');
      setEpisodeTitle('');
      setSeasonNumber('1');
      setEpisodeNumber('1');
      setDubbingLabel('');
      setDubbingOrder('0');
      setDescription('');
      setReleaseStartText('');
      setContentType('');
      setAgeRestriction('');
      setCountries('');
      setGenres('');
      setActors('');
      setDirectors('');
      setWriters('');
      setStudios('');
      setProducers('');
      setOperators('');
      setComposers('');
      setArtists('');
      setEditors('');
      setMetadataPosterUrl('');
      setCategoryIds([]);
      setProgress(100);
      onUploaded?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось загрузить видео.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,0.08)]">
      <div className="border-b border-slate-200 bg-slate-50/80 p-5 sm:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs uppercase tracking-[0.2em] text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-sky-500" />
              Загрузка видео
            </div>
            <h3 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">Чистый сценарий загрузки без нагромождения</h3>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              Разделяй обычные видео и эпизоды сериала, а метаданные и состав заполняй в отдельных вкладках. Так форма остаётся управляемой даже при большом количестве полей.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 xl:w-[420px]">
            {[
              ['Источник', 'Файл, доступ и категория'],
              ['Метаданные', 'ID, описание, жанры, страны'],
              ['Состав', 'Актёры, режиссёры, сценаристы'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[1.25rem] border border-slate-200 bg-white px-4 py-3">
                <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">{label}</div>
                <div className="mt-2 text-sm font-medium text-slate-900">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={onSubmit} className="grid gap-6 p-5 sm:p-6">
        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="grid gap-4">
            <div className="inline-flex w-full flex-wrap gap-2 rounded-[1.25rem] border border-slate-200 bg-slate-100 p-1.5">
              <button
                type="button"
                onClick={() => {
                  setUploadMode('standalone');
                  setParentSeriesId('');
                }}
                className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
                  uploadMode === 'standalone' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Обычное видео
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('episode')}
                className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
                  uploadMode === 'episode' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Серия / эпизод
              </button>
            </div>

            <div className="grid gap-3">
              <label className="text-sm font-medium text-slate-700">Видео</label>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition hover:border-sky-400 hover:bg-sky-50/40">
                <CloudUpload className="h-9 w-9 text-sky-500" />
                <div className="text-base font-medium text-slate-950">Выбери файл или перетащи его сюда</div>
                <div className="text-sm text-slate-500">{fileSummary}</div>
                <input type="file" accept={SUPPORTED_VIDEO_ACCEPT} onChange={onFileChange} className="hidden" />
              </label>
            </div>
          </div>

          <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Статус провайдеров метаданных</div>
            <div className="mt-4 grid gap-3">
              {providerStatuses.map((provider) => (
                <div key={provider.key} className="rounded-[1rem] border border-slate-200 bg-white px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-medium text-slate-900">{provider.label}</div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${providerBadgeClass(provider.status)}`}>
                      {providerBadgeLabel(provider.status)}
                    </span>
                  </div>
                  <div className="mt-2 text-xs leading-5 text-slate-500">{provider.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="inline-flex w-full flex-wrap gap-2 rounded-[1.25rem] border border-slate-200 bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => setEditorTab('main')}
            className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
              editorTab === 'main' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Основное
          </button>
          <button
            type="button"
            onClick={() => setEditorTab('metadata')}
            className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
              editorTab === 'metadata' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Метаданные
          </button>
          <button
            type="button"
            onClick={() => setEditorTab('credits')}
            className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
              editorTab === 'credits' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Состав
          </button>
        </div>

        {editorTab === 'main' ? (
          <div className="grid gap-5">
          <div className="grid gap-3">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Название</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} required className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Slug</span>
              <input value={slug} onChange={(event) => setSlug(slugify(event.target.value))} required className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Оригинальное название</span>
              <input value={originalTitle} onChange={(event) => setOriginalTitle(event.target.value)} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
          </div>

          {uploadMode === 'episode' ? (
          <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Сериал и эпизод</div>
            <div className="mt-1 text-sm text-slate-600">
              Если это сериал, выбери контейнер сериала и укажи сезон с номером серии. Поддерживаются любые номера: `1`, `2`, `128`, `200`.
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-[1.3fr_1fr_120px_120px]">
              <label className="grid gap-2 text-sm md:col-span-2">
                <span className="font-medium text-slate-700">Сериал</span>
                <select
                  value={parentSeriesId}
                  onChange={(event) => setParentSeriesId(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                >
                  <option value="">Это фильм / одиночное видео</option>
                  {seriesOptions.map((series) => (
                    <option key={series.id} value={series.id}>
                      {series.title}
                      {series.originalTitle ? ` / ${series.originalTitle}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Сезон</span>
                <input
                  value={seasonNumber}
                  onChange={(event) => setSeasonNumber(event.target.value.replace(/[^\d]/g, '') || '1')}
                  disabled={!parentSeriesId}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Серия</span>
                <input
                  value={episodeNumber}
                  onChange={(event) => setEpisodeNumber(event.target.value.replace(/[^\d]/g, '') || '1')}
                  disabled={!parentSeriesId}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Название эпизода</span>
                <input
                  value={episodeTitle}
                  onChange={(event) => setEpisodeTitle(event.target.value)}
                  disabled={!parentSeriesId}
                  placeholder="Например: Падение стены Мария"
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Озвучка</span>
                <input
                  value={dubbingLabel}
                  onChange={(event) => setDubbingLabel(event.target.value)}
                  disabled={!parentSeriesId}
                  placeholder="AniLibria, StudioBand, Dub 4"
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Порядок озвучки</span>
                <input
                  value={dubbingOrder}
                  onChange={(event) => setDubbingOrder(event.target.value.replace(/[^\d]/g, '') || '0')}
                  disabled={!parentSeriesId}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/80 px-4 py-3 text-sm leading-6 text-slate-500">
                {parentSeriesId
                  ? `Эпизод будет добавлен в сезон ${seasonNumber || '1'}, серия ${episodeNumber || '1'}${dubbingLabel ? `, озвучка: ${dubbingLabel}` : ''}.`
                  : 'Если сериал ещё не создан, сначала создай его в блоке "Создать сериал" выше.'}
              </div>
            </div>
          </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-[1fr_220px]">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Описание</span>
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <div className="grid gap-4">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Год</span>
                <input value={releaseYear} onChange={(event) => setReleaseYear(event.target.value.replace(/[^\d]/g, '').slice(0, 4))} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Возрастной рейтинг</span>
                <input value={ageRating} onChange={(event) => setAgeRating(event.target.value)} placeholder="PG-13, R, 16+" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Возрастное ограничение</span>
                <input value={ageRestriction} onChange={(event) => setAgeRestriction(event.target.value)} placeholder="0+, 12+, 18+" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_220px]">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Категория</span>
              <select
                value={categoryIds[0] ?? ''}
                onChange={(event) => setCategoryIds(event.target.value ? [event.target.value] : [])}
                className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              >
                <option value="">Без категории</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Доступ</span>
              <select value={accessLevel} onChange={(event) => setAccessLevel(event.target.value)} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400">
                <option value="PRIVATE">Приватное</option>
                <option value="UNLISTED">По ссылке</option>
                <option value="PUBLIC">Публичное</option>
                <option value="DOMAIN_RESTRICTED">Только по домену</option>
              </select>
            </label>
          </div>
          </div>
        ) : null}

        {editorTab === 'metadata' ? (
          <div className="grid gap-5">
          <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Внешние идентификаторы</div>
                <div className="mt-1 text-sm text-slate-600">Заполни один или несколько ID и подтяни метаданные перед загрузкой.</div>
              </div>
              <button
                type="button"
                onClick={() => void importMetadata()}
                disabled={importingMetadata}
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {importingMetadata ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                {importingMetadata ? 'Импортируем...' : 'Подтянуть метаданные'}
              </button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              {[
                { label: 'KinoPoisk ID', value: kinopoiskId, setter: setKinopoiskId },
                { label: 'IMDb ID', value: imdbId, setter: setImdbId },
                { label: 'Shikimori ID', value: shikimoriId, setter: setShikimoriId },
                { label: 'WorldArt ID', value: worldArtId, setter: setWorldArtId },
                { label: 'MDL ID', value: mdlId, setter: setMdlId },
              ].map((item) => (
                <label key={item.label} className="grid gap-2 text-sm">
                  <span className="font-medium text-slate-700">{item.label}</span>
                <input
                  value={item.value}
                  onChange={(event) => item.setter(event.target.value)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_220px]">
            <div className="grid gap-4">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Тип контента</span>
                <input value={contentType} onChange={(event) => setContentType(event.target.value)} placeholder="Фильм, TV Сериал, Аниме сериал" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Начало показа</span>
                <input value={releaseStartText} onChange={(event) => setReleaseStartText(event.target.value)} placeholder="03.10.2024" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Жанры</span>
                <input value={genres} onChange={(event) => setGenres(event.target.value)} placeholder="драма, фантастика, боевик" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Страны</span>
                <input value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="США, Япония, Южная Корея" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Статус релиза</span>
                <input value={productionStatus} onChange={(event) => setProductionStatus(event.target.value)} placeholder="Онгоинг, Завершён, Анонс" className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
              </label>
            </div>
            <div className="rounded-[1.25rem] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-500">
              {metadataPosterUrl ? (
                <div className="grid gap-3">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Постер из API метаданных</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={metadataPosterUrl} alt="Постер из метаданных" className="aspect-[2/3] w-full rounded-2xl border border-slate-200 object-cover" />
                  <div>Этот постер будет автоматически скачан и прикреплён к видео после сохранения.</div>
                </div>
              ) : (
                'Метаданные можно сначала подтянуть по внешним ID, а потом вручную подправить жанры, страны, статус и прочие поля перед самой загрузкой.'
              )}
            </div>
          </div>
          </div>
        ) : null}

        {editorTab === 'credits' ? (
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Актёры / Сэйю</span>
              <textarea value={actors} onChange={(event) => setActors(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Режиссёры</span>
              <textarea value={directors} onChange={(event) => setDirectors(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Сценаристы</span>
              <textarea value={writers} onChange={(event) => setWriters(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Студии / Продакшн</span>
              <textarea value={studios} onChange={(event) => setStudios(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Продюсеры</span>
              <textarea value={producers} onChange={(event) => setProducers(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Операторы</span>
              <textarea value={operators} onChange={(event) => setOperators(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Композиторы</span>
              <textarea value={composers} onChange={(event) => setComposers(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Художники</span>
              <textarea value={artists} onChange={(event) => setArtists(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Монтаж</span>
              <textarea value={editors} onChange={(event) => setEditors(event.target.value)} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400" />
            </label>
          </div>
        ) : null}

          <div className="rounded-[1.25rem] bg-slate-100 px-4 py-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">Прогресс загрузки</span>
              <span className="text-slate-500">{progress}%</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !canUpload}
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileVideo className="h-4 w-4" />}
              {submitting ? 'Идёт загрузка...' : 'Добавить видео'}
            </button>
            <div className="text-sm text-slate-500">{status ?? 'После загрузки видео сразу попадёт в очередь обработки.'}</div>
          </div>
      </form>
    </section>
  );
}
