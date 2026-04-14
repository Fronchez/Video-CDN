'use client';

import { ChevronLeft, ChevronRight, Copy, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { getStoredAccessToken } from '../lib/auth';
import { usePlatformBranding } from '../lib/platform-branding';
import { getClientApiUrl } from '../lib/public-urls';

type VideoDetails = {
  id: string;
  publicId: string;
  title: string;
  slug: string;
  isSeriesContainer?: boolean;
  parentSeriesId?: string | null;
  episodeTitle?: string | null;
  dubbingLabel?: string | null;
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
  metadataSource?: string | null;
  status: string;
  accessLevel: string;
  createdAt: string;
  publishedAt?: string | null;
  durationSeconds?: number | null;
  geoBlockedEpisodesText?: string | null;
  primaryPosterUrl?: string | null;
  owner?: { name?: string | null; email?: string | null };
  embedSettings?: { allowedDomainsJson?: unknown; primaryColor?: string | null; geoBlockedCountriesJson?: unknown } | null;
  _count?: { views: number };
  categories?: Array<{ category: { id: string; name: string } }>;
  variants?: Array<{ label: string; manifestType?: string | null; width?: number; height?: number }>;
};

type ScreenshotPreview = {
  fileName: string;
  objectUrl: string;
};

function formatDuration(durationSeconds?: number | null) {
  if (!durationSeconds) {
    return 'Не определена';
  }

  const hours = Math.floor(durationSeconds / 3600);
  const minutes = Math.floor((durationSeconds % 3600) / 60);
  const seconds = durationSeconds % 60;

  if (hours > 0) {
    return `${hours} ч ${minutes} мин`;
  }

  return `${minutes} мин ${seconds} сек`;
}

function getGeoBlockedCountries(settings?: VideoDetails['embedSettings']) {
  if (!Array.isArray(settings?.geoBlockedCountriesJson) || !settings.geoBlockedCountriesJson.length) {
    return 'Не настроено';
  }

  return settings.geoBlockedCountriesJson.join(', ');
}

function getBestVariant(video: VideoDetails) {
  if (!video.variants?.length) {
    return 'Источник';
  }

  const labels = Array.from(
    new Set(
      video.variants
        .map((variant) => variant.label?.trim())
        .filter((label): label is string => Boolean(label)),
    ),
  );

  return labels.length ? labels.join(', ') : 'Источник';
}

function joinUnknownList(value: unknown, fallback = 'Не указано') {
  if (!Array.isArray(value) || !value.length) {
    return fallback;
  }

  return value.join(', ');
}

function shouldShowReleaseStatus(video: VideoDetails) {
  const normalized = String(video.contentType ?? '')
    .trim()
    .toLowerCase();

  if (!normalized) {
    return true;
  }

  if (normalized.includes('сериал') || normalized.includes('series') || normalized.includes('episode') || normalized.includes('эпизод')) {
    return true;
  }

  if (normalized.includes('фильм') || normalized.includes('movie') || normalized.includes('film')) {
    return false;
  }

  return true;
}

function InfoCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[1.25rem] border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.16em] text-slate-400">{label}</div>
      <div className="mt-2 text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}

function InfoSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-[1.5rem] border border-slate-200 bg-white p-5">
      <div className="text-xs uppercase tracking-[0.16em] text-slate-400">{title}</div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function VideoInfoModal({
  video,
  open,
  onClose,
  onCopyEmbed,
}: {
  video: VideoDetails | null;
  open: boolean;
  onClose: () => void;
  onCopyEmbed: (video: VideoDetails) => void;
}) {
  const [screenshots, setScreenshots] = useState<ScreenshotPreview[]>([]);
  const [screenshotsLoading, setScreenshotsLoading] = useState(false);
  const [activeScreenshotIndex, setActiveScreenshotIndex] = useState<number | null>(null);
  const apiUrl = getClientApiUrl();
  const branding = usePlatformBranding();

  useEffect(() => {
    if (!open || !video || video.isSeriesContainer) {
      setScreenshots([]);
      setActiveScreenshotIndex(null);
      return;
    }

    let cancelled = false;
    const objectUrls: string[] = [];

    async function loadScreenshots() {
      setScreenshotsLoading(true);
      try {
        const token = getStoredAccessToken();
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(`${apiUrl}/videos/${video!.id}/screenshots`, {
          headers,
          credentials: 'include',
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(await response.text());
        }

        const entries = (await response.json()) as Array<{ fileName: string; url: string }>;
        const loaded = await Promise.all(
          entries.slice(0, 5).map(async (entry) => {
            const imageResponse = await fetch(`${apiUrl}${entry.url}`, {
              headers,
              credentials: 'include',
              cache: 'no-store',
            });

            if (!imageResponse.ok) {
              return null;
            }

            const objectUrl = URL.createObjectURL(await imageResponse.blob());
            objectUrls.push(objectUrl);
            return { fileName: entry.fileName, objectUrl };
          }),
        );

        if (!cancelled) {
          setScreenshots(loaded.filter((item): item is ScreenshotPreview => Boolean(item)));
        }
      } catch {
        if (!cancelled) {
          setScreenshots([]);
        }
      } finally {
        if (!cancelled) {
          setScreenshotsLoading(false);
        }
      }
    }

    void loadScreenshots();

    return () => {
      cancelled = true;
      objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
    };
  }, [apiUrl, open, video]);

  useEffect(() => {
    if (activeScreenshotIndex === null) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActiveScreenshotIndex(null);
      }

      if (event.key === 'ArrowLeft') {
        setActiveScreenshotIndex((current) =>
          current === null ? current : (current - 1 + screenshots.length) % screenshots.length,
        );
      }

      if (event.key === 'ArrowRight') {
        setActiveScreenshotIndex((current) =>
          current === null ? current : (current + 1) % screenshots.length,
        );
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeScreenshotIndex, screenshots.length]);

  if (!open || !video) {
    return null;
  }

  const posterVersion = encodeURIComponent(video.primaryPosterUrl ?? video.createdAt ?? '');
  const posterUrl = `${apiUrl}/videos/${video.id}/poster?v=${posterVersion}`;
  const shouldShowScreenshots = !video.isSeriesContainer;
  const activeScreenshot = activeScreenshotIndex === null ? null : screenshots[activeScreenshotIndex] ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-8 backdrop-blur-sm">
      <div className="relative max-h-[92svh] w-full max-w-5xl overflow-auto rounded-[2rem] border border-slate-200 bg-white shadow-[0_35px_120px_rgba(15,23,42,0.25)]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="border-b border-slate-200 px-8 py-6">
          <div className="text-sm uppercase tracking-[0.24em] text-slate-400">Информация</div>
          <h3 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">{video.title}</h3>
        </div>

        <div className="grid gap-8 px-8 py-8 lg:grid-cols-[280px_1fr]">
          <div>
            <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 bg-[radial-gradient(circle_at_top,_rgba(255,107,44,0.25),_transparent_30%),linear-gradient(180deg,#111827_0%,#1f2937_100%)]">
              {video.primaryPosterUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={posterUrl} alt={video.title} className="aspect-[2/3] h-full w-full object-cover" />
              ) : (
                <div className="flex aspect-[2/3] items-end p-6">
                  <div>
                    <div className="text-xs uppercase tracking-[0.24em] text-white/55">{branding.name}</div>
                    <div className="mt-3 max-w-[11rem] text-2xl font-semibold text-white">{video.title}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid gap-3">
              <div className="rounded-[1.25rem] bg-amber-50 px-4 py-3">
                <div className="text-xs uppercase tracking-[0.18em] text-amber-700">Просмотры</div>
                <div className="mt-2 text-2xl font-semibold text-amber-950">{video._count?.views ?? 0}</div>
              </div>
              <div className="rounded-[1.25rem] bg-slate-100 px-4 py-3">
                <div className="text-xs uppercase tracking-[0.18em] text-slate-500">Качества</div>
                <div className="mt-2 text-sm font-medium text-slate-900">{getBestVariant(video)}</div>
              </div>
            </div>
          </div>

          <div className="grid gap-4">
            <InfoSection title="Основное">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <InfoCard label="Название" value={video.title} />
                <InfoCard label="Оригинальное название" value={video.originalTitle || video.slug} />
                <InfoCard label="Тип" value={video.contentType || 'Не указан'} />
                <InfoCard label="Год" value={video.releaseYear || 'Не указан'} />
                <InfoCard label="Начало показа" value={video.releaseStartText || 'Не указано'} />
                <InfoCard label="Длительность" value={formatDuration(video.durationSeconds)} />
                {shouldShowReleaseStatus(video) ? <InfoCard label="Статус релиза" value={video.productionStatus || 'Не указан'} /> : null}
                <InfoCard label="Возрастной рейтинг" value={video.ageRating || 'Не указан'} />
                <InfoCard label="Возрастное ограничение" value={video.ageRestriction || 'Не указано'} />
                <InfoCard label="Страны" value={joinUnknownList(video.countriesJson)} />
                <InfoCard label="Жанры" value={joinUnknownList(video.genresJson)} />
              </div>
            </InfoSection>

            <InfoSection title="Описание">
              <div className="whitespace-pre-line text-sm leading-6 text-slate-700">
                {video.description?.trim() || 'Описание пока не заполнено.'}
              </div>
            </InfoSection>

            {shouldShowScreenshots ? (
              <InfoSection title="Скриншоты из видео">
                {screenshotsLoading ? (
                  <div className="rounded-[1.25rem] bg-slate-50 px-4 py-5 text-sm text-slate-500">Загружаем 5 кадров из видео...</div>
                ) : screenshots.length ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    {screenshots.map((screenshot, index) => (
                      <button
                        key={screenshot.fileName}
                        type="button"
                        onClick={() => setActiveScreenshotIndex(index)}
                        className="group overflow-hidden rounded-[1.1rem] border border-slate-200 bg-slate-100 text-left transition hover:border-sky-300 hover:shadow-[0_18px_45px_rgba(14,165,233,0.18)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={screenshot.objectUrl} alt={`Скриншот ${index + 1}`} className="aspect-video h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-[1.25rem] bg-slate-50 px-4 py-5 text-sm leading-6 text-slate-500">
                    Скриншоты появятся после обработки видео и генерации timeline-кадров.
                  </div>
                )}
              </InfoSection>
            ) : null}

            <InfoSection title="Метаданные и идентификаторы">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <InfoCard label="Источник метаданных" value={video.metadataSource || 'Не указан'} />
                <InfoCard label="KinoPoisk ID" value={video.kinopoiskId || 'Не указан'} />
                <InfoCard label="IMDb ID" value={video.imdbId || 'Не указан'} />
                <InfoCard label="Shikimori ID" value={video.shikimoriId || 'Не указан'} />
                <InfoCard label="WorldArt ID" value={video.worldArtId || 'Не указан'} />
                <InfoCard label="MDL ID" value={video.mdlId || 'Не указан'} />
              </div>
            </InfoSection>

            <InfoSection title="Ограничения показа">
              <div className="grid gap-3 md:grid-cols-2">
                <InfoCard label="GEO-блокировка" value={getGeoBlockedCountries(video.embedSettings)} />
                <InfoCard label="Заблокированные серии" value={video.geoBlockedEpisodesText || 'Не настроено'} />
              </div>
            </InfoSection>

            <InfoSection title="Съёмочная группа">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Актёры</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.actorsJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Режиссёры</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.directorsJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Сценаристы</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.writersJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Студии</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.studiosJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Продюсеры</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.producersJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Операторы</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.operatorsJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Композиторы</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.composersJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Художники</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.artistsJson)}</div>
                </div>
                <div className="rounded-[1.25rem] bg-slate-50 px-4 py-4 md:col-span-2">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Монтаж</div>
                  <div className="mt-3 text-sm leading-6 text-slate-700">{joinUnknownList(video.editorsJson)}</div>
                </div>
              </div>
            </InfoSection>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onCopyEmbed(video)}
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
              >
                <Copy className="h-4 w-4" />
                Скопировать iframe-код
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      </div>

      {activeScreenshot ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/88 px-4 py-6 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setActiveScreenshotIndex(null)}
            className="absolute right-5 top-5 rounded-full border border-white/15 bg-white/10 p-2 text-white transition hover:bg-white/20"
            aria-label="Закрыть галерею"
          >
            <X className="h-5 w-5" />
          </button>

          {screenshots.length > 1 ? (
            <button
              type="button"
              onClick={() => setActiveScreenshotIndex((current) => (current === null ? current : (current - 1 + screenshots.length) % screenshots.length))}
              className="absolute left-4 top-1/2 rounded-full border border-white/15 bg-white/10 p-3 text-white transition hover:bg-white/20"
              aria-label="Предыдущий скриншот"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          ) : null}

          <div className="grid max-h-[90svh] w-full max-w-6xl gap-4">
            <div className="overflow-hidden rounded-[1.75rem] border border-white/15 bg-black shadow-[0_40px_120px_rgba(0,0,0,0.45)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={activeScreenshot.objectUrl} alt={`Скриншот ${(activeScreenshotIndex ?? 0) + 1}`} className="max-h-[80svh] w-full object-contain" />
            </div>
            <div className="text-center text-sm text-white/70">
              Скриншот {(activeScreenshotIndex ?? 0) + 1} из {screenshots.length}
            </div>
          </div>

          {screenshots.length > 1 ? (
            <button
              type="button"
              onClick={() => setActiveScreenshotIndex((current) => (current === null ? current : (current + 1) % screenshots.length))}
              className="absolute right-4 top-1/2 rounded-full border border-white/15 bg-white/10 p-3 text-white transition hover:bg-white/20"
              aria-label="Следующий скриншот"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
