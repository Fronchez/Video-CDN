'use client';

import { LoaderCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clientGet, clientPatch } from '../lib/auth';

type CategoryItem = {
  id: string;
  name: string;
  parentId?: string | null;
};

type VideoTarget = {
  id: string;
  title: string;
  categories?: Array<{ category: { id: string; name: string } }>;
};

export function VideoCategoryModal({
  open,
  video,
  onClose,
  onSaved,
}: {
  open: boolean;
  video: VideoTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !video) {
      return;
    }
    setSelectedIds(video.categories?.map((item) => item.category.id) ?? []);
    clientGet<CategoryItem[]>('/categories').then(setCategories).catch(() => setCategories([]));
  }, [open, video]);

  if (!open || !video) {
    return null;
  }

  async function handleSave() {
    if (!video) {
      return;
    }
    setSaving(true);
    try {
      await clientPatch(`/videos/${video.id}`, {
        categoryIds: selectedIds,
      });
      onSaved();
      onClose();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось изменить категории.');
    } finally {
      setSaving(false);
    }
  }

  function toggleCategory(id: string) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl rounded-[2rem] border border-slate-200 bg-white shadow-[0_35px_120px_rgba(15,23,42,0.25)]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="border-b border-slate-200 px-8 py-6">
          <div className="text-sm uppercase tracking-[0.24em] text-slate-400">Категории видео</div>
          <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{video.title}</h3>
        </div>
        <div className="grid gap-3 px-8 py-8">
          {categories.map((category) => (
            <label key={category.id} className="flex items-center gap-3 rounded-[1.25rem] border border-slate-200 px-4 py-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={selectedIds.includes(category.id)}
                onChange={() => toggleCategory(category.id)}
                className="h-4 w-4 rounded border-slate-300 text-sky-500 focus:ring-sky-500"
              />
              <span>{category.name}</span>
            </label>
          ))}
          {status ? <div className="text-sm text-rose-600">{status}</div> : null}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-slate-200 px-8 py-6">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
            Сохранить категории
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
          >
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
