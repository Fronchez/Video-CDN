'use client';

import { Film, LoaderCircle, Rows3, Wand2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { clientPost } from '../lib/auth';

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function SeriesCreatePanel({ onCreated }: { onCreated?: () => void }) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [description, setDescription] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [releaseStartText, setReleaseStartText] = useState('');
  const [contentType, setContentType] = useState('');
  const [expectedEpisodeCount, setExpectedEpisodeCount] = useState('');
  const [productionStatus, setProductionStatus] = useState('');
  const [ageRating, setAgeRating] = useState('');
  const [ageRestriction, setAgeRestriction] = useState('');
  const [kinopoiskId, setKinopoiskId] = useState('');
  const [imdbId, setImdbId] = useState('');
  const [shikimoriId, setShikimoriId] = useState('');
  const [worldArtId, setWorldArtId] = useState('');
  const [mdlId, setMdlId] = useState('');
  const [metadataPosterUrl, setMetadataPosterUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function importMetadata() {
    if (![kinopoiskId, imdbId, shikimoriId, worldArtId, mdlId].some(Boolean)) {
      setStatus('Укажи хотя бы один внешний ID для импорта метаданных сериала.');
      return;
    }

    setImporting(true);
    setStatus('Подтягиваем метаданные сериала...');
    try {
      const metadata = await clientPost<{
        title?: string;
        originalTitle?: string;
        description?: string;
        posterUrl?: string;
        releaseYear?: number;
        releaseStartText?: string;
        contentType?: string;
        expectedEpisodeCount?: number;
        productionStatus?: string;
        ageRating?: string;
        ageRestriction?: string;
        kinopoiskId?: string;
        imdbId?: string;
        shikimoriId?: string;
        worldArtId?: string;
        mdlId?: string;
        metadataSource?: string;
      }>('/videos/metadata/resolve', {
        kinopoiskId: kinopoiskId || undefined,
        imdbId: imdbId || undefined,
        shikimoriId: shikimoriId || undefined,
        worldArtId: worldArtId || undefined,
        mdlId: mdlId || undefined,
      });

      if (metadata.title) {
        setTitle(metadata.title);
        setSlug((current) => current || slugify(metadata.title ?? ''));
      }
      if (metadata.originalTitle) setOriginalTitle(metadata.originalTitle);
      if (metadata.description) setDescription(metadata.description);
      if (metadata.posterUrl) setMetadataPosterUrl(metadata.posterUrl);
      if (metadata.releaseYear) setReleaseYear(String(metadata.releaseYear));
      if (metadata.releaseStartText) setReleaseStartText(metadata.releaseStartText);
      if (metadata.contentType) setContentType(metadata.contentType);
      if (metadata.expectedEpisodeCount) setExpectedEpisodeCount(String(metadata.expectedEpisodeCount));
      if (metadata.productionStatus) setProductionStatus(metadata.productionStatus);
      if (metadata.ageRating) setAgeRating(metadata.ageRating);
      if (metadata.ageRestriction) setAgeRestriction(metadata.ageRestriction);
      if (metadata.kinopoiskId) setKinopoiskId(metadata.kinopoiskId);
      if (metadata.imdbId) setImdbId(metadata.imdbId);
      if (metadata.shikimoriId) setShikimoriId(metadata.shikimoriId);
      if (metadata.worldArtId) setWorldArtId(metadata.worldArtId);
      if (metadata.mdlId) setMdlId(metadata.mdlId);

      setStatus(`Метаданные сериала импортированы из источника: ${metadata.metadataSource ?? 'external'}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось импортировать метаданные сериала.');
    } finally {
      setImporting(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setStatus('Создаём сериал...');
    try {
      await clientPost('/videos/series', {
        title,
        slug,
        originalTitle: originalTitle || undefined,
        description: description || undefined,
        metadataPosterUrl: metadataPosterUrl || undefined,
        releaseYear: releaseYear ? Number(releaseYear) : undefined,
        releaseStartText: releaseStartText || undefined,
        contentType: contentType || undefined,
        expectedEpisodeCount: expectedEpisodeCount ? Number(expectedEpisodeCount) : undefined,
        productionStatus: productionStatus || undefined,
        ageRating: ageRating || undefined,
        ageRestriction: ageRestriction || undefined,
        kinopoiskId: kinopoiskId || undefined,
        imdbId: imdbId || undefined,
        shikimoriId: shikimoriId || undefined,
        worldArtId: worldArtId || undefined,
        mdlId: mdlId || undefined,
      });
      setStatus('Сериал создан. Теперь можно загружать сезоны, серии и озвучки.');
      setTitle('');
      setSlug('');
      setOriginalTitle('');
      setDescription('');
      setReleaseYear('');
      setReleaseStartText('');
      setContentType('');
      setExpectedEpisodeCount('');
      setProductionStatus('');
      setAgeRating('');
      setAgeRestriction('');
      setKinopoiskId('');
      setImdbId('');
      setShikimoriId('');
      setWorldArtId('');
      setMdlId('');
      setMetadataPosterUrl('');
      onCreated?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Не удалось создать сериал.');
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
              <Rows3 className="h-3.5 w-3.5 text-sky-500" />
              Создание сериала
            </div>
            <h3 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">Сначала создаётся контейнер сериала, затем в него загружаются эпизоды</h3>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              После создания сериал появляется в списке выбора для загрузки сезонов, серий и множественных озвучек. Это сохраняет чистую структуру каталога и плеера.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 xl:w-[440px]">
            {[
              ['Шаг 1', 'Создай сериал'],
              ['Шаг 2', 'Добавь сезоны и серии'],
              ['Шаг 3', 'Подключай озвучки'],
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
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Название сериала</span>
                <input
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    if (!slug) {
                      setSlug(slugify(event.target.value));
                    }
                  }}
                  required
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Slug</span>
                <input
                  value={slug}
                  onChange={(event) => setSlug(slugify(event.target.value))}
                  required
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
            </div>

            <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-[0.18em] text-slate-400">ID метаданных</div>
                  <div className="mt-1 text-sm text-slate-600">Укажи один или несколько внешних ID, чтобы контейнер сериала сразу получил полные метаданные.</div>
                </div>
                <button
                  type="button"
                  onClick={() => void importMetadata()}
                  disabled={importing}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {importing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  {importing ? 'Импортируем...' : 'Подтянуть метаданные'}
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

            <div className="grid gap-4 md:grid-cols-[1fr_180px]">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Оригинальное название</span>
                <input
                  value={originalTitle}
                  onChange={(event) => setOriginalTitle(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Год</span>
                <input
                  value={releaseYear}
                  onChange={(event) => setReleaseYear(event.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Начало показа</span>
                <input
                  value={releaseStartText}
                  onChange={(event) => setReleaseStartText(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Тип контента</span>
                <input
                  value={contentType}
                  onChange={(event) => setContentType(event.target.value)}
                  placeholder="TV Сериал, Аниме сериал, Фильм"
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Серий по метаданным</span>
                <input
                  value={expectedEpisodeCount}
                  onChange={(event) => setExpectedEpisodeCount(event.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                  placeholder="Например 12"
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Статус релиза</span>
                <input
                  value={productionStatus}
                  onChange={(event) => setProductionStatus(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Возрастной рейтинг</span>
                <input
                  value={ageRating}
                  onChange={(event) => setAgeRating(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium text-slate-700">Возрастное ограничение</span>
                <input
                  value={ageRestriction}
                  onChange={(event) => setAgeRestriction(event.target.value)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
                />
              </label>
            </div>

            <label className="grid gap-2 text-sm">
              <span className="font-medium text-slate-700">Описание</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={6}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-sky-400"
              />
            </label>
          </div>

          <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-5">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Что произойдёт дальше</div>
            <div className="mt-4 grid gap-3">
              {[
                'Сериал появится в списке выбора при загрузке эпизодов.',
                'Для него можно будет добавлять сезоны, серии и несколько озвучек.',
                'Плеер автоматически получит переключение сезона, серии и дубляжа.',
              ].map((item) => (
                <div key={item} className="rounded-[1rem] border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-600">
                  {item}
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-[1rem] border border-dashed border-slate-200 bg-white px-4 py-4 text-sm leading-6 text-slate-500">
              Контейнер сериала сам по себе не является эпизодом. Это корневая сущность для всей сериаловой структуры.
            </div>

            {metadataPosterUrl ? (
              <div className="mt-5 grid gap-3 rounded-[1rem] border border-slate-200 bg-white p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-slate-400">Постер сериала</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={metadataPosterUrl} alt="Постер сериала" className="aspect-[2/3] w-full rounded-2xl border border-slate-200 object-cover" />
                <div className="text-sm leading-6 text-slate-500">Этот постер будет автоматически прикреплён к контейнеру сериала и унаследован новыми сериями.</div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
            {submitting ? 'Создаём...' : 'Создать сериал'}
          </button>
          <div className="text-sm text-slate-500">{status ?? 'После создания контейнера можно сразу переходить к загрузке серий.'}</div>
        </div>
      </form>
    </section>
  );
}
