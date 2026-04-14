'use client';

import { Ban, CheckCheck, ChevronLeft, ChevronRight, CircleAlert, Copy, EyeOff, FolderTree, Globe2, ImagePlus, Info, LoaderCircle, PlayCircle, Rows3, Search, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { clientDelete, clientPatch, getStoredAccessToken, useAuthSession } from '../lib/auth';
import { copyToClipboard } from '../lib/clipboard';
import { buildClientPlayerEmbedUrl, getClientApiUrl } from '../lib/public-urls';
import { VideoCategoryModal } from './video-category-modal';
import { VideoInfoModal } from './video-info-modal';
import { VideoGeoModal } from './video-geo-modal';
import { VideoMetadataModal } from './video-metadata-modal';
import { VideoPosterModal } from './video-poster-modal';
import { VideoPreviewModal } from './video-preview-modal';

type VideoRow = {
  id: string;
  publicId: string;
  title: string;
  slug: string;
  episodeTitle?: string | null;
  dubbingLabel?: string | null;
  dubbingOrder?: number | null;
  isSeriesContainer?: boolean;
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
  createdAt: string;
  publishedAt?: string | null;
  durationSeconds?: number | null;
  geoBlockedEpisodesText?: string | null;
  sourceMimeType?: string | null;
  primaryPosterUrl?: string | null;
  owner?: { name?: string | null; email?: string | null };
  parentSeries?: { title?: string | null; publicId?: string | null } | null;
  _count?: { views: number };
  categories?: Array<{ category: { id: string; name: string } }>;
  variants?: Array<{ label: string; manifestType?: string | null; width?: number; height?: number }>;
  embedSettings?: { allowedDomainsJson?: unknown; geoBlockedCountriesJson?: unknown } | null;
  processingJobs?: Array<{
    status: string;
    payload?: {
      progressPercent?: number;
      progressStage?: string;
      failedMessage?: string;
    } | null;
    lastError?: string | null;
  }>;
};

const accessLabels: Record<string, string> = {
  PUBLIC: 'Публичное',
  UNLISTED: 'По ссылке',
  PRIVATE: 'Приватное',
  ROLE_RESTRICTED: 'По ролям',
  PASSWORD_PROTECTED: 'По паролю',
  DOMAIN_RESTRICTED: 'По домену',
};

const ACCESS_LEVEL_OPTIONS = ['PUBLIC', 'UNLISTED', 'PRIVATE', 'DOMAIN_RESTRICTED', 'ROLE_RESTRICTED', 'PASSWORD_PROTECTED'] as const;

const statusLabels: Record<string, string> = {
  UPLOADED: 'Загружено',
  QUEUED: 'В очереди',
  PROCESSING: 'Обработка',
  READY: 'Готово',
  FAILED: 'Ошибка',
  BLOCKED: 'Заблокировано',
  HIDDEN: 'Скрыто',
  DELETED: 'Удалено',
};

const statusStyles: Record<string, string> = {
  READY: 'bg-emerald-100 text-emerald-800',
  QUEUED: 'bg-amber-100 text-amber-800',
  PROCESSING: 'bg-sky-100 text-sky-800',
  UPLOADED: 'bg-slate-100 text-slate-700',
  FAILED: 'bg-rose-100 text-rose-700',
  BLOCKED: 'bg-rose-100 text-rose-700',
  HIDDEN: 'bg-slate-200 text-slate-700',
  DELETED: 'bg-slate-200 text-slate-500',
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

async function copyIframeCode(video: VideoRow) {
  if (video.status !== 'READY') {
    throw new Error('Iframe-код будет доступен после завершения обработки и публикации видео.');
  }

  if (!['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'].includes(video.accessLevel)) {
    throw new Error('Для приватных видео iframe-код становится доступен после смены типа доступа или отдельной настройки embed.');
  }

  const response = await fetch(`${getClientApiUrl()}/player/${video.publicId}`);
  if (!response.ok) {
    throw new Error(await response.text());
  }

  const config = await response.json();
  await copyToClipboard(config.embed?.iframeCode ?? '');
}

function qualityLabel(video: VideoRow) {
  if (video.isSeriesContainer) {
    return 'Сериал';
  }

  if (video.variants?.length) {
    const labels = Array.from(
      new Set(
        video.variants
          .map((variant) => variant.label?.trim())
          .filter((label): label is string => Boolean(label)),
      ),
    );

    return labels.length ? labels.join(', ') : 'Источник';
  }

  if (['UPLOADED', 'QUEUED', 'PROCESSING'].includes(video.status)) {
    return 'Обработка...';
  }

  if (video.sourceMimeType) {
    return `${video.sourceMimeType.replace('video/', '').toUpperCase()} (исходник)`;
  }

  return 'Источник';
}

function getProcessingState(video: VideoRow) {
  const job = video.processingJobs?.[0];
  const payload = job?.payload;
  const progressPercent = Math.max(0, Math.min(100, Number(payload?.progressPercent ?? 0)));
  const progressStage =
    payload?.progressStage ||
    (video.status === 'QUEUED'
      ? 'Ожидает свободный worker'
      : video.status === 'PROCESSING'
        ? 'Идёт обработка'
        : video.status === 'UPLOADED'
          ? 'Исходник загружен'
          : null);

  return {
    progressPercent,
    progressStage,
    failedMessage: payload?.failedMessage || job?.lastError || null,
  };
}

function canPublishVideo(video: VideoRow) {
  const hasMp4Variants = video.variants?.some((variant) => variant.manifestType === 'MP4') ?? false;
  const hasHlsVariants = video.variants?.some((variant) => variant.manifestType === 'HLS') ?? false;
  return hasMp4Variants && hasHlsVariants;
}

function formatDate(value: string) {
  const date = new Date(value);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = String(date.getUTCFullYear()).slice(-2);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day}.${month}.${year}\n${hours}:${minutes}`;
}

function buildEpisodeManagerHref(video: VideoRow) {
  if (video.isSeriesContainer) {
    return `/admin/videos/${video.publicId}/episodes`;
  }

  if (video.parentSeries?.publicId) {
    return `/admin/videos/${video.parentSeries.publicId}/episodes?season=${video.seasonNumber ?? 1}&episode=${video.episodeNumber ?? 1}`;
  }

  return null;
}

export function VideoTable({
  videos,
  mode = 'catalog',
  onHardDeleted,
  onModerated,
}: {
  videos: VideoRow[];
  mode?: 'catalog' | 'admin' | 'dashboard';
  onHardDeleted?: (videoId: string) => void;
  onModerated?: () => void;
}) {
  const { session } = useAuthSession();
  const apiUrl = getClientApiUrl();
  const [selectedVideo, setSelectedVideo] = useState<VideoRow | null>(null);
  const [copyState, setCopyState] = useState<string | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [accessUpdatingId, setAccessUpdatingId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewMessage, setPreviewMessage] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [geoVideo, setGeoVideo] = useState<VideoRow | null>(null);
  const [metadataVideo, setMetadataVideo] = useState<VideoRow | null>(null);
  const [posterVideo, setPosterVideo] = useState<VideoRow | null>(null);
  const [categoryVideo, setCategoryVideo] = useState<VideoRow | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | string>('ALL');
  const [accessFilter, setAccessFilter] = useState<'ALL' | string>('ALL');
  const [layout, setLayout] = useState<'table' | 'cards'>('table');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const visibleVideos = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return videos.filter((video) => {
      const matchesStatus = statusFilter === 'ALL' ? true : video.status === statusFilter;
      const matchesAccess = accessFilter === 'ALL' ? true : video.accessLevel === accessFilter;
      const haystack = [
        video.title,
        video.originalTitle,
        video.slug,
        video.owner?.email,
        video.owner?.name,
        video.parentSeries?.title,
        video.episodeTitle,
        video.dubbingLabel,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
      return matchesStatus && matchesAccess && matchesQuery;
    });
  }, [accessFilter, query, statusFilter, videos]);

  const availableStatuses = useMemo(() => Array.from(new Set(videos.map((video) => video.status))).sort(), [videos]);
  const availableAccessLevels = useMemo(() => Array.from(new Set(videos.map((video) => video.accessLevel))).sort(), [videos]);
  const selectedVideos = useMemo(() => visibleVideos.filter((video) => selectedIds.includes(video.id)), [selectedIds, visibleVideos]);
  const totalPages = Math.max(1, Math.ceil(visibleVideos.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedVideos = useMemo(() => visibleVideos.slice((safePage - 1) * pageSize, safePage * pageSize), [pageSize, safePage, visibleVideos]);
  const allPageSelected = pagedVideos.length > 0 && pagedVideos.every((video) => selectedIds.includes(video.id));
  const canAdminActions = mode === 'admin' && session.hasAdminAccess;
  const canManageEpisodeTree = canAdminActions;

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, accessFilter, pageSize]);

  useEffect(() => {
    setSelectedIds((current) => current.filter((id) => visibleVideos.some((video) => video.id === id)));
  }, [visibleVideos]);

  async function handleCopy(video: VideoRow) {
    setCopyingId(video.id);
    try {
      await copyIframeCode(video);
      setCopyState(`Iframe-код для "${video.title}" скопирован.`);
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось получить iframe-код.');
    } finally {
      setCopyingId(null);
      window.setTimeout(() => setCopyState(null), 2400);
    }
  }

  async function handlePreview(video: VideoRow) {
    setPreviewOpen(true);
    setPreviewTitle(video.title);
    setPreviewUrl(null);
    setPreviewMessage(null);
    setPreviewLoading(true);

    try {
      if (video.status === 'READY' && ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'].includes(video.accessLevel)) {
        setPreviewUrl(buildClientPlayerEmbedUrl(video.publicId));
        return;
      }

      if (!session.isAuthenticated) {
        if (video.status !== 'READY') {
          setPreviewMessage('Предпросмотр станет доступен после завершения обработки и публикации.');
          return;
        }

        if (!['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'].includes(video.accessLevel)) {
          setPreviewMessage('Для предпросмотра этого видео нужно войти в систему с правами владельца или администратора.');
          return;
        }

        setPreviewUrl(buildClientPlayerEmbedUrl(video.publicId));
        return;
      }

      const token = getStoredAccessToken();
      const response = await fetch(`${apiUrl}/player/${video.publicId}/preview`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const data = await response.json();
      setPreviewUrl(data.ready ? data.url : null);
      setPreviewMessage(data.ready ? null : data.message);
    } catch (error) {
      setPreviewMessage(error instanceof Error ? error.message : 'Не удалось открыть предпросмотр.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleAccessLevelChange(
    video: VideoRow,
    accessLevel: 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'ROLE_RESTRICTED' | 'PASSWORD_PROTECTED' | 'DOMAIN_RESTRICTED',
  ) {
    if (video.accessLevel === accessLevel) {
      return;
    }

    setAccessUpdatingId(video.id);
    try {
      await clientPatch(`/videos/${video.id}`, { accessLevel });
      setCopyState(`Доступ для "${video.title}" изменён: ${accessLabels[accessLevel] ?? accessLevel}.`);
      onModerated?.();
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось изменить доступ к видео.');
    } finally {
      setAccessUpdatingId(null);
      window.setTimeout(() => setCopyState(null), 2600);
    }
  }

  async function handleHardDelete(video: VideoRow) {
    const confirmed = window.confirm(`Полностью удалить видео "${video.title}"?\n\nЭто действие удалит запись из базы и попытается очистить связанные файлы из storage.`);
    if (!confirmed) {
      return;
    }

    setDeletingId(video.id);
    try {
      await clientDelete(`/videos/${video.id}/permanent`);
      setCopyState(`Видео "${video.title}" удалено полностью.`);
      onHardDeleted?.(video.id);
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось полностью удалить видео.');
    } finally {
      setDeletingId(null);
      window.setTimeout(() => setCopyState(null), 2600);
    }
  }

  async function handleModerate(video: VideoRow, status: 'READY' | 'HIDDEN' | 'BLOCKED') {
    setModeratingId(video.id);
    try {
      await clientPatch(`/videos/${video.id}/moderate`, {
        status,
        moderationNotes:
          status === 'READY'
            ? 'Опубликовано из админской панели'
            : status === 'HIDDEN'
              ? 'Скрыто из админской панели'
              : 'Заблокировано из админской панели',
      });
      setCopyState(
        status === 'READY'
          ? `Видео "${video.title}" опубликовано.`
          : status === 'HIDDEN'
            ? `Видео "${video.title}" скрыто.`
            : `Видео "${video.title}" заблокировано.`,
      );
      onModerated?.();
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось изменить статус видео.');
    } finally {
      setModeratingId(null);
      window.setTimeout(() => setCopyState(null), 2600);
    }
  }

  function toggleSelection(videoId: string) {
    setSelectedIds((current) => (current.includes(videoId) ? current.filter((id) => id !== videoId) : [...current, videoId]));
  }

  function togglePageSelection() {
    if (allPageSelected) {
      setSelectedIds((current) => current.filter((id) => !pagedVideos.some((video) => video.id === id)));
      return;
    }
    setSelectedIds((current) => Array.from(new Set([...current, ...pagedVideos.map((video) => video.id)])));
  }

  async function handleBulkModerate(status: 'READY' | 'HIDDEN' | 'BLOCKED') {
    if (!selectedVideos.length) {
      return;
    }
    setBulkLoading(true);
    try {
      for (const video of selectedVideos) {
        await clientPatch(`/videos/${video.id}/moderate`, {
          status,
          moderationNotes:
            status === 'READY'
              ? 'Массовая публикация из админской панели'
              : status === 'HIDDEN'
                ? 'Массовое скрытие из админской панели'
                : 'Массовая блокировка из админской панели',
        });
      }
      setSelectedIds([]);
      setCopyState(
        status === 'READY'
          ? `Опубликовано: ${selectedVideos.length}`
          : status === 'HIDDEN'
            ? `Скрыто: ${selectedVideos.length}`
            : `Заблокировано: ${selectedVideos.length}`,
      );
      onModerated?.();
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось выполнить массовое действие.');
    } finally {
      setBulkLoading(false);
      window.setTimeout(() => setCopyState(null), 2600);
    }
  }

  async function handleBulkDelete() {
    if (!selectedVideos.length) {
      return;
    }
    if (!window.confirm(`Полностью удалить выбранные видео: ${selectedVideos.length}?`)) {
      return;
    }
    setBulkLoading(true);
    try {
      for (const video of selectedVideos) {
        await clientDelete(`/videos/${video.id}/permanent`);
        onHardDeleted?.(video.id);
      }
      setSelectedIds([]);
      setCopyState(`Полностью удалено: ${selectedVideos.length}`);
    } catch (error) {
      setCopyState(error instanceof Error ? error.message : 'Не удалось удалить выбранные видео.');
    } finally {
      setBulkLoading(false);
      window.setTimeout(() => setCopyState(null), 2600);
    }
  }

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_28px_90px_rgba(15,23,42,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">
              {mode === 'admin' ? 'Операционный реестр' : mode === 'dashboard' ? 'Личная библиотека' : 'Видеотека'}
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-950">{visibleVideos.length} видео в таблице</div>
          </div>
          <div className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-500">
            Иконка <Info className="mx-1 inline h-4 w-4" /> открывает детальную карточку видео
          </div>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-4 sm:px-5">
          <div className="grid gap-3 xl:grid-cols-[minmax(260px,1.3fr)_180px_200px_auto]">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск по названию, slug, владельцу, серии или озвучке"
                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-sky-400"
            >
              <option value="ALL">Все статусы</option>
              {availableStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status] ?? status}
                </option>
              ))}
            </select>
            <select
              value={accessFilter}
              onChange={(event) => setAccessFilter(event.target.value)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-sky-400"
            >
              <option value="ALL">Все типы доступа</option>
              {availableAccessLevels.map((accessLevel) => (
                <option key={accessLevel} value={accessLevel}>
                  {accessLabels[accessLevel] ?? accessLevel}
                </option>
              ))}
            </select>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setLayout('table')}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${layout === 'table' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                Таблица
              </button>
              <button
                type="button"
                onClick={() => setLayout('cards')}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${layout === 'cards' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                Карточки
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-white px-3 py-1.5">Найдено: {visibleVideos.length}</span>
              <span className="rounded-full bg-white px-3 py-1.5">Выбрано: {selectedVideos.length}</span>
              <span className="rounded-full bg-white px-3 py-1.5">Страница: {safePage}/{totalPages}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={String(pageSize)}
                onChange={(event) => setPageSize(Number(event.target.value))}
                className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition focus:border-sky-400"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} на страницу
                  </option>
                ))}
              </select>
              {canAdminActions && selectedVideos.length ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleBulkModerate('READY')}
                    disabled={bulkLoading}
                    className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Опубликовать
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkModerate('HIDDEN')}
                    disabled={bulkLoading}
                    className="rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Скрыть
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkModerate('BLOCKED')}
                    disabled={bulkLoading}
                    className="rounded-full bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Блокировать
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkDelete()}
                    disabled={bulkLoading}
                    className="rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Удалить
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className={`${layout === 'cards' ? 'hidden' : 'hidden xl:block'} min-w-0 overflow-x-auto`}>
          <table className="min-w-[1280px] w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-[0.18em] text-slate-500">
              <tr>
                {canAdminActions ? (
                  <th className="sticky left-0 z-20 w-12 bg-slate-50 px-4 py-4">
                    <input type="checkbox" checked={allPageSelected} onChange={togglePageSelection} />
                  </th>
                ) : null}
                <th className={`sticky z-20 bg-slate-50 px-4 py-4 ${canAdminActions ? 'left-12' : 'left-0'}`}>Добавлен</th>
                <th className={`sticky z-20 bg-slate-50 px-3 py-4 ${canAdminActions ? 'left-[124px]' : 'left-[112px]'}`}>Действия</th>
                <th className={`sticky z-20 bg-slate-50 px-4 py-4 ${canAdminActions ? 'left-[244px]' : 'left-[232px]'}`}>Название</th>
                <th className="px-4 py-4">Оригинальное</th>
                <th className="px-4 py-4">Категория</th>
                <th className="px-4 py-4">Год</th>
                <th className="px-4 py-4">Качество</th>
                <th className="px-4 py-4">Доступ</th>
                <th className="px-4 py-4">Статус</th>
                <th className="px-4 py-4">Просмотры</th>
                <th className="px-4 py-4">Код</th>
              </tr>
            </thead>
            <tbody className="text-sm text-slate-700">
              {pagedVideos.map((video) => (
                <tr key={video.id} className="border-b border-slate-100 transition hover:bg-slate-50/80">
                  {canAdminActions ? (
                    <td className="sticky left-0 z-[1] bg-white px-4 py-4 align-top">
                      <input type="checkbox" checked={selectedIds.includes(video.id)} onChange={() => toggleSelection(video.id)} />
                    </td>
                  ) : null}
                  <td className={`sticky z-[1] whitespace-pre-line bg-white px-4 py-4 align-top text-slate-500 ${canAdminActions ? 'left-12' : 'left-0'}`}>{formatDate(video.createdAt)}</td>
                  <td className={`sticky z-[1] bg-white px-3 py-4 align-top ${canAdminActions ? 'left-[124px]' : 'left-[112px]'}`}>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(video)}
                        className="rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-950 hover:text-white"
                        title="Информация"
                      >
                        <Info className="h-4 w-4" />
                      </button>
                      <a
                        href="#"
                        onClick={(event) => {
                          event.preventDefault();
                          void handlePreview(video);
                        }}
                        className="rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-amber-500 hover:text-slate-950"
                        title="Предпросмотр"
                      >
                        <PlayCircle className="h-4 w-4" />
                      </a>
                      {canManageEpisodeTree && buildEpisodeManagerHref(video) ? (
                        <a
                          href={buildEpisodeManagerHref(video) ?? '#'}
                          className="rounded-full bg-indigo-50 p-2 text-indigo-600 transition hover:bg-indigo-600 hover:text-white"
                          title="Менеджер эпизодов"
                        >
                          <Rows3 className="h-4 w-4" />
                        </a>
                      ) : null}
                      {canAdminActions ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setMetadataVideo(video)}
                            className="rounded-full bg-violet-50 p-2 text-violet-600 transition hover:bg-violet-600 hover:text-white"
                            title="Импорт метаданных"
                          >
                            <Wand2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPosterVideo(video)}
                            className="rounded-full bg-amber-50 p-2 text-amber-600 transition hover:bg-amber-500 hover:text-white"
                            title="Постер"
                          >
                            <ImagePlus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCategoryVideo(video)}
                            className="rounded-full bg-fuchsia-50 p-2 text-fuchsia-600 transition hover:bg-fuchsia-600 hover:text-white"
                            title="Изменить категории"
                          >
                            <FolderTree className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGeoVideo(video)}
                            className="rounded-full bg-sky-50 p-2 text-sky-600 transition hover:bg-sky-500 hover:text-white"
                            title="GEO-блокировка"
                          >
                            <Globe2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerate(video, 'READY')}
                            disabled={moderatingId === video.id || video.status === 'READY' || !canPublishVideo(video)}
                            className="rounded-full bg-emerald-50 p-2 text-emerald-600 transition hover:bg-emerald-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            title={canPublishVideo(video) ? 'Опубликовать' : 'Публикация станет доступна после генерации MP4 и HLS качеств'}
                          >
                            {moderatingId === video.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerate(video, 'HIDDEN')}
                            disabled={moderatingId === video.id || video.status === 'HIDDEN'}
                            className="rounded-full bg-amber-50 p-2 text-amber-600 transition hover:bg-amber-500 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            title="Скрыть"
                          >
                            <EyeOff className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerate(video, 'BLOCKED')}
                            disabled={moderatingId === video.id || video.status === 'BLOCKED'}
                            className="rounded-full bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            title="Заблокировать"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleHardDelete(video)}
                            disabled={deletingId === video.id}
                            className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-950 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            title="Удалить полностью"
                          >
                            {deletingId === video.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                  <td className={`sticky z-[1] bg-white px-4 py-4 align-top ${canAdminActions ? 'left-[244px]' : 'left-[232px]'}`}>
                    <div className="font-medium text-slate-950">
                      {video.isSeriesContainer ? `${video.title} • сериал` : video.title}
                    </div>
                    {video.parentSeries?.title ? (
                      <div className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-amber-600">
                        {video.parentSeries.title} • S{video.seasonNumber ?? 1}E{video.episodeNumber ?? 1}
                      </div>
                    ) : null}
                    {video.episodeTitle ? <div className="mt-1 text-xs text-slate-500">{video.episodeTitle}</div> : null}
                    {video.dubbingLabel ? <div className="mt-1 text-xs text-sky-600">Озвучка: {video.dubbingLabel}</div> : null}
                  </td>
                  <td className="px-4 py-4 align-top text-slate-600">{video.originalTitle || video.slug}</td>
                  <td className="px-4 py-4 align-top">
                    {video.categories?.length ? video.categories.map((item) => item.category.name).join(', ') : 'Без категории'}
                  </td>
                  <td className="px-4 py-4 align-top text-slate-600">{video.releaseYear || new Date(video.publishedAt ?? video.createdAt).getFullYear()}</td>
                  <td className="px-4 py-4 align-top text-slate-600">{qualityLabel(video)}</td>
                  <td className="px-4 py-4 align-top text-slate-600">
                    {canAdminActions ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={video.accessLevel}
                          onChange={(event) =>
                            void handleAccessLevelChange(
                              video,
                              event.target.value as 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'ROLE_RESTRICTED' | 'PASSWORD_PROTECTED' | 'DOMAIN_RESTRICTED',
                            )
                          }
                          disabled={accessUpdatingId === video.id}
                          className="min-w-[170px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-950 outline-none transition focus:border-sky-400 disabled:cursor-not-allowed disabled:bg-slate-100"
                        >
                          {ACCESS_LEVEL_OPTIONS.map((level) => (
                            <option key={level} value={level}>
                              {accessLabels[level] ?? level}
                            </option>
                          ))}
                        </select>
                        {accessUpdatingId === video.id ? <LoaderCircle className="h-4 w-4 animate-spin text-slate-400" /> : null}
                      </div>
                    ) : (
                      accessLabels[video.accessLevel] ?? video.accessLevel
                    )}
                  </td>
                  <td className="px-4 py-4 align-top">
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[video.status] ?? 'bg-slate-100 text-slate-700'}`}>
                      {statusLabels[video.status] ?? video.status}
                    </span>
                    {['UPLOADED', 'QUEUED', 'PROCESSING', 'FAILED'].includes(video.status) ? (
                      <div className="mt-3 w-[220px]">
                        <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-slate-500">
                          <span>{getProcessingState(video).progressStage ?? 'Подготовка обработки'}</span>
                          <span>{getProcessingState(video).progressPercent}%</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${
                              video.status === 'FAILED' ? 'bg-rose-500' : 'bg-sky-500'
                            }`}
                            style={{ width: `${video.status === 'FAILED' ? 100 : getProcessingState(video).progressPercent}%` }}
                          />
                        </div>
                        {video.status === 'FAILED' && getProcessingState(video).failedMessage ? (
                          <div className="mt-2 text-[11px] leading-5 text-rose-600">{getProcessingState(video).failedMessage}</div>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-4 align-top">
                    <span className="inline-flex rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                      {video._count?.views ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-4 align-top">
                    <div className="flex flex-col items-start gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(video)}
                        disabled={copyingId === video.id}
                        className="inline-flex items-center gap-2 rounded-md bg-sky-400 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        {copyingId === video.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                        Копировать
                      </button>
                      <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                        <span className="rounded bg-emerald-600 px-2 py-1 text-white">{String(video.publicId).slice(0, 8)}</span>
                        {video.kinopoiskId ? <span className="rounded bg-lime-600 px-2 py-1 text-white">KP {video.kinopoiskId}</span> : null}
                        {video.imdbId ? <span className="rounded bg-amber-500 px-2 py-1 text-white">IMDb {video.imdbId}</span> : null}
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={`${layout === 'table' ? 'xl:hidden' : 'grid'} grid gap-4 p-4 sm:p-5`}>
          {pagedVideos.map((video) => {
            const processing = getProcessingState(video);
            const episodeManagerHref = buildEpisodeManagerHref(video);
            return (
              <div key={video.id} className="rounded-[1.5rem] border border-slate-200 bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.05)]">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-lg font-semibold text-slate-950">
                      {video.isSeriesContainer ? `${video.title} • сериал` : video.title}
                    </div>
                    <div className="mt-1 text-sm text-slate-500">{video.originalTitle || video.slug}</div>
                    {video.parentSeries?.title ? (
                      <div className="mt-2 text-xs font-medium uppercase tracking-[0.14em] text-amber-600">
                        {video.parentSeries.title} • S{video.seasonNumber ?? 1}E{video.episodeNumber ?? 1}
                      </div>
                    ) : null}
                    {video.dubbingLabel ? <div className="mt-2 text-sm text-sky-600">Озвучка: {video.dubbingLabel}</div> : null}
                  </div>
                  <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[video.status] ?? 'bg-slate-100 text-slate-700'}`}>
                    {statusLabels[video.status] ?? video.status}
                  </span>
                </div>
                {canAdminActions ? (
                  <div className="mt-3">
                    <label className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                      <input type="checkbox" checked={selectedIds.includes(video.id)} onChange={() => toggleSelection(video.id)} />
                      Выбрать
                    </label>
                  </div>
                ) : null}

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Добавлен', formatDate(video.createdAt).replace('\n', ' • ')],
                    ['Категория', video.categories?.length ? video.categories.map((item) => item.category.name).join(', ') : 'Без категории'],
                    ['Доступ', accessLabels[video.accessLevel] ?? video.accessLevel],
                    ['Качество', qualityLabel(video)],
                    ['Год', String(video.releaseYear || new Date(video.publishedAt ?? video.createdAt).getFullYear())],
                    ['Просмотры', String(video._count?.views ?? 0)],
                    ['Владелец', video.owner?.name || video.owner?.email || '—'],
                    ['Код', String(video.publicId).slice(0, 8)],
                    ['Эпизод', video.episodeTitle || '—'],
                    ['Озвучка', video.dubbingLabel || '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-2xl bg-slate-50 px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">{label}</div>
                      <div className="mt-2 text-sm font-medium text-slate-900">{value}</div>
                    </div>
                  ))}
                </div>

                {canAdminActions ? (
                  <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-4">
                    <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Доступ</div>
                    <div className="mt-3 flex items-center gap-3">
                      <select
                        value={video.accessLevel}
                        onChange={(event) =>
                          void handleAccessLevelChange(
                            video,
                            event.target.value as 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'ROLE_RESTRICTED' | 'PASSWORD_PROTECTED' | 'DOMAIN_RESTRICTED',
                          )
                        }
                        disabled={accessUpdatingId === video.id}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-sky-400 disabled:cursor-not-allowed disabled:bg-slate-100"
                      >
                        {ACCESS_LEVEL_OPTIONS.map((level) => (
                          <option key={level} value={level}>
                            {accessLabels[level] ?? level}
                          </option>
                        ))}
                      </select>
                      {accessUpdatingId === video.id ? <LoaderCircle className="h-4 w-4 animate-spin text-slate-400" /> : null}
                    </div>
                  </div>
                ) : null}

                {['UPLOADED', 'QUEUED', 'PROCESSING', 'FAILED'].includes(video.status) ? (
                  <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-4">
                    <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-slate-500">
                      <span>{processing.progressStage ?? 'Подготовка обработки'}</span>
                      <span>{processing.progressPercent}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${video.status === 'FAILED' ? 'bg-rose-500' : 'bg-sky-500'}`}
                        style={{ width: `${video.status === 'FAILED' ? 100 : processing.progressPercent}%` }}
                      />
                    </div>
                    {video.status === 'FAILED' && processing.failedMessage ? (
                      <div className="mt-2 text-[11px] leading-5 text-rose-600">{processing.failedMessage}</div>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedVideo(video)}
                    className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-950 hover:text-white"
                  >
                    Инфо
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePreview(video)}
                    className="rounded-full bg-amber-100 px-4 py-2 text-sm text-amber-800 transition hover:bg-amber-500 hover:text-slate-950"
                  >
                    Play
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(video)}
                    disabled={copyingId === video.id}
                    className="rounded-full bg-sky-100 px-4 py-2 text-sm text-sky-800 transition hover:bg-sky-500 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    {copyingId === video.id ? 'Копируется...' : 'Копировать'}
                  </button>
                  {canManageEpisodeTree && episodeManagerHref ? (
                    <a
                      href={episodeManagerHref}
                      className="rounded-full bg-indigo-50 px-4 py-2 text-sm text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                    >
                      Эпизоды
                    </a>
                  ) : null}
                  {canAdminActions ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setMetadataVideo(video)}
                        className="rounded-full bg-violet-50 px-4 py-2 text-sm text-violet-700 transition hover:bg-violet-600 hover:text-white"
                      >
                        Метаданные
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosterVideo(video)}
                        className="rounded-full bg-amber-50 px-4 py-2 text-sm text-amber-700 transition hover:bg-amber-500 hover:text-white"
                      >
                        Постер
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryVideo(video)}
                        className="rounded-full bg-fuchsia-50 px-4 py-2 text-sm text-fuchsia-700 transition hover:bg-fuchsia-600 hover:text-white"
                      >
                        Категории
                      </button>
                      <button
                        type="button"
                        onClick={() => setGeoVideo(video)}
                        className="rounded-full bg-sky-50 px-4 py-2 text-sm text-sky-700 transition hover:bg-sky-500 hover:text-white"
                      >
                        GEO
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerate(video, 'READY')}
                        disabled={moderatingId === video.id || video.status === 'READY' || !canPublishVideo(video)}
                        className="rounded-full bg-emerald-50 px-4 py-2 text-sm text-emerald-700 transition hover:bg-emerald-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        Опубликовать
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerate(video, 'HIDDEN')}
                        disabled={moderatingId === video.id || video.status === 'HIDDEN'}
                        className="rounded-full bg-amber-50 px-4 py-2 text-sm text-amber-700 transition hover:bg-amber-500 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        Скрыть
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerate(video, 'BLOCKED')}
                        disabled={moderatingId === video.id || video.status === 'BLOCKED'}
                        className="rounded-full bg-rose-50 px-4 py-2 text-sm text-rose-700 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        Блок
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleHardDelete(video)}
                        disabled={deletingId === video.id}
                        className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-950 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        {deletingId === video.id ? 'Удаление...' : 'Удалить'}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {copyState ? (
          <div className="flex items-center gap-2 border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
            <CircleAlert className="h-4 w-4 text-amber-500" />
            {copyState}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-5">
          <div className="text-sm text-slate-500">
            Показано {(safePage - 1) * pageSize + (pagedVideos.length ? 1 : 0)}-{Math.min(visibleVideos.length, safePage * pageSize)} из {visibleVideos.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={safePage === 1}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-slate-950 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700">
              {safePage} / {totalPages}
            </div>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={safePage === totalPages}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-slate-950 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <VideoInfoModal
        video={selectedVideo}
        open={Boolean(selectedVideo)}
        onClose={() => setSelectedVideo(null)}
        onCopyEmbed={handleCopy}
      />
      <VideoPreviewModal
        open={previewOpen}
        title={previewTitle}
        previewUrl={previewUrl}
        loading={previewLoading}
        message={previewMessage}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewUrl(null);
          setPreviewMessage(null);
        }}
      />
      <VideoGeoModal
        open={Boolean(geoVideo)}
        video={geoVideo}
        onClose={() => setGeoVideo(null)}
        onSaved={() => {
          setGeoVideo(null);
          onModerated?.();
        }}
      />
      <VideoMetadataModal
        open={Boolean(metadataVideo)}
        video={metadataVideo}
        onClose={() => setMetadataVideo(null)}
        onImported={() => {
          setMetadataVideo(null);
          onModerated?.();
        }}
      />
      <VideoPosterModal
        open={Boolean(posterVideo)}
        video={posterVideo}
        onClose={() => setPosterVideo(null)}
        onSaved={() => {
          setPosterVideo(null);
          onModerated?.();
        }}
      />
      <VideoCategoryModal
        open={Boolean(categoryVideo)}
        video={categoryVideo}
        onClose={() => setCategoryVideo(null)}
        onSaved={() => {
          setCategoryVideo(null);
          onModerated?.();
        }}
      />
    </>
  );
}
