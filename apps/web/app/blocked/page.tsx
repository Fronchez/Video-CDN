'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../../components/shell';
import { Section } from '../../components/section';
import { clientGet, useAuthSession } from '../../lib/auth';

const PAGE_SIZE = 15;

function formatDate(value: string) {
  const date = new Date(value);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

function countryBadgeClass(country: string) {
  if (country === 'ALL') {
    return 'bg-[#ef7d82] text-white';
  }
  if (country === 'RU') {
    return 'bg-[#ef6d70] text-white';
  }
  if (country === 'TR') {
    return 'bg-[#f09174] text-white';
  }
  return 'bg-[#f0b55f] text-white';
}

function buildPageWindow(currentPage: number, totalPages: number) {
  if (totalPages <= 1) {
    return [1];
  }

  const pages = new Set<number>([1, totalPages, currentPage, currentPage - 1, currentPage + 1, currentPage - 2, currentPage + 2]);
  return Array.from(pages)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((left, right) => left - right);
}

type BlockedVideo = {
  id: string;
  publicId: string;
  title: string;
  slug: string;
  status: string;
  createdAt: string;
  description?: string | null;
  moderationNotes?: string | null;
  geoBlockedEpisodesText?: string | null;
  embedSettings?: {
    geoBlockedCountriesJson?: string[] | null;
  } | null;
};

function Pagination({
  currentPage,
  totalPages,
  onChange,
}: {
  currentPage: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const windowPages = buildPageWindow(currentPage, totalPages);

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, currentPage - 1))}
        disabled={currentPage === 1}
        className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white transition hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        ‹
      </button>
      {windowPages.map((page, index) => {
        const previous = windowPages[index - 1];
        const needsGap = previous && page - previous > 1;
        return (
          <div key={page} className="flex items-center gap-2">
            {needsGap ? <span className="px-1 text-slate-300">…</span> : null}
            <button
              type="button"
              onClick={() => onChange(page)}
              className={`inline-flex h-8 min-w-8 items-center justify-center rounded border px-2 transition ${
                page === currentPage
                  ? 'border-sky-500 bg-sky-500 text-white shadow-[0_8px_20px_rgba(14,165,233,0.28)]'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-700'
              }`}
            >
              {page}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage === totalPages}
        className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white transition hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        ›
      </button>
    </div>
  );
}

export default function BlockedPage() {
  const { session, ready } = useAuthSession();
  const [videos, setVideos] = useState<BlockedVideo[]>([]);
  const [searchMode, setSearchMode] = useState<'title' | 'country'>('title');
  const [query, setQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<'ALL' | 'RU' | 'TR' | 'OTHER'>('ALL');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!ready || !session.isAuthenticated || !session.hasModeratorAccess) {
      return;
    }
    clientGet<BlockedVideo[]>('/videos?blockedOnly=true').then(setVideos).catch(() => setVideos([]));
  }, [ready, session.hasModeratorAccess, session.isAuthenticated]);

  const countries = useMemo(() => {
    const values = new Set<string>();
    videos.forEach((video) => {
      const list = Array.isArray(video.embedSettings?.geoBlockedCountriesJson) ? video.embedSettings?.geoBlockedCountriesJson : [];
      list.forEach((country) => values.add(country));
    });
    return Array.from(values).sort();
  }, [videos]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return videos.filter((video) => {
      const countryList = Array.isArray(video.embedSettings?.geoBlockedCountriesJson) ? video.embedSettings.geoBlockedCountriesJson : [];
      const matchesCountry =
        countryFilter === 'ALL'
          ? true
          : countryFilter === 'OTHER'
            ? countryList.some((country) => !['RU', 'TR', 'ALL'].includes(country))
            : countryList.includes(countryFilter);

      if (!matchesCountry) {
        return false;
      }

      if (!normalized) {
        return true;
      }

      if (searchMode === 'country') {
        return countryList.join(' ').toLowerCase().includes(normalized);
      }

      return [video.title, video.slug, video.description ?? '', video.moderationNotes ?? ''].join(' ').toLowerCase().includes(normalized);
    });
  }, [countryFilter, query, searchMode, videos]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, searchMode, countryFilter]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const totalBlocked = videos.length;
  const withGeoRules = videos.filter((video) => Array.isArray(video.embedSettings?.geoBlockedCountriesJson) && video.embedSettings.geoBlockedCountriesJson.length).length;
  const fullBlocked = videos.filter((video) =>
    Array.isArray(video.embedSettings?.geoBlockedCountriesJson) && video.embedSettings.geoBlockedCountriesJson.includes('ALL'),
  ).length;

  return (
    <AppShell>
      <div className="min-h-[calc(100svh-96px)] bg-[#f4f7fb]">
        {!ready ? (
          <Section title="Блокировки" description="Проверяем доступ к разделу.">
            <div className="h-48 animate-pulse rounded-[1.5rem] bg-slate-200" />
          </Section>
        ) : !session.isAuthenticated ? (
          <Section
            title="Блокировки доступны после входа"
            description="Для гостей раздел с таблицами блокировок скрыт. После авторизации будут доступны все реестры и фильтры."
          >
            <div className="app-panel rounded-[2rem] p-8">
              <div className="max-w-2xl text-sm leading-7 text-slate-600">
                Войди в систему, чтобы просматривать список GEO-блокировок, ограничений по сериям и историю модерации.
              </div>
              <div className="mt-6">
                <Link href="/login" className="inline-flex rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800">
                  Войти в систему
                </Link>
              </div>
            </div>
          </Section>
        ) : !session.hasModeratorAccess ? (
          <Section
            title="Раздел блокировок недоступен для вашей роли"
            description="Этот экран открыт только модераторам и администраторам. Для обычных пользователей, зрителей и загрузчиков он полностью скрыт."
          >
            <div className="app-panel rounded-[2rem] p-8">
              <div className="max-w-2xl text-sm leading-7 text-slate-600">
                В твоём контуре доступны только личный кабинет, каталог, настройки аккаунта и собственные публикации. Работа с ограничениями и GEO-блокировками
                вынесена в отдельную модерационную область.
              </div>
              <div className="mt-6">
                <Link href="/dashboard" className="inline-flex rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800">
                  Вернуться в кабинет
                </Link>
              </div>
            </div>
          </Section>
        ) : (
          <Section
            title="Список заблокированных фильмов и сериалов"
            description="Реестр релизов, скрытых по модерации или ограниченных GEO-правилами плеера. Здесь собраны все выдачи, которые недоступны в отдельных странах или полностью заблокированы."
          >
            <div className="grid gap-6">
              <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
                <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                  <div className="max-w-3xl">
                    <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-400">Контур ограничений</div>
                    <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                      Центр контроля GEO-блокировок, скрытых релизов и модерационных ограничений.
                    </div>
                    <div className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                      Единый рабочий реестр по всем фильмам, сериалам и эпизодам, которые недоступны полностью или ограничены по стране, домену и правилам показа.
                    </div>
                  </div>
                  <div className="app-grid-auto">
                    <div className="app-kpi text-white">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Всего релизов</div>
                      <div className="mt-4 text-4xl font-semibold">{totalBlocked}</div>
                    </div>
                    <div className="app-kpi text-white">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">С GEO-правилами</div>
                      <div className="mt-4 text-4xl font-semibold">{withGeoRules}</div>
                    </div>
                    <div className="app-kpi text-white">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Полный бан</div>
                      <div className="mt-4 text-4xl font-semibold">{fullBlocked}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="app-panel overflow-hidden rounded-[2rem] p-4 sm:p-5">
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={searchMode}
                  onChange={(event) => setSearchMode(event.target.value as 'title' | 'country')}
                  className="h-10 rounded border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                >
                  <option value="title">По названию</option>
                  <option value="country">По стране</option>
                </select>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={searchMode === 'title' ? 'Поиск по названию, slug или заметке...' : 'Введите код страны...'}
                  className="h-10 min-w-[260px] flex-1 rounded border border-slate-200 px-4 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                />
                <select
                  value={countryFilter}
                  onChange={(event) => setCountryFilter(event.target.value as 'ALL' | 'RU' | 'TR' | 'OTHER')}
                  className="h-10 rounded border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                >
                  <option value="ALL">Все страны</option>
                  <option value="RU">Только RU</option>
                  <option value="TR">Только TR</option>
                  {countries.some((country) => !['RU', 'TR', 'ALL'].includes(country)) ? <option value="OTHER">Другие страны</option> : null}
                </select>
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  className="h-10 rounded bg-sky-500 px-5 text-sm font-semibold text-white transition hover:bg-sky-600"
                >
                  Найти
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Pagination currentPage={safePage} totalPages={totalPages} onChange={setPage} />
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-slate-400">
                  <span>Показано</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
                    {filtered.length ? `${(safePage - 1) * PAGE_SIZE + 1}-${Math.min(filtered.length, safePage * PAGE_SIZE)}` : '0'}
                  </span>
                  <span>из</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">{filtered.length}</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[1160px] w-full text-left text-[13px] text-slate-700">
                <thead className="border-b border-slate-200 text-[11px] uppercase tracking-[0.16em] text-slate-500">
                  <tr>
                    <th className="px-3 py-4">Дата</th>
                    <th className="px-3 py-4">Название</th>
                    <th className="px-3 py-4">Оригинальное название</th>
                    <th className="px-3 py-4">Статус</th>
                    <th className="px-3 py-4">Код</th>
                    <th className="px-3 py-4">Заблокирован в странах</th>
                    <th className="px-3 py-4">Заблокированные серии</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedItems.map((video) => {
                    const countriesList = Array.isArray(video.embedSettings?.geoBlockedCountriesJson)
                      ? video.embedSettings.geoBlockedCountriesJson
                      : [];
                    return (
                      <tr key={video.id} className="border-b border-slate-100 transition hover:bg-[#fafcff]">
                        <td className="px-3 py-3 align-top text-slate-500">
                          <div className="w-24 leading-5">{formatDate(video.createdAt)}</div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="max-w-[260px] font-semibold text-slate-900">{video.title}</div>
                          {video.moderationNotes ? <div className="mt-1 text-xs text-slate-400">{video.moderationNotes}</div> : null}
                        </td>
                        <td className="px-3 py-3 align-top text-slate-600">{video.slug}</td>
                        <td className="px-3 py-3 align-top">
                          <span className="inline-flex rounded bg-[#fff1e9] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d96527]">
                            {video.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <span className="inline-flex rounded bg-[#7dc05b] px-2 py-1 text-[11px] font-semibold text-white">
                            {String(video.publicId).slice(0, 8)}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex max-w-[210px] flex-wrap gap-2">
                            {countriesList.length ? (
                              countriesList.map((country) => (
                                <span key={country} className={`inline-flex rounded px-2 py-1 text-[11px] font-semibold ${countryBadgeClass(country)}`}>
                                  {country}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400">нет GEO-ограничений</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-slate-600">{video.geoBlockedEpisodesText || 'все серии'}</td>
                      </tr>
                    );
                  })}
                  {!pagedItems.length ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-12 text-center text-sm text-slate-400">
                        По текущим фильтрам заблокированные релизы не найдены.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Pagination currentPage={safePage} totalPages={totalPages} onChange={setPage} />
              <div className="text-xs text-slate-400">
                GEO-блокировки берутся из настроек видео и глобальной конфигурации плеера в админке.
              </div>
            </div>
            </div>
            </div>
          </Section>
        )}
      </div>
    </AppShell>
  );
}
