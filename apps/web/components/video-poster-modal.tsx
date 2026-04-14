'use client';

import { ImagePlus, LoaderCircle, RefreshCw, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { clientPost, getStoredAccessToken } from '../lib/auth';
import { getClientApiUrl } from '../lib/public-urls';

type VideoPosterRow = {
  id: string;
  title: string;
  createdAt?: string;
  primaryPosterUrl?: string | null;
  kinopoiskId?: string | null;
  imdbId?: string | null;
  shikimoriId?: string | null;
  worldArtId?: string | null;
  mdlId?: string | null;
};

function uploadPoster(url: string, file: File) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    const token = getStoredAccessToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      reject(new Error(xhr.responseText || `Ошибка загрузки (${xhr.status})`));
    };

    xhr.onerror = () => reject(new Error('Не удалось отправить постер.'));
    xhr.send(file);
  });
}

export function VideoPosterModal({
  video,
  open,
  onClose,
  onSaved,
}: {
  video: VideoPosterRow | null;
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const apiUrl = getClientApiUrl();
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open || !video) {
    return null;
  }

  const posterVersion = encodeURIComponent(video.primaryPosterUrl ?? video.createdAt ?? '');
  const posterUrl = `${apiUrl}/videos/${video.id}/poster?v=${posterVersion}`;

  const hasMetadataIds = [video.kinopoiskId, video.imdbId, video.shikimoriId, video.worldArtId, video.mdlId].some(Boolean);

  async function handlePosterUpload(file: File | null) {
    if (!file || !video) {
      return;
    }

    setLoading(true);
    setStatus('Загружаем новый постер...');
    try {
      await uploadPoster(`${apiUrl}/videos/${video.id}/poster`, file);
      setStatus('Постер обновлён.');
      onSaved?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось обновить постер.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRefreshFromMetadata() {
    if (!video) {
      return;
    }
    setLoading(true);
    setStatus('Подтягиваем постер из metadata API...');
    try {
      await clientPost(`/videos/${video.id}/import-metadata`, {
        kinopoiskId: video.kinopoiskId || undefined,
        imdbId: video.imdbId || undefined,
        shikimoriId: video.shikimoriId || undefined,
        worldArtId: video.worldArtId || undefined,
        mdlId: video.mdlId || undefined,
      });
      setStatus('Постер обновлён из метаданных.');
      onSaved?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось подтянуть постер из метаданных.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-[0_32px_120px_rgba(15,23,42,0.22)]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pr-12">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Менеджер постера</div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{video.title}</h3>
          <p className="mt-2 text-sm text-slate-500">Можно загрузить свой постер вручную или пересинхронизировать его из внешних ID метаданных.</p>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[280px_1fr]">
          <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 bg-slate-100">
            {video.primaryPosterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={posterUrl} alt={video.title} className="aspect-[2/3] h-full w-full object-cover" />
            ) : (
              <div className="flex aspect-[2/3] items-center justify-center text-center text-sm text-slate-400">
                Постер ещё не задан
              </div>
            )}
          </div>

          <div className="grid gap-4">
            <label className="flex cursor-pointer items-center justify-between rounded-[1.25rem] border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-700 transition hover:border-sky-400 hover:bg-sky-50/40">
              <span className="inline-flex items-center gap-2 font-medium">
                <Upload className="h-4 w-4 text-sky-500" />
                Загрузить постер вручную
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
                className="hidden"
                onChange={(event) => void handlePosterUpload(event.target.files?.[0] ?? null)}
              />
              <span className="rounded-full bg-white px-3 py-1 text-xs text-slate-500">PNG, JPG, WEBP</span>
            </label>

            <button
              type="button"
              onClick={() => void handleRefreshFromMetadata()}
              disabled={loading || !hasMetadataIds}
              className="inline-flex items-center justify-center gap-2 rounded-[1.25rem] border border-slate-200 bg-white px-4 py-4 text-sm font-medium text-slate-800 transition hover:border-violet-300 hover:bg-violet-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4 text-violet-500" />}
              Обновить постер из метаданных
            </button>

            <div className="rounded-[1.25rem] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-500">
              <div className="inline-flex items-center gap-2 font-medium text-slate-700">
                <ImagePlus className="h-4 w-4 text-amber-500" />
                Источники
              </div>
              <div className="mt-2">
                {hasMetadataIds
                  ? 'Видео уже содержит внешние ID. Кнопка синхронизации попробует заново получить постер из провайдера.'
                  : 'У этого видео пока нет внешних ID. Сначала импортируй метаданные или загрузи постер вручную.'}
              </div>
            </div>

            <div className="text-sm text-slate-500">{status ?? 'После обновления постер сразу появится в карточке и плеере.'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
