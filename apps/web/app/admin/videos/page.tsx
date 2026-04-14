'use client';

import Link from 'next/link';
import { Activity, Clock3, HardDriveUpload, Rows3, ShieldCheck, Video } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { AppShell } from '../../../components/shell';
import { SeriesCreatePanel } from '../../../components/series-create-panel';
import { Section } from '../../../components/section';
import { BulkImportPanel } from '../../../components/bulk-import-panel';
import { VideoTable } from '../../../components/video-table';
import { VideoUploadPanel } from '../../../components/video-upload-panel';
import { clientGet } from '../../../lib/auth';

export default function AdminVideosPage() {
  const [videos, setVideos] = useState<any[]>([]);
  const [workspaceTab, setWorkspaceTab] = useState<'registry' | 'composer'>('registry');
  const [composerTab, setComposerTab] = useState<'series' | 'upload' | 'import'>('upload');
  const refreshTimersRef = useRef<number[]>([]);

  const loadVideos = useCallback(() => {
    clientGet<any[]>('/videos').then(setVideos).catch(() => setVideos([]));
  }, []);

  const refreshVideosSoon = useCallback(() => {
    loadVideos();
    refreshTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    refreshTimersRef.current = [1000, 3000, 8000, 15000].map((delay) =>
      window.setTimeout(loadVideos, delay),
    );
  }, [loadVideos]);

  useEffect(() => {
    loadVideos();
    return () => {
      refreshTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      refreshTimersRef.current = [];
    };
  }, [loadVideos]);

  const hasProcessingVideos = useMemo(
    () => videos.some((video) => ['UPLOADED', 'QUEUED', 'PROCESSING'].includes(video.status)),
    [videos],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        loadVideos();
      }
    }, hasProcessingVideos ? 5000 : 10000);

    return () => window.clearInterval(timer);
  }, [hasProcessingVideos, loadVideos]);

  function removeVideoFromState(videoId: string) {
    setVideos((current) => current.filter((video) => video.id !== videoId));
  }

  const processingCount = videos.filter((video) => ['UPLOADED', 'QUEUED', 'PROCESSING'].includes(video.status)).length;
  const readyCount = videos.filter((video) => video.status === 'READY').length;
  const blockedCount = videos.filter((video) => ['BLOCKED', 'HIDDEN'].includes(video.status)).length;
  const totalViews = videos.reduce((sum, video) => sum + Number(video._count?.views ?? 0), 0);

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-72px)] overflow-x-hidden bg-[linear-gradient(180deg,#eef3f8_0%,#f8fafc_28%,#f7f9fb_100%)] pb-12">
          <Section
            eyebrow="Админка / Видео"
            title="Видеоцентр платформы"
            description="Рабочая поверхность для загрузки, пакетного управления, модерации и контроля обработки. Реестр растянут под широкие экраны и остаётся читаемым на планшетах и телефонах."
            className="max-w-[1520px] px-4 sm:px-6 xl:px-8"
          >
            <div className="grid gap-8">
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
                {[
                  ['Всего видео', videos.length, Video, 'Весь инвентарь платформы, включая сериалы и эпизоды.'],
                  ['В обработке', processingCount, Clock3, 'Файлы, которые ещё кодируются, режутся в HLS или ждут worker.'],
                  ['Опубликовано', readyCount, ShieldCheck, 'Контент, который уже готов к выдаче и может идти в player/embed.'],
                  ['Просмотры', totalViews, Activity, 'Суммарные просмотры по текущему реестру.'],
                ].map(([label, value, Icon, hint]) => (
                  <div
                    key={label as string}
                    className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)] backdrop-blur"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs uppercase tracking-[0.18em] text-slate-400">{label}</div>
                        <div className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">{value as number}</div>
                      </div>
                      <div className="rounded-2xl bg-slate-950 p-3 text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                    <div className="mt-4 text-sm leading-6 text-slate-500">{hint as string}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-2 shadow-[0_18px_50px_rgba(15,23,42,0.06)] backdrop-blur">
                <div className="grid gap-2 md:grid-cols-2">
                  {[
                    ['registry', 'Операционный реестр', 'Таблица, карточки, модерация и статусы обработки'],
                    ['composer', 'Добавление контента', 'Загрузка видео, создание сериалов и массовый импорт'],
                  ].map(([key, label, hint]) => {
                    const active = workspaceTab === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setWorkspaceTab(key as 'registry' | 'composer')}
                        className={`rounded-[1.55rem] px-5 py-4 text-left transition ${
                          active
                            ? 'bg-slate-950 text-white shadow-[0_18px_40px_rgba(15,23,42,0.16)]'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-sm font-semibold">{label}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs ${active ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-600'}`}>
                            {key === 'registry' ? videos.length : '3 режима'}
                          </span>
                        </div>
                        <div className={`mt-2 text-xs leading-5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>{hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {workspaceTab === 'composer' ? (
                <div className="min-w-0 grid gap-5">
                  <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-4 shadow-[0_18px_50px_rgba(15,23,42,0.06)] backdrop-blur sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Центр добавления контента</div>
                        <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Разделённые сценарии работы с контентом</div>
                        <div className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                          Сначала создавай контейнер сериала, затем загружай его сезоны и серии. Для фильмов и одиночных видео используй отдельную вкладку с метаданными и внешними идентификаторами.
                    </div>
                  </div>
                  <div className="flex w-full flex-col gap-3 lg:w-auto lg:items-end">
                    <Link
                      href="/admin/series"
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
                    >
                      <Rows3 className="h-4 w-4 text-sky-500" />
                      Реестр сериалов
                    </Link>
                  <div className="inline-flex w-full flex-wrap gap-2 rounded-[1.25rem] border border-slate-200 bg-slate-100 p-1.5 lg:w-auto">
                        <button
                          type="button"
                          onClick={() => setComposerTab('upload')}
                          className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
                            composerTab === 'upload' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Загрузка видео
                        </button>
                        <button
                          type="button"
                          onClick={() => setComposerTab('series')}
                          className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
                            composerTab === 'series' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Создать сериал
                        </button>
                        <button
                          type="button"
                          onClick={() => setComposerTab('import')}
                          className={`rounded-[1rem] px-4 py-3 text-sm font-semibold transition ${
                            composerTab === 'import' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Массовый импорт
                        </button>
                      </div>
                  </div>
                  </div>
                  </div>

                  {composerTab === 'series' ? (
                    <SeriesCreatePanel onCreated={refreshVideosSoon} />
                  ) : composerTab === 'import' ? (
                    <BulkImportPanel onImported={refreshVideosSoon} />
                  ) : (
                    <VideoUploadPanel onUploaded={refreshVideosSoon} />
                  )}
                </div>
              ) : (
                <div className="min-w-0 rounded-[2rem] border border-slate-200 bg-white/80 p-4 shadow-[0_20px_60px_rgba(15,23,42,0.06)] backdrop-blur sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Операционный реестр</div>
                      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Все видео, сезоны, серии и озвучки</div>
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-600">
                      <HardDriveUpload className="h-4 w-4 text-amber-500" />
                      Скрытые: {blockedCount} • Очередь: {processingCount}
                    </div>
                  </div>
                  <div className="mt-5">
                    <VideoTable videos={videos} mode="admin" onHardDeleted={removeVideoFromState} onModerated={refreshVideosSoon} />
                  </div>
                </div>
              )}
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
