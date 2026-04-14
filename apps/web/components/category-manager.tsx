'use client';

import { LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { clientDelete, clientGet, clientPatch, clientPost } from '../lib/auth';

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  parentId?: string | null;
  parent?: { id: string; name: string } | null;
  children?: Array<{ id: string; name: string }>;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

const emptyForm = {
  id: '',
  name: '',
  slug: '',
  description: '',
  parentId: '',
};

export function CategoryManager() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function loadCategories() {
    try {
      const data = await clientGet<CategoryItem[]>('/categories');
      setCategories(data);
    } catch {
      setCategories([]);
    }
  }

  useEffect(() => {
    void loadCategories();
  }, []);

  const topLevelCategories = useMemo(
    () => categories.filter((category) => category.id !== form.id && !category.parentId),
    [categories, form.id],
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      if (form.id) {
        await clientPatch(`/categories/${form.id}`, {
          name: form.name,
          slug: form.slug,
          description: form.description || undefined,
          parentId: form.parentId || undefined,
        });
        setStatus(`Категория "${form.name}" обновлена.`);
      } else {
        await clientPost('/categories', {
          name: form.name,
          slug: form.slug,
          description: form.description || undefined,
          parentId: form.parentId || undefined,
        });
        setStatus(`Категория "${form.name}" создана.`);
      }
      setForm(emptyForm);
      await loadCategories();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось сохранить категорию.');
    } finally {
      setSaving(false);
      window.setTimeout(() => setStatus(null), 2600);
    }
  }

  function startEdit(category: CategoryItem) {
    setForm({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description ?? '',
      parentId: category.parentId ?? '',
    });
  }

  async function handleDelete(category: CategoryItem) {
    if (category.children?.length) {
      setStatus(`Сначала перемести или удали подкатегории у "${category.name}".`);
      window.setTimeout(() => setStatus(null), 2600);
      return;
    }

    const confirmed = window.confirm(`Удалить категорию "${category.name}"?`);
    if (!confirmed) {
      return;
    }

    setDeletingId(category.id);
    try {
      await clientDelete(`/categories/${category.id}`);
      setStatus(`Категория "${category.name}" удалена.`);
      if (form.id === category.id) {
        setForm(emptyForm);
      }
      await loadCategories();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось удалить категорию.');
    } finally {
      setDeletingId(null);
      window.setTimeout(() => setStatus(null), 2600);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[420px_1fr]">
      <form onSubmit={handleSubmit} className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_24px_70px_rgba(15,23,42,0.06)]">
        <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Редактор</div>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
          {form.id ? 'Редактирование категории' : 'Новая категория'}
        </h3>
        <div className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Название</span>
            <input
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  name: event.target.value,
                  slug: current.id ? current.slug : slugify(event.target.value),
                }))
              }
              required
              className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-amber-400"
            />
          </label>
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Slug</span>
            <input
              value={form.slug}
              onChange={(event) => setForm((current) => ({ ...current, slug: slugify(event.target.value) }))}
              required
              className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-amber-400"
            />
          </label>
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Родительская категория</span>
            <select
              value={form.parentId}
              onChange={(event) => setForm((current) => ({ ...current, parentId: event.target.value }))}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-amber-400"
            >
              <option value="">Без родителя</option>
              {topLevelCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-slate-700">Описание</span>
            <textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              rows={4}
              className="rounded-2xl border border-slate-200 px-4 py-3 text-slate-950 outline-none transition focus:border-amber-400"
            />
          </label>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {form.id ? 'Сохранить изменения' : 'Создать категорию'}
          </button>
          {form.id ? (
            <button
              type="button"
              onClick={() => setForm(emptyForm)}
              className="rounded-full border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
            >
              Сбросить
            </button>
          ) : null}
        </div>
        {status ? <div className="mt-4 text-sm text-slate-500">{status}</div> : null}
      </form>

      <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.06)]">
        <div className="border-b border-slate-200 px-6 py-5">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Реестр категорий</div>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{categories.length} категорий</div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-[0.18em] text-slate-500">
              <tr>
                <th className="px-4 py-4">Название</th>
                <th className="px-4 py-4">Slug</th>
                <th className="px-4 py-4">Родитель</th>
                <th className="px-4 py-4">Подкатегории</th>
                <th className="px-4 py-4">Действия</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {categories.map((category) => (
                <tr key={category.id} className="border-b border-slate-100">
                  <td className="px-4 py-4 align-top">
                    <div className="font-medium text-slate-950">{category.name}</div>
                    {category.description ? <div className="mt-1 text-xs leading-5 text-slate-500">{category.description}</div> : null}
                  </td>
                  <td className="px-4 py-4 align-top text-slate-600">{category.slug}</td>
                  <td className="px-4 py-4 align-top text-slate-600">{category.parent?.name ?? 'Верхний уровень'}</td>
                  <td className="px-4 py-4 align-top text-slate-600">
                    {category.children?.length ? category.children.map((child) => child.name).join(', ') : 'Нет'}
                  </td>
                  <td className="px-4 py-4 align-top">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(category)}
                        className="rounded-full bg-sky-50 p-2 text-sky-600 transition hover:bg-sky-500 hover:text-white"
                        title="Редактировать"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(category)}
                        disabled={deletingId === category.id}
                        className="rounded-full bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                        title="Удалить"
                      >
                        {deletingId === category.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
