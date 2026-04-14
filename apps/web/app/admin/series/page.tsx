'use client';

import Link from 'next/link';
import { ArrowRight, Clapperboard, LoaderCircle, RefreshCw, Rows3, Search, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';
import { clientGet } from '../../../lib/auth';

type SeriesEpisode = {
  id: string;
  publicId: string;
  title: string;
  episodeTitle?: string | null;
  dubbingLabel?: string | null;
  dubbingOrder?: number | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  status: string;
  accessLevel: string;
  createdAt: string;
};

type SeriesRow = {
  id: string;
  publicId: string;
  title: string;
  originalTitle?: string | null;
  releaseYear?: number | null;
  contentType?: string | null;
  productionStatus?: string | null;
  expectedEpisodeCount?: number | null;
  metadataSource?: string | null;
  primaryPosterUrl?: string | null;
  episodes?: SeriesEpisode[];
};

type DubSummary = {
  label: string;
  count: number;
  processingCount: number;
};

function episodeKey(episode: SeriesEpisode) {
  return `${episode.seasonNumber ?? 1}:${episode.episodeNumber ?? episode.id}`;
}

function dubbingLabel(value?: string | null) {
  return value?.trim() || 'Без озвучки';
}

function summarizeDubs(series: SeriesRow): DubSummary[] {
  const byDub = new Map<string, { label: string; order: number; episodes: Set<string>; processingCount: number }>();

  for (const episode of series.episodes ?? []) {
    const label = dubbingLabel(episode.dubbingLabel);
    const current = byDub.get(label) ?? {
      label,
      order: episode.dubbingOrder ?? Number.MAX_SAFE_INTEGER,
      episodes: new Set<string>(),
      processingCount: 0,
    };

    current.order = Math.min(current.order, episode.dubbingOrder ?? Number.MAX_SAFE_INTEGER);
    current.episodes.add(episodeKey(episode));
    if (['UPLOADED', 'QUEUED', 'PROCESSING'].includes(episode.status)) {
      current.processingCount += 1;
    }
    byDub.set(label, current);
  }

  return Array.from(byDub.values())
    .sort((left, right) => left.order - right.order || left.label.localeCompare(right.label, 'ru'))
    .map((item) => ({
      label: item.label,
      count: item.episodes.size,
      processingCount: item.processingCount,
    }));
}

function uniqueEpisodeCount(series: SeriesRow) {
  return new Set((series.episodes ?? []).map(episodeKey)).size;
}

function progressLabel(expected: number | null | undefined, added: number) {
  if (!expected) {
    return `${added} добавлено`;
  }
  if (added > expected) {
    return `${added}/${expected} (+${added - expected})`;
  }
  return `${added}/${expected}`;
}

export default function AdminSeriesPage() {
  const [series, setSeries] = useState<SeriesRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadSeries() {
    setLoading(true);
    setError(null);
    try {
      const rows = await clientGet<SeriesRow[]>('/videos?seriesOnly=true&includeEpisodes=true');
      setSeries(rows);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить реестр сериалов.');
      setSeries([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSeries();
  }, []);

  const filteredSeries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return series;
    }

    return series.filter((item) =>
      [item.title, item.originalTitle, item.contentType, item.productionStatus, item.metadataSource]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [query, series]);

  const totals = useMemo(() => {
    const expected = series.reduce((sum, item) => sum + Number(item.expectedEpisodeCount ?? 0), 0);
    const added = series.reduce((sum, item) => sum + uniqueEpisodeCount(item), 0);
    const dubs = new Set(series.flatMap((item) => summarizeDubs(item).map((dub) => `${item.id}:${dub.label}`))).size;
    return { expected, added, dubs };
  }, [series]);
  const kpis: Array<[string, string | number, LucideIcon]> = [
    ['Сериалов', series.length, Rows3],
    ['Серий добавлено', totals.added, Clapperboard],
    ['Серий по метаданным', totals.expected || '—', Search],
  ];

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-72px)] overflow-x-hidden bg-[linear-gradient(180deg,#eef3f8_0%,#f8fafc_28%,#f7f9fb_100%)] pb-12">
          <Section
            eyebrow="Админка / Сериалы"
            title="Реестр созданных сериалов"
            description="Здесь отображаются только контейнеры сериалов. Серии используются для подсчётов по озвучкам, но не выводятся отдельными строками."
            className="max-w-[1520px] px-4 sm:px-6 xl:px-8"
          >
            <div className="grid gap-6">
              <div className="grid gap-4 md:grid-cols-3">
                {kpis.map(([label, value, Icon]) => (
                  <div key={label} className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs uppercase tracking-[0.18em] text-slate-400">{label}</div>
                        <div className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">{value}</div>
                      </div>
                      <div className="rounded-2xl bg-slate-950 p-3 text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-4 shadow-[0_18px_50px_rgba(15,23,42,0.06)] backdrop-blur">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <label className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Поиск по сериалам, оригинальному названию, типу или источнику метаданных"
                      className="w-full rounded-[1.35rem] border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-sky-400"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Link href="/admin/videos" className="inline-flex items-center justify-center rounded-full border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-950">
                      Общий видеоцентр
                    </Link>
                    <button
                      type="button"
                      onClick={() => void loadSeries()}
                      disabled={loading}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      Обновить
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,0.08)]">
                <div className="overflow-x-auto">
                  <table className="min-w-[1040px] w-full border-collapse text-left">
                    <thead className="bg-slate-950 text-white">
                      <tr className="text-xs uppercase tracking-[0.16em] text-slate-300">
                        <th className="px-5 py-4 font-medium">Сериал</th>
                        <th className="px-5 py-4 font-medium">Тип / статус</th>
                        <th className="px-5 py-4 font-medium">Серии</th>
                        <th className="px-5 py-4 font-medium">Озвучки</th>
                        <th className="px-5 py-4 font-medium">Действия</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-500">
                            <LoaderCircle className="mx-auto mb-3 h-6 w-6 animate-spin text-sky-500" />
                            Загружаем сериалы...
                          </td>
                        </tr>
                      ) : error ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-12 text-center text-sm text-rose-600">{error}</td>
                        </tr>
                      ) : filteredSeries.length ? (
                        filteredSeries.map((item) => {
                          const added = uniqueEpisodeCount(item);
                          const dubs = summarizeDubs(item);
                          const expected = item.expectedEpisodeCount ?? null;
                          const percent = expected ? Math.min(100, Math.round((added / expected) * 100)) : 0;

                          return (
                            <tr key={item.id} className="align-top transition hover:bg-slate-50/80">
                              <td className="px-5 py-5">
                                <div className="flex gap-4">
                                  <div className="h-24 w-16 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                                    {item.primaryPosterUrl ? (
                                      <img src={item.primaryPosterUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                                        <Rows3 className="h-5 w-5" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-950">{item.title}</div>
                                    {item.originalTitle ? <div className="mt-1 text-sm text-slate-500">{item.originalTitle}</div> : null}
                                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                                      {item.releaseYear ? <span className="rounded-full bg-slate-100 px-2.5 py-1">{item.releaseYear}</span> : null}
                                      {item.metadataSource ? <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">{item.metadataSource}</span> : null}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-5">
                                <div className="text-sm font-medium text-slate-900">{item.contentType || 'Тип не указан'}</div>
                                <div className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                  {item.productionStatus || 'Статус не указан'}
                                </div>
                              </td>
                              <td className="px-5 py-5">
                                <div className="text-2xl font-semibold tracking-tight text-slate-950">{progressLabel(expected, added)}</div>
                                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: expected ? `${percent}%` : added ? '100%' : '0%' }} />
                                </div>
                                <div className="mt-2 text-xs text-slate-500">
                                  {expected ? `${percent}% от плана из метаданных` : 'План серий пока не найден в метаданных'}
                                </div>
                              </td>
                              <td className="px-5 py-5">
                                {dubs.length ? (
                                  <div className="flex max-w-xl flex-wrap gap-2">
                                    {dubs.map((dub) => (
                                      <span key={dub.label} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                                        {dub.label}: {progressLabel(expected, dub.count)}
                                        {dub.processingCount ? `, обработка ${dub.processingCount}` : ''}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-sm text-slate-400">Озвучки ещё не добавлены</div>
                                )}
                              </td>
                              <td className="px-5 py-5">
                                <Link
                                  href={`/admin/videos/${item.publicId}/episodes`}
                                  className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                                >
                                  Управлять
                                  <ArrowRight className="h-4 w-4" />
                                </Link>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-500">
                            Созданные сериалы не найдены. Создай контейнер сериала в видеоцентре, и он появится здесь без отдельных серий.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
