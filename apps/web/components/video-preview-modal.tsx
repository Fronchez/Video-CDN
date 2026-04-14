'use client';

import { LoaderCircle, X } from 'lucide-react';

export function VideoPreviewModal({
  open,
  title,
  previewUrl,
  loading,
  message,
  onClose,
}: {
  open: boolean;
  title: string | null;
  previewUrl: string | null;
  loading: boolean;
  message: string | null;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-6xl overflow-hidden rounded-[2rem] border border-slate-200 bg-[#020617] shadow-[0_35px_120px_rgba(15,23,42,0.42)]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 z-10 rounded-full border border-white/10 bg-slate-950/60 p-2 text-white transition hover:border-white/20 hover:bg-slate-900"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="border-b border-white/10 px-6 py-5 text-white">
          <div className="text-xs uppercase tracking-[0.22em] text-white/45">Предпросмотр</div>
          <h3 className="mt-2 text-2xl font-semibold">{title ?? 'Видео'}</h3>
        </div>

        <div className="aspect-video w-full bg-black">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-3 text-sm text-slate-300">
              <LoaderCircle className="h-5 w-5 animate-spin" />
              Подготавливаем плеер...
            </div>
          ) : previewUrl ? (
            <iframe
              key={previewUrl}
              title={title ?? 'Предпросмотр видео'}
              className="h-full w-full"
              src={previewUrl}
              allow="autoplay; fullscreen; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-8 text-center text-sm leading-6 text-slate-300">
              {message ?? 'Предпросмотр пока недоступен.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
