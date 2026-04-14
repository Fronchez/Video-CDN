'use client';

import { CheckCheck, EyeOff, LoaderCircle, PlayCircle, Plus, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { clientDelete, clientGet, clientPatch, clientPost, getStoredAccessToken } from '../lib/auth';
import { detectVideoMimeType, SUPPORTED_VIDEO_ACCEPT } from '../lib/media';
import { getClientApiUrl } from '../lib/public-urls';

type SeriesDetails = {
  id: string;
  publicId: string;
  title: string;
  originalTitle?: string | null;
  description?: string | null;
  releaseYear?: number | null;
  releaseStartText?: string | null;
  contentType?: string | null;
  productionStatus?: string | null;
  ageRating?: string | null;
  ageRestriction?: string | null;
  kinopoiskId?: string | null;
  imdbId?: string | null;
  shikimoriId?: string | null;
  worldArtId?: string | null;
  mdlId?: string | null;
  countriesJson?: unknown;
  genresJson?: unknown;
  actorsJson?: unknown;
  directorsJson?: unknown;
  writersJson?: unknown;
  studiosJson?: unknown;
  producersJson?: unknown;
  operatorsJson?: unknown;
  composersJson?: unknown;
  artistsJson?: unknown;
  editorsJson?: unknown;
  primaryPosterUrl?: string | null;
  accessLevel?: string;
  categories?: Array<{ category: { id: string; name: string } }>;
  episodes: EpisodeVideo[];
};

type EpisodeVideo = {
  id: string;
  publicId: string;
  title: string;
  slug: string;
  episodeTitle?: string | null;
  dubbingLabel?: string | null;
  dubbingOrder?: number | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  originalTitle?: string | null;
  description?: string | null;
  releaseYear?: number | null;
  releaseStartText?: string | null;
  contentType?: string | null;
  productionStatus?: string | null;
  ageRating?: string | null;
  ageRestriction?: string | null;
  kinopoiskId?: string | null;
  imdbId?: string | null;
  shikimoriId?: string | null;
  worldArtId?: string | null;
  mdlId?: string | null;
  countriesJson?: unknown;
  genresJson?: unknown;
  actorsJson?: unknown;
  directorsJson?: unknown;
  writersJson?: unknown;
  studiosJson?: unknown;
  producersJson?: unknown;
  operatorsJson?: unknown;
  composersJson?: unknown;
  artistsJson?: unknown;
  editorsJson?: unknown;
  status: string;
  accessLevel: string;
  durationSeconds?: number | null;
};

type EpisodeGroup = {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  episodeTitle?: string | null;
  dubs: EpisodeVideo[];
};

type BulkDubItem = {
  id: string;
  file: File;
  dubbingLabel: string;
  dubbingOrder: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  message?: string;
};

type BulkEpisodeItem = {
  id: string;
  file: File;
  seasonNumber: string;
  episodeNumber: string;
  episodeTitle: string;
  dubbingLabel: string;
  dubbingOrder: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  message?: string;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function parseJsonArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}

function buildSeriesMetadataPayload(series: SeriesDetails) {
  return {
    title: series.title,
    originalTitle: series.originalTitle || undefined,
    description: series.description || undefined,
    metadataPosterUrl: series.primaryPosterUrl || undefined,
    releaseYear: series.releaseYear || undefined,
    releaseStartText: series.releaseStartText || undefined,
    contentType: series.contentType || undefined,
    productionStatus: series.productionStatus || undefined,
    ageRating: series.ageRating || undefined,
    ageRestriction: series.ageRestriction || undefined,
    kinopoiskId: series.kinopoiskId || undefined,
    imdbId: series.imdbId || undefined,
    shikimoriId: series.shikimoriId || undefined,
    worldArtId: series.worldArtId || undefined,
    mdlId: series.mdlId || undefined,
    countries: parseJsonArray(series.countriesJson),
    genres: parseJsonArray(series.genresJson),
    actors: parseJsonArray(series.actorsJson),
    directors: parseJsonArray(series.directorsJson),
    writers: parseJsonArray(series.writersJson),
    studios: parseJsonArray(series.studiosJson),
    producers: parseJsonArray(series.producersJson),
    operators: parseJsonArray(series.operatorsJson),
    composers: parseJsonArray(series.composersJson),
    artists: parseJsonArray(series.artistsJson),
    editors: parseJsonArray(series.editorsJson),
  };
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

export function SeriesEpisodeManager({
  publicId,
  initialSeason,
  initialEpisode,
}: {
  publicId: string;
  initialSeason?: number;
  initialEpisode?: number;
}) {
  const apiUrl = getClientApiUrl();
  const [series, setSeries] = useState<SeriesDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [seasonNumber, setSeasonNumber] = useState<number>(initialSeason ?? 1);
  const [episodeNumber, setEpisodeNumber] = useState<number>(initialEpisode ?? 1);
  const [activeDubId, setActiveDubId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [newDubbingLabel, setNewDubbingLabel] = useState('');
  const [newDubbingOrder, setNewDubbingOrder] = useState('0');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [actingId, setActingId] = useState<string | null>(null);
  const [bulkItems, setBulkItems] = useState<BulkDubItem[]>([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [episodeQueueSeason, setEpisodeQueueSeason] = useState(String(initialSeason ?? 1));
  const [episodeQueueStart, setEpisodeQueueStart] = useState(String(initialEpisode ?? 1));
  const [episodeQueueDubbing, setEpisodeQueueDubbing] = useState('');
  const [episodeQueueOrder, setEpisodeQueueOrder] = useState('0');
  const [bulkEpisodeItems, setBulkEpisodeItems] = useState<BulkEpisodeItem[]>([]);
  const [bulkEpisodeUploading, setBulkEpisodeUploading] = useState(false);

  async function createDubFromBase(
    baseDub: EpisodeVideo,
    fileToUpload: File,
    dubbingLabel: string,
    dubbingOrder: number,
    onProgress?: (percent: number) => void,
  ) {
    if (!series || !selectedEpisode) {
      throw new Error('Сериал или эпизод не выбран.');
    }

    const slug = slugify(`${baseDub.title}-s${selectedEpisode.seasonNumber}-e${selectedEpisode.episodeNumber}-${dubbingLabel || 'voice'}`);
    const seriesMetadata = buildSeriesMetadataPayload(series);
    const basePayload = {
      title: baseDub.title || seriesMetadata.title,
      slug,
      parentSeriesId: series.id,
      episodeTitle: baseDub.episodeTitle || undefined,
      seasonNumber: selectedEpisode.seasonNumber,
      episodeNumber: selectedEpisode.episodeNumber,
      dubbingLabel: dubbingLabel || undefined,
      dubbingOrder,
      originalTitle: baseDub.originalTitle || seriesMetadata.originalTitle,
      description: baseDub.description || seriesMetadata.description,
      metadataPosterUrl: seriesMetadata.metadataPosterUrl,
      releaseYear: baseDub.releaseYear || seriesMetadata.releaseYear,
      releaseStartText: baseDub.releaseStartText || seriesMetadata.releaseStartText,
      contentType: baseDub.contentType || seriesMetadata.contentType,
      productionStatus: baseDub.productionStatus || seriesMetadata.productionStatus,
      ageRating: baseDub.ageRating || seriesMetadata.ageRating,
      ageRestriction: baseDub.ageRestriction || seriesMetadata.ageRestriction,
      kinopoiskId: baseDub.kinopoiskId || seriesMetadata.kinopoiskId,
      imdbId: baseDub.imdbId || seriesMetadata.imdbId,
      shikimoriId: baseDub.shikimoriId || seriesMetadata.shikimoriId,
      worldArtId: baseDub.worldArtId || seriesMetadata.worldArtId,
      mdlId: baseDub.mdlId || seriesMetadata.mdlId,
      countries: parseJsonArray(baseDub.countriesJson).length ? parseJsonArray(baseDub.countriesJson) : seriesMetadata.countries,
      genres: parseJsonArray(baseDub.genresJson).length ? parseJsonArray(baseDub.genresJson) : seriesMetadata.genres,
      actors: parseJsonArray(baseDub.actorsJson).length ? parseJsonArray(baseDub.actorsJson) : seriesMetadata.actors,
      directors: parseJsonArray(baseDub.directorsJson).length ? parseJsonArray(baseDub.directorsJson) : seriesMetadata.directors,
      writers: parseJsonArray(baseDub.writersJson).length ? parseJsonArray(baseDub.writersJson) : seriesMetadata.writers,
      studios: parseJsonArray(baseDub.studiosJson).length ? parseJsonArray(baseDub.studiosJson) : seriesMetadata.studios,
      producers: parseJsonArray(baseDub.producersJson).length ? parseJsonArray(baseDub.producersJson) : seriesMetadata.producers,
      operators: parseJsonArray(baseDub.operatorsJson).length ? parseJsonArray(baseDub.operatorsJson) : seriesMetadata.operators,
      composers: parseJsonArray(baseDub.composersJson).length ? parseJsonArray(baseDub.composersJson) : seriesMetadata.composers,
      artists: parseJsonArray(baseDub.artistsJson).length ? parseJsonArray(baseDub.artistsJson) : seriesMetadata.artists,
      editors: parseJsonArray(baseDub.editorsJson).length ? parseJsonArray(baseDub.editorsJson) : seriesMetadata.editors,
    };

    const payload = await clientPost<{ session: { id: string }; video: { id: string } }>('/uploads/sessions', {
      fileName: fileToUpload.name,
      mimeType: detectVideoMimeType(fileToUpload),
      sizeBytes: fileToUpload.size,
      ...basePayload,
    });

    await uploadWithProgress(
      `${apiUrl}/uploads/sessions/${payload.session.id}/file`,
      fileToUpload,
      onProgress ?? (() => undefined),
    );
    await clientPatch(`/uploads/sessions/${payload.session.id}/complete`);
    await clientPatch(`/videos/${payload.video.id}`, {
      ...basePayload,
      accessLevel: baseDub.accessLevel,
      categoryIds: series.categories?.map((item) => item.category.id) ?? [],
    });
  }

  async function createEpisodeFromSeries(
    fileToUpload: File,
    season: number,
    episode: number,
    nextEpisodeTitle: string,
    nextDubbingLabel: string,
    nextDubbingOrder: number,
    onProgress?: (percent: number) => void,
  ) {
    if (!series) {
      throw new Error('Сериал не найден.');
    }

    const normalizedDubbingLabel = nextDubbingLabel.trim();
    const slug = slugify(`${series.title}-s${season}-e${episode}-${normalizedDubbingLabel || 'voice'}`);
    const categories = series.categories?.map((item) => item.category.id) ?? [];
    const seriesMetadata = buildSeriesMetadataPayload(series);
    const metadataPayload = {
      title: series.title,
      slug,
      parentSeriesId: series.id,
      episodeTitle: nextEpisodeTitle.trim() || undefined,
      seasonNumber: season,
      episodeNumber: episode,
      dubbingLabel: normalizedDubbingLabel || undefined,
      dubbingOrder: nextDubbingOrder,
      originalTitle: seriesMetadata.originalTitle,
      description: seriesMetadata.description,
      metadataPosterUrl: seriesMetadata.metadataPosterUrl,
      releaseYear: seriesMetadata.releaseYear,
      releaseStartText: seriesMetadata.releaseStartText,
      contentType: seriesMetadata.contentType,
      productionStatus: seriesMetadata.productionStatus,
      ageRating: seriesMetadata.ageRating,
      ageRestriction: seriesMetadata.ageRestriction,
      kinopoiskId: seriesMetadata.kinopoiskId,
      imdbId: seriesMetadata.imdbId,
      shikimoriId: seriesMetadata.shikimoriId,
      worldArtId: seriesMetadata.worldArtId,
      mdlId: seriesMetadata.mdlId,
      countries: seriesMetadata.countries,
      genres: seriesMetadata.genres,
      actors: seriesMetadata.actors,
      directors: seriesMetadata.directors,
      writers: seriesMetadata.writers,
      studios: seriesMetadata.studios,
      producers: seriesMetadata.producers,
      operators: seriesMetadata.operators,
      composers: seriesMetadata.composers,
      artists: seriesMetadata.artists,
      editors: seriesMetadata.editors,
    };

    const payload = await clientPost<{ session: { id: string }; video: { id: string } }>('/uploads/sessions', {
      fileName: fileToUpload.name,
      mimeType: detectVideoMimeType(fileToUpload),
      sizeBytes: fileToUpload.size,
      ...metadataPayload,
    });

    await uploadWithProgress(
      `${apiUrl}/uploads/sessions/${payload.session.id}/file`,
      fileToUpload,
      onProgress ?? (() => undefined),
    );
    await clientPatch(`/uploads/sessions/${payload.session.id}/complete`);
    await clientPatch(`/videos/${payload.video.id}`, {
      ...metadataPayload,
      accessLevel: series.accessLevel ?? 'PRIVATE',
      categoryIds: categories,
    });
  }

  async function loadSeries() {
    setLoading(true);
    try {
      const data = await clientGet<SeriesDetails>(`/videos/${publicId}`);
      setSeries(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось загрузить сериал.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSeries();
  }, [publicId]);

  const episodeGroups = useMemo(() => {
    if (!series) {
      return [] as EpisodeGroup[];
    }

    const seasonMap = new Map<string, EpisodeGroup>();
    for (const episode of series.episodes ?? []) {
      const nextSeason = episode.seasonNumber ?? 1;
      const nextEpisode = episode.episodeNumber ?? 1;
      const key = `${nextSeason}:${nextEpisode}`;
      if (!seasonMap.has(key)) {
        seasonMap.set(key, {
          seasonNumber: nextSeason,
          episodeNumber: nextEpisode,
          title: episode.title,
          episodeTitle: episode.episodeTitle,
          dubs: [],
        });
      }
      seasonMap.get(key)!.dubs.push(episode);
    }

    return Array.from(seasonMap.values())
      .map((group) => ({
        ...group,
        dubs: group.dubs.sort((left, right) => (left.dubbingOrder ?? 999) - (right.dubbingOrder ?? 999)),
      }))
      .sort((left, right) => (left.seasonNumber - right.seasonNumber) || (left.episodeNumber - right.episodeNumber));
  }, [series]);

  const availableSeasons = useMemo(() => Array.from(new Set(episodeGroups.map((group) => group.seasonNumber))).sort((a, b) => a - b), [episodeGroups]);
  const seasonEpisodes = useMemo(() => episodeGroups.filter((group) => group.seasonNumber === seasonNumber), [episodeGroups, seasonNumber]);
  const selectedEpisode = useMemo(
    () => seasonEpisodes.find((group) => group.episodeNumber === episodeNumber) ?? seasonEpisodes[0] ?? null,
    [seasonEpisodes, episodeNumber],
  );
  const selectedDub = useMemo(
    () => selectedEpisode?.dubs.find((dub) => dub.id === activeDubId) ?? selectedEpisode?.dubs[0] ?? null,
    [selectedEpisode, activeDubId],
  );
  const totalEpisodesCount = episodeGroups.length;
  const totalDubCount = episodeGroups.reduce((sum, group) => sum + group.dubs.length, 0);

  useEffect(() => {
    if (!availableSeasons.length) {
      return;
    }
    if (!availableSeasons.includes(seasonNumber)) {
      setSeasonNumber(availableSeasons[0]);
    }
  }, [availableSeasons, seasonNumber]);

  useEffect(() => {
    if (!selectedEpisode) {
      return;
    }
    if (!selectedEpisode.dubs.some((dub) => dub.id === activeDubId)) {
      setActiveDubId(selectedEpisode.dubs[0]?.id ?? null);
    }
  }, [selectedEpisode, activeDubId]);

  useEffect(() => {
    if (!selectedEpisode) {
      return;
    }
    setEpisodeNumber(selectedEpisode.episodeNumber);
  }, [selectedEpisode?.episodeNumber]);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  function onBulkFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) {
      return;
    }
    setBulkItems((current) => {
      const startOrder = (selectedEpisode?.dubs.at(-1)?.dubbingOrder ?? selectedEpisode?.dubs.length ?? 0) + current.length + 1;
      const nextItems = files.map((bulkFile, index) => ({
        id: `${Date.now()}-${bulkFile.name}-${index}`,
        file: bulkFile,
        dubbingLabel: bulkFile.name.replace(/\.[^.]+$/, ''),
        dubbingOrder: String(startOrder + index),
        progress: 0,
        status: 'pending' as const,
      }));
      return [...current, ...nextItems];
    });
    event.target.value = '';
  }

  function onBulkEpisodeFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) {
      return;
    }

    setBulkEpisodeItems((current) => {
      const startSeason = Number(episodeQueueSeason || '1');
      const startEpisode = Number(episodeQueueStart || '1') + current.length;
      const startOrder = Number(episodeQueueOrder || '0');
      const nextItems = files.map((bulkFile, index) => {
        const resolvedEpisode = startEpisode + index;
        return {
          id: `${Date.now()}-${bulkFile.name}-${index}`,
          file: bulkFile,
          seasonNumber: String(startSeason),
          episodeNumber: String(resolvedEpisode),
          episodeTitle: bulkFile.name.replace(/\.[^.]+$/, ''),
          dubbingLabel: episodeQueueDubbing || (selectedDub?.dubbingLabel ?? ''),
          dubbingOrder: String(startOrder),
          progress: 0,
          status: 'pending' as const,
        };
      });
      return [...current, ...nextItems];
    });

    event.target.value = '';
  }

  async function quickAddDub(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!series || !selectedEpisode || !selectedDub || !file) {
      setMessage('Выбери эпизод, озвучку-основу и файл для нового дубляжа.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setMessage('Создаём новый дубляж...');

    try {
      await createDubFromBase(selectedDub, file, newDubbingLabel.trim(), Number(newDubbingOrder || '0'), setUploadProgress);

      setMessage('Новый дубляж добавлен и поставлен в очередь обработки.');
      setFile(null);
      setNewDubbingLabel('');
      setNewDubbingOrder(String((selectedEpisode.dubs.at(-1)?.dubbingOrder ?? selectedEpisode.dubs.length) + 1));
      await loadSeries();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось добавить дубляж.');
    } finally {
      setUploading(false);
    }
  }

  async function uploadBulkDubs() {
    if (!selectedDub || !bulkItems.length) {
      setMessage('Добавь хотя бы один файл в массовую загрузку.');
      return;
    }

    setBulkUploading(true);
    setMessage('Массовая загрузка дубляжей запущена...');

    for (const item of bulkItems) {
      setBulkItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, status: 'uploading', progress: 0, message: undefined } : entry,
        ),
      );

      try {
        await createDubFromBase(selectedDub, item.file, item.dubbingLabel.trim(), Number(item.dubbingOrder || '0'), (percent) => {
          setBulkItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, progress: percent } : entry)));
        });
        setBulkItems((current) =>
          current.map((entry) => (entry.id === item.id ? { ...entry, status: 'done', progress: 100, message: 'Готово' } : entry)),
        );
      } catch (error) {
        setBulkItems((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: 'error', message: error instanceof Error ? error.message : 'Ошибка загрузки' }
              : entry,
          ),
        );
      }
    }

    setBulkUploading(false);
    await loadSeries();
    setMessage('Массовая загрузка завершена. Проверь статусы по строкам.');
  }

  async function uploadBulkEpisodes() {
    if (!bulkEpisodeItems.length) {
      setMessage('Добавь хотя бы один файл в очередь серий.');
      return;
    }

    setBulkEpisodeUploading(true);
    setMessage('Массовое добавление серий запущено...');

    for (const item of bulkEpisodeItems) {
      setBulkEpisodeItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, status: 'uploading', progress: 0, message: undefined } : entry,
        ),
      );

      try {
        await createEpisodeFromSeries(
          item.file,
          Number(item.seasonNumber || '1'),
          Number(item.episodeNumber || '1'),
          item.episodeTitle,
          item.dubbingLabel,
          Number(item.dubbingOrder || '0'),
          (percent) => {
            setBulkEpisodeItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, progress: percent } : entry)));
          },
        );
        setBulkEpisodeItems((current) =>
          current.map((entry) => (entry.id === item.id ? { ...entry, status: 'done', progress: 100, message: 'Готово' } : entry)),
        );
      } catch (error) {
        setBulkEpisodeItems((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: 'error', message: error instanceof Error ? error.message : 'Ошибка загрузки' }
              : entry,
          ),
        );
      }
    }

    setBulkEpisodeUploading(false);
    await loadSeries();
    setMessage('Массовое добавление серий завершено. Проверь статусы обработки в таблице видео.');
  }

  async function moderateDub(id: string, status: 'READY' | 'HIDDEN') {
    setActingId(id);
    try {
      await clientPatch(`/videos/${id}/moderate`, {
        status,
        moderationNotes: status === 'READY' ? 'Опубликовано из менеджера эпизодов' : 'Скрыто из менеджера эпизодов',
      });
      await loadSeries();
      setMessage(status === 'READY' ? 'Озвучка опубликована.' : 'Озвучка скрыта.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось изменить статус озвучки.');
    } finally {
      setActingId(null);
    }
  }

  async function hardDeleteDub(id: string, title: string) {
    if (!window.confirm(`Полностью удалить озвучку "${title}"?`)) {
      return;
    }
    setActingId(id);
    try {
      await clientDelete(`/videos/${id}/permanent`);
      await loadSeries();
      setMessage('Озвучка удалена.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось удалить озвучку.');
    } finally {
      setActingId(null);
    }
  }

  if (loading) {
    return <div className="app-panel rounded-[2rem] p-8 text-sm text-slate-500">Загружаем менеджер эпизодов...</div>;
  }

  if (!series) {
    return <div className="rounded-[2rem] border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">{message ?? 'Сериал не найден.'}</div>;
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-6">
        <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="max-w-3xl">
              <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-400">Студия эпизодов</div>
              <h2 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">{series.title}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                Управляй сезонами, сериями и всеми доступными озвучками из одного production-экрана: выбирай активный эпизод, публикуй дубляжи и массово догружай новые версии.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="/admin/videos"
                  className="rounded-full border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/[0.1]"
                >
                  Назад к реестру
                </a>
              </div>
            </div>
            <div className="app-grid-auto">
              {[
                ['Сезоны', availableSeasons.length],
                ['Эпизоды', totalEpisodesCount],
                ['Озвучки', totalDubCount],
                ['Текущая серия', selectedEpisode ? `S${selectedEpisode.seasonNumber}E${selectedEpisode.episodeNumber}` : '—'],
              ].map(([label, value]) => (
                <div key={label} className="app-kpi text-white">
                  <div className="text-xs uppercase tracking-[0.18em] text-slate-400">{label}</div>
                  <div className="mt-4 text-3xl font-semibold">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="app-panel rounded-[2rem] p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-[180px_280px_minmax(0,1fr)]">
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Сезон</span>
            <select
              value={seasonNumber}
              onChange={(event) => setSeasonNumber(Number(event.target.value))}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
            >
              {availableSeasons.map((season) => (
                <option key={season} value={season}>
                  Сезон {season}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Серия</span>
            <select
              value={episodeNumber}
              onChange={(event) => setEpisodeNumber(Number(event.target.value))}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
            >
              {seasonEpisodes.map((episode) => (
                <option key={`${episode.seasonNumber}-${episode.episodeNumber}`} value={episode.episodeNumber}>
                  Серия {episode.episodeNumber}
                  {episode.episodeTitle ? ` • ${episode.episodeTitle}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            {selectedEpisode ? (
              <>
                <div className="font-medium text-slate-900">
                  S{selectedEpisode.seasonNumber}E{selectedEpisode.episodeNumber} • {selectedEpisode.episodeTitle || selectedEpisode.title}
                </div>
                <div className="mt-2">Озвучек у серии: {selectedEpisode.dubs.length}</div>
                <div className="mt-2 text-xs uppercase tracking-[0.16em] text-slate-400">
                  {selectedDub ? `Активная озвучка: ${selectedDub.dubbingLabel || `#${selectedDub.dubbingOrder ?? 0}`}` : 'Выбери озвучку'}
                </div>
              </>
            ) : (
              'У выбранного сезона пока нет серий.'
            )}
          </div>
        </div>
        </div>

        {selectedEpisode ? (
          <div className="grid gap-8 xl:grid-cols-[1.15fr_0.85fr]">
            <div className="grid gap-5">
              <div className="app-panel rounded-[1.75rem] p-5">
                <div className="mb-4 text-xs uppercase tracking-[0.18em] text-slate-400">Озвучки серии</div>
                <div className="flex flex-wrap gap-3">
                {selectedEpisode.dubs.map((dub) => (
                  <button
                    key={dub.id}
                    type="button"
                    onClick={() => setActiveDubId(dub.id)}
                    className={`rounded-full px-4 py-2.5 text-sm font-medium transition ${
                      selectedDub?.id === dub.id
                        ? 'bg-slate-950 text-white shadow-[0_12px_24px_rgba(15,23,42,0.16)]'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-950 hover:text-slate-950'
                    }`}
                  >
                    {dub.dubbingLabel || `Озвучка ${dub.dubbingOrder ?? 0}`}
                  </button>
                ))}
              </div>
              </div>

              {selectedDub ? (
                <div className="app-panel rounded-[1.75rem] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Активная озвучка</div>
                      <div className="mt-2 text-xl font-semibold text-slate-950">{selectedDub.dubbingLabel || `Озвучка ${selectedDub.dubbingOrder ?? 0}`}</div>
                      <div className="mt-2 text-sm text-slate-500">
                        Статус: <span className="font-medium text-slate-900">{selectedDub.status}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href="#"
                        onClick={(event) => {
                          event.preventDefault();
                          window.open(`/videos/${selectedDub.publicId}`, '_blank', 'noopener,noreferrer');
                        }}
                        className="inline-flex items-center gap-2 rounded-full bg-sky-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-sky-400"
                      >
                        <PlayCircle className="h-4 w-4" />
                        Открыть
                      </a>
                      <button
                        type="button"
                        onClick={() => void moderateDub(selectedDub.id, 'READY')}
                        disabled={actingId === selectedDub.id}
                        className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        {actingId === selectedDub.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
                        Публиковать
                      </button>
                      <button
                        type="button"
                        onClick={() => void moderateDub(selectedDub.id, 'HIDDEN')}
                        disabled={actingId === selectedDub.id}
                        className="inline-flex items-center gap-2 rounded-full bg-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed"
                      >
                        <EyeOff className="h-4 w-4" />
                        Скрыть
                      </button>
                      <button
                        type="button"
                        onClick={() => void hardDeleteDub(selectedDub.id, selectedDub.dubbingLabel || selectedDub.title)}
                        disabled={actingId === selectedDub.id}
                        className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        <Trash2 className="h-4 w-4" />
                        Удалить
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3 md:grid-cols-2">
                    {[
                      ['Видео', selectedDub.title],
                      ['Эпизод', selectedDub.episodeTitle || selectedEpisode.title],
                      ['Сезон / серия', `${selectedEpisode.seasonNumber} / ${selectedEpisode.episodeNumber}`],
                      ['Порядок озвучки', String(selectedDub.dubbingOrder ?? 0)],
                    ].map(([label, value]) => (
                        <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                          <div className="text-xs uppercase tracking-[0.16em] text-slate-400">{label}</div>
                          <div className="mt-2 text-sm font-medium text-slate-900">{value}</div>
                        </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <form onSubmit={quickAddDub} className="app-panel rounded-[1.75rem] p-5">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Быстрое добавление дубляжа</div>
              <h3 className="mt-2 text-xl font-semibold text-slate-950">Новая озвучка без повторного заполнения формы</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Мы возьмём метаданные текущего эпизода и создадим новый видеовариант только с другой озвучкой.
              </p>

              <div className="mt-5 grid gap-4">
                <label className="grid gap-2 text-sm">
                  <span className="font-medium text-slate-700">Файл видео</span>
                  <input type="file" accept={SUPPORTED_VIDEO_ACCEPT} onChange={onFileChange} className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950" />
                </label>
                <label className="grid gap-2 text-sm">
                  <span className="font-medium text-slate-700">Название озвучки</span>
                  <input
                    value={newDubbingLabel}
                    onChange={(event) => setNewDubbingLabel(event.target.value)}
                    placeholder="AniLibria, StudioBand, дубляж 4"
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                  />
                </label>
                <label className="grid gap-2 text-sm">
                  <span className="font-medium text-slate-700">Порядок</span>
                  <input
                    value={newDubbingOrder}
                    onChange={(event) => setNewDubbingOrder(event.target.value.replace(/[^\d]/g, '') || '0')}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                  />
                </label>
              </div>

              <div className="mt-5 rounded-[1.25rem] bg-slate-100 px-4 py-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">Прогресс загрузки</span>
                  <span className="text-slate-500">{uploadProgress}%</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                  <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={uploading || !selectedDub}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {uploading ? 'Добавляем...' : 'Добавить дубляж'}
                </button>
                <div className="text-sm text-slate-500">
                  {selectedDub ? `Основа: ${selectedDub.title} • ${selectedDub.episodeTitle || 'без названия серии'}` : 'Выбери эпизод и озвучку.'}
                </div>
              </div>
            </form>
          </div>
        ) : null}

        {selectedEpisode ? (
          <div className="app-panel rounded-[1.75rem] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Массовое добавление</div>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Несколько озвучек за один проход</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Выбери сразу несколько файлов, отредактируй названия озвучек и порядки, затем отправь всю очередь в выбранную серию.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800">
                <Upload className="h-4 w-4" />
                Добавить файлы
                <input type="file" accept={SUPPORTED_VIDEO_ACCEPT} multiple onChange={onBulkFilesChange} className="hidden" />
              </label>
            </div>

            {bulkItems.length ? (
              <div className="mt-5 overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.16em] text-slate-400">
                    <tr>
                      <th className="px-3 py-3">Файл</th>
                      <th className="px-3 py-3">Озвучка</th>
                      <th className="px-3 py-3">Порядок</th>
                      <th className="px-3 py-3">Прогресс</th>
                      <th className="px-3 py-3">Статус</th>
                      <th className="px-3 py-3">Действие</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bulkItems.map((item) => (
                      <tr key={item.id} className="border-b border-slate-100">
                        <td className="px-3 py-3 text-slate-700">{item.file.name}</td>
                        <td className="px-3 py-3">
                          <input
                            value={item.dubbingLabel}
                            onChange={(event) =>
                              setBulkItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, dubbingLabel: event.target.value } : entry)))
                            }
                            disabled={bulkUploading}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            value={item.dubbingOrder}
                            onChange={(event) =>
                              setBulkItems((current) =>
                                current.map((entry) =>
                                  entry.id === item.id ? { ...entry, dubbingOrder: event.target.value.replace(/[^\d]/g, '') || '0' } : entry,
                                ),
                              )
                            }
                            disabled={bulkUploading}
                            className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <div className="w-32 rounded-full bg-slate-100">
                            <div className="h-2 rounded-full bg-sky-500 transition-all" style={{ width: `${item.progress}%` }} />
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-600">{item.message || item.status}</td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setBulkItems((current) => current.filter((entry) => entry.id !== item.id))}
                            disabled={bulkUploading}
                            className="rounded-full bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                Пока очередь пустая. Добавь несколько видеофайлов для этой серии.
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void uploadBulkDubs()}
                disabled={bulkUploading || !bulkItems.length || !selectedDub}
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {bulkUploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {bulkUploading ? 'Загружаем очередь...' : 'Загрузить все дубляжи'}
              </button>
              <div className="text-sm text-slate-500">
                {selectedDub ? `Серия ${selectedEpisode.episodeNumber}, основа метаданных: ${selectedDub.title}` : 'Сначала выбери эпизод.'}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-8 rounded-[1.75rem] border border-dashed border-slate-200 bg-slate-50 p-8 text-sm text-slate-500">
            У сериала пока нет эпизодов. Загрузи первую серию через реестр видео.
          </div>
        )}

        <div className="mt-8 app-panel rounded-[1.75rem] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Быстрое добавление серий</div>
              <h3 className="mt-2 text-xl font-semibold text-slate-950">Пачка эпизодов одного сезона</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Выбери несколько видеофайлов, задай стартовый номер серии и общую озвучку. Система сама создаст подряд несколько эпизодов одного сериала.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800">
              <Upload className="h-4 w-4" />
              Добавить файлы серий
              <input type="file" accept={SUPPORTED_VIDEO_ACCEPT} multiple onChange={onBulkEpisodeFilesChange} className="hidden" />
            </label>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-4">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Сезон</span>
              <input
                value={episodeQueueSeason}
                onChange={(event) => setEpisodeQueueSeason(event.target.value.replace(/[^\d]/g, '') || '1')}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Стартовая серия</span>
              <input
                value={episodeQueueStart}
                onChange={(event) => setEpisodeQueueStart(event.target.value.replace(/[^\d]/g, '') || '1')}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Озвучка по умолчанию</span>
              <input
                value={episodeQueueDubbing}
                onChange={(event) => setEpisodeQueueDubbing(event.target.value)}
                placeholder={selectedDub?.dubbingLabel || 'AniLibria, дубляж, субтитры'}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Порядок озвучки</span>
              <input
                value={episodeQueueOrder}
                onChange={(event) => setEpisodeQueueOrder(event.target.value.replace(/[^\d]/g, '') || '0')}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
          </div>

          {bulkEpisodeItems.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.16em] text-slate-400">
                  <tr>
                    <th className="px-3 py-3">Файл</th>
                    <th className="px-3 py-3">Сезон</th>
                    <th className="px-3 py-3">Серия</th>
                    <th className="px-3 py-3">Название серии</th>
                    <th className="px-3 py-3">Озвучка</th>
                    <th className="px-3 py-3">Прогресс</th>
                    <th className="px-3 py-3">Статус</th>
                    <th className="px-3 py-3">Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {bulkEpisodeItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-3 text-slate-700">{item.file.name}</td>
                      <td className="px-3 py-3">
                        <input
                          value={item.seasonNumber}
                          onChange={(event) =>
                            setBulkEpisodeItems((current) =>
                              current.map((entry) =>
                                entry.id === item.id ? { ...entry, seasonNumber: event.target.value.replace(/[^\d]/g, '') || '1' } : entry,
                              ),
                            )
                          }
                          disabled={bulkEpisodeUploading}
                          className="w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          value={item.episodeNumber}
                          onChange={(event) =>
                            setBulkEpisodeItems((current) =>
                              current.map((entry) =>
                                entry.id === item.id ? { ...entry, episodeNumber: event.target.value.replace(/[^\d]/g, '') || '1' } : entry,
                              ),
                            )
                          }
                          disabled={bulkEpisodeUploading}
                          className="w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          value={item.episodeTitle}
                          onChange={(event) =>
                            setBulkEpisodeItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, episodeTitle: event.target.value } : entry)))
                          }
                          disabled={bulkEpisodeUploading}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="grid gap-2">
                          <input
                            value={item.dubbingLabel}
                            onChange={(event) =>
                              setBulkEpisodeItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, dubbingLabel: event.target.value } : entry)))
                            }
                            disabled={bulkEpisodeUploading}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                          />
                          <input
                            value={item.dubbingOrder}
                            onChange={(event) =>
                              setBulkEpisodeItems((current) =>
                                current.map((entry) =>
                                  entry.id === item.id ? { ...entry, dubbingOrder: event.target.value.replace(/[^\d]/g, '') || '0' } : entry,
                                ),
                              )
                            }
                            disabled={bulkEpisodeUploading}
                            className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none transition focus:border-sky-400 disabled:bg-slate-100"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="w-32 rounded-full bg-slate-100">
                          <div className="h-2 rounded-full bg-sky-500 transition-all" style={{ width: `${item.progress}%` }} />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{item.message || item.status}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setBulkEpisodeItems((current) => current.filter((entry) => entry.id !== item.id))}
                          disabled={bulkEpisodeUploading}
                          className="rounded-full bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
              Очередь серий пустая. Выбери несколько файлов, и мы автоматически разложим их по последовательным номерам эпизодов.
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void uploadBulkEpisodes()}
              disabled={bulkEpisodeUploading || !bulkEpisodeItems.length}
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {bulkEpisodeUploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {bulkEpisodeUploading ? 'Загружаем серии...' : 'Загрузить все серии'}
            </button>
            <div className="text-sm text-slate-500">
              Сериал: {series.title}. Новые серии и озвучки наследуют метаданные, постер и описание от контейнера сериала, а не от первой доступной озвучки.
            </div>
          </div>
        </div>

        {message ? <div className="mt-6 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">{message}</div> : null}
      </section>
    </div>
  );
}
