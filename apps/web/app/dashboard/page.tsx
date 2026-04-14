'use client';

import Link from 'next/link';
import { Activity, ShieldCheck, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AccessGuard } from '../../components/access-guard';
import { AppShell } from '../../components/shell';
import { Section } from '../../components/section';
import { VideoTable } from '../../components/video-table';
import { clientGet, fetchCurrentUser, useAuthSession } from '../../lib/auth';

export default function DashboardPage() {
  const [videos, setVideos] = useState<any[]>([]);
  const [user, setUser] = useState<any | null>(null);
  const { session, ready } = useAuthSession();

  async function load() {
    try {
      const profile = await fetchCurrentUser();
      setUser(profile);
      const ownVideos = await clientGet<any[]>(`/videos?ownerId=${profile.id}`);
      setVideos(ownVideos);
    } catch {
      setVideos([]);
      setUser(null);
    }
  }

  useEffect(() => {
    if (!ready || !session.isAuthenticated) {
      return;
    }
    load();
  }, [ready, session.isAuthenticated]);

  const processingCount = videos.filter((video) => ['UPLOADED', 'QUEUED', 'PROCESSING'].includes(video.status)).length;
  const readyCount = videos.filter((video) => video.status === 'READY').length;
  const blockedCount = videos.filter((video) => ['BLOCKED', 'HIDDEN'].includes(video.status)).length;
  const totalViews = videos.reduce((total, item) => total + (item._count?.views ?? 0), 0);
  const isUploader = session.hasUploadAccess && !session.hasAdminAccess;
  const isViewerOnly = session.isViewerOnly;
  const roleEyebrow = session.hasAdminAccess
    ? 'Административный кабинет'
    : session.hasModeratorAccess
      ? 'Кабинет модерации'
      : isUploader
        ? 'Кабинет автора'
        : 'Личный кабинет';
  const roleTitle = session.hasAdminAccess
    ? 'Операционный центр администратора'
    : session.hasModeratorAccess
      ? 'Рабочая зона модератора и контроля ограничений'
      : isUploader
        ? 'Панель автора для загрузки, публикации и embed-настроек'
        : 'Личный кабинет для доступа к аккаунту и просмотренному каталогу';
  const roleDescription = session.hasAdminAccess
    ? 'Контролируй каталог, обработку, пользователей и публикации из одного места.'
    : session.hasModeratorAccess
      ? 'Проверяй блокировки, статусы публикации и ограничения по доступу без лишних административных разделов.'
      : isUploader
        ? 'Следи за собственными видео, проверяй очередь обработки, управляй публикацией и своими площадками.'
        : 'Здесь доступны профиль, API-ключ, сайты, настройки встраивания и история твоего контента.';
  const statTiles = session.isViewerOnly
    ? [
        ['Статус аккаунта', 'Доступ к каталогу активен'],
        ['Персональные настройки', 'API-ключ, сайты и embed-параметры'],
        ['Просмотренные материалы', `${totalViews} просмотров засчитано в аналитике`],
        ['Доступ к загрузке', user?.canUpload ? 'Разрешён' : 'Отключён'],
      ]
    : [
        ['Статус аккаунта', user?.canUpload ? 'Загрузка разрешена' : 'Загрузка отключена'],
        ['Публикации', `${readyCount} готовы к выдаче`],
        ['Очередь', `${processingCount} в обработке`],
        ['Ограничения', `${blockedCount} скрыто или заблокировано`],
      ];
  const kpiTiles = session.isViewerOnly
    ? [
        ['Настройки профиля', 'Активны', ShieldCheck],
        ['Сайты и embed', user?.sites?.length ?? 0, Video],
        ['Просмотры', totalViews, Activity],
      ]
    : [
        ['Мои видео', videos.length, Video],
        ['Загрузка', user?.canUpload ? 'Разрешена' : 'Отключена', ShieldCheck],
        ['Просмотры', totalViews, Activity],
      ];

  return (
    <AppShell>
      <AccessGuard>
        <div className="pb-12">
          <Section
            eyebrow={roleEyebrow}
            title={roleTitle}
            description={roleDescription}
          >
            <div className="grid gap-6">
              <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
                <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                  <div className="max-w-3xl">
                    <div className="text-[11px] font-medium uppercase tracking-[0.26em] text-slate-400">{roleEyebrow}</div>
                    <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                      {session.isViewerOnly
                        ? 'Безопасная персональная зона без административных инструментов и лишних действий.'
                        : 'Личная рабочая зона для управления публикациями, обработкой и доступом.'}
                    </div>
                    <div className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                      {session.isViewerOnly
                        ? 'Здесь собраны только те инструменты, которые относятся к твоему аккаунту: профиль, сайты, API-ключи и настройки отображения.'
                        : 'Здесь ты контролируешь собственный каталог, прогресс обработки, настройки аккаунта, ограничения доступа и быстрые переходы к embed-инструментам.'}
                    </div>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <Link href="/dashboard/settings" className="inline-flex items-center rounded-full border border-white/10 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15">
                        {session.isViewerOnly ? 'Открыть мои настройки' : 'Открыть рабочие настройки'}
                      </Link>
                      {session.hasModeratorAccess && !session.hasAdminAccess ? (
                        <Link href="/blocked" className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08] hover:text-white">
                          Открыть контур блокировок
                        </Link>
                      ) : null}
                      {session.hasAdminAccess ? (
                        <Link href="/admin/videos" className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08] hover:text-white">
                          Перейти в видеоцентр
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {statTiles.map(([label, value]) => (
                      <div key={label} className="rounded-[1.5rem] border border-white/8 bg-white/[0.03] px-5 py-4">
                        <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">{label}</div>
                        <div className="mt-3 text-base font-semibold text-white">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="app-grid-auto">
                {kpiTiles.map(([label, value, Icon]) => (
                  <div key={label as string} className="app-kpi text-white">
                    <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400">
                      <Icon className="h-4 w-4" />
                      {label}
                    </div>
                    <div className="mt-4 text-3xl font-semibold">{value as string | number}</div>
                  </div>
                ))}
              </div>
            </div>
          </Section>
        </div>
        <div className="bg-[#f4f7fb] pb-10">
          <Section
            title={session.isViewerOnly ? 'Персональный контур аккаунта' : 'Мои видео'}
            description={
              session.isViewerOnly
                ? 'Только персональные настройки и твой собственный реестр. Административные и модерационные действия скрыты.'
                : 'Личный реестр контента владельца с теми же рабочими действиями и статусами, что и в админской панели.'
            }
          >
            <div className="grid gap-6">
              <div className="app-panel rounded-[2rem] p-5 sm:p-6">
                <div className="grid gap-3 lg:grid-cols-3">
                  {(
                    session.isViewerOnly
                      ? [
                          ['Мой доступ', 'Каталог и личный кабинет доступны, а административные операции скрыты.'],
                          ['Настройки профиля', 'API-ключ, сайты, кастомизация плеера и параметры страницы собраны в одном месте.'],
                          ['Приватность ролей', 'Интерфейс показывает только функции, разрешённые твоей группе пользователей.'],
                        ]
                      : [
                          ['Готово к просмотру', `${readyCount} видео опубликовано или доступно`],
                          ['Требует внимания', `${processingCount} задач ещё в очереди или кодируются`],
                          ['Личный контроль', 'Настройки профиля, API-ключ, сайты и embed доступны в одном месте'],
                        ]
                  ).map(([title, text]) => (
                    <div key={title} className="rounded-[1.5rem] border border-slate-200 bg-slate-50 px-5 py-4">
                      <div className="text-sm font-semibold text-slate-950">{title}</div>
                      <div className="mt-2 text-sm leading-6 text-slate-500">{text}</div>
                    </div>
                  ))}
                </div>
              </div>
              <VideoTable videos={videos} mode="dashboard" />
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
