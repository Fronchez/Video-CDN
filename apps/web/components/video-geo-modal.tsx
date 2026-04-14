'use client';

import { Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clientPatch } from '../lib/auth';

export function VideoGeoModal({
  open,
  video,
  onClose,
  onSaved,
}: {
  open: boolean;
  video: any | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [countries, setCountries] = useState('');
  const [episodes, setEpisodes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!video) {
      return;
    }
    setCountries(Array.isArray(video.embedSettings?.geoBlockedCountriesJson) ? video.embedSettings.geoBlockedCountriesJson.join(', ') : '');
    setEpisodes(video.geoBlockedEpisodesText ?? '');
  }, [video]);

  if (!open || !video) {
    return null;
  }

  async function save() {
    try {
      await clientPatch(`/videos/${video.id}/embed`, {
        geoBlockedCountries: countries.split(',').map((item: string) => item.trim().toUpperCase()).filter(Boolean),
        geoBlockedEpisodesText: episodes,
      });
      setFeedback('GEO-блокировка обновлена.');
      onSaved();
      window.setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Не удалось сохранить GEO-блокировку.');
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/60 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_100px_rgba(15,23,42,0.22)]">
        <button type="button" onClick={onClose} className="absolute right-5 top-5 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-950">
          <X className="h-5 w-5" />
        </button>
        <div className="border-b border-slate-200 px-6 py-5">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">GEO-блокировка</div>
          <div className="mt-2 text-2xl font-semibold text-slate-950">{video.title}</div>
        </div>
        <div className="grid gap-5 px-6 py-6">
          <label className="grid gap-2 text-sm text-slate-600">
            Заблокированные страны
            <input value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="RU, TR, ALL" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
          </label>
          <label className="grid gap-2 text-sm text-slate-600">
            Заблокированные серии / диапазон
            <input value={episodes} onChange={(event) => setEpisodes(event.target.value)} placeholder="все серии" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
          </label>
          {feedback ? <div className="text-sm text-slate-600">{feedback}</div> : null}
          <button type="button" onClick={() => void save()} className="inline-flex w-fit items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
            <Save className="h-4 w-4" />
            Сохранить GEO-блокировку
          </button>
        </div>
      </div>
    </div>
  );
}
