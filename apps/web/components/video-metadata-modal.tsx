'use client';

import { LoaderCircle, Search, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { clientPost } from '../lib/auth';

type VideoMetadataRow = {
  id: string;
  title: string;
  originalTitle?: string | null;
  kinopoiskId?: string | null;
  imdbId?: string | null;
  shikimoriId?: string | null;
  worldArtId?: string | null;
  mdlId?: string | null;
};

export function VideoMetadataModal({
  video,
  open,
  onClose,
  onImported,
}: {
  video: VideoMetadataRow | null;
  open: boolean;
  onClose: () => void;
  onImported?: () => void;
}) {
  const [titleQuery, setTitleQuery] = useState(video?.title ?? '');
  const [kinopoiskId, setKinopoiskId] = useState(video?.kinopoiskId ?? '');
  const [imdbId, setImdbId] = useState(video?.imdbId ?? '');
  const [shikimoriId, setShikimoriId] = useState(video?.shikimoriId ?? '');
  const [worldArtId, setWorldArtId] = useState(video?.worldArtId ?? '');
  const [mdlId, setMdlId] = useState(video?.mdlId ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open || !video) {
    return null;
  }

  async function handleImport() {
    if (!video) {
      return;
    }
    setLoading(true);
    setStatus('Идёт импорт метаданных...');
    try {
      await clientPost(`/videos/${video.id}/import-metadata`, {
        titleQuery: titleQuery || undefined,
        kinopoiskId: kinopoiskId || undefined,
        imdbId: imdbId || undefined,
        shikimoriId: shikimoriId || undefined,
        worldArtId: worldArtId || undefined,
        mdlId: mdlId || undefined,
      });
      setStatus('Метаданные обновлены.');
      onImported?.();
      window.setTimeout(() => onClose(), 600);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось импортировать метаданные.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-3xl rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-[0_32px_120px_rgba(15,23,42,0.22)]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pr-12">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Импорт метаданных</div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{video.title}</h3>
          <p className="mt-2 text-sm text-slate-500">
            Можно искать по названию или указать внешний ID вручную. Если найден источник, система обновит описание, жанры, состав, год и связанные идентификаторы.
          </p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm md:col-span-2">
            <span className="font-medium text-slate-700">Поиск по названию</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={titleQuery}
                onChange={(event) => setTitleQuery(event.target.value)}
                placeholder="Название для автопоиска по KinoPoisk / Shikimori / IMDb"
                className="w-full rounded-2xl border border-slate-200 px-11 py-3 text-slate-950 outline-none transition focus:border-amber-400"
              />
            </div>
          </label>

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
                className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-amber-400"
              />
            </label>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            {loading ? 'Импортируем...' : 'Импортировать метаданные'}
          </button>
          <div className="text-sm text-slate-500">{status ?? 'Можно искать по названию, даже если внешний ID ещё неизвестен.'}</div>
        </div>
      </div>
    </div>
  );
}
