'use client';

import Link from 'next/link';
import { Activity, Database, FolderTree, KeyRound, Rows3, Shield, Users, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AccessGuard } from '../../components/access-guard';
import { AppShell } from '../../components/shell';
import { Section } from '../../components/section';
import { clientGet, useAuthSession } from '../../lib/auth';

export default function AdminHomePage() {
  const [dashboard, setDashboard] = useState<any | null>(null);
  const { session, ready } = useAuthSession();
  const adminSections: Array<{
    label: string;
    href: string;
    description: string;
    icon: typeof Video;
  }> = [
    {
      label: 'Видео',
      href: '/admin/videos',
      description: 'Загрузка, модерация, публикация и полное удаление контента.',
      icon: Video,
    },
    {
      label: 'Сериалы',
      href: '/admin/series',
      description: 'Отдельный реестр контейнеров сериалов, план серий и прогресс по озвучкам.',
      icon: Rows3,
    },
    {
      label: 'Пользователи',
      href: '/admin/users',
      description: 'Создание аккаунтов, назначение ролей, API-ключи, сайты и лимиты.',
      icon: Users,
    },
    {
      label: 'Настройки',
      href: '/admin/settings',
      description: 'Домены, CORS, embed-параметры и конфигурация платформы.',
      icon: Shield,
    },
    {
      label: 'Категории',
      href: '/admin/categories',
      description: 'CRUD категорий, подкатегории, slug и структура публичной витрины.',
      icon: FolderTree,
    },
    {
      label: 'Роли и права',
      href: '/admin/roles',
      description: 'Матрица permission-key, роли пользователей и аудит отказов доступа.',
      icon: KeyRound,
    },
  ];

  useEffect(() => {
    if (!ready || !session.isAuthenticated || !session.hasAdminAccess) {
      return;
    }
    clientGet('/admin/dashboard').then(setDashboard).catch(() => setDashboard(null));
  }, [ready, session.hasAdminAccess, session.isAuthenticated]);

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="pb-10">
          <Section
            eyebrow="Админка"
            title="Операционный центр платформы"
            description="Следи за загрузками, состоянием хранения, модерацией и playback-инвентарём из одной рабочей поверхности."
          >
            <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
              <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                <div className="max-w-3xl">
                  <div className="text-[11px] font-medium uppercase tracking-[0.28em] text-slate-400">Контрольная зона</div>
                  <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                    Управляй видео, пользователями, хранением и публикацией без лишнего шума.
                  </div>
                  <div className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                    Единая админская поверхность для модерации загрузок, контроля доступов, управления пользователями, категориями и системными настройками.
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {[
                    'Контроль очереди обработки и прогресса HLS/MP4',
                    'Управление ролями, лимитами и API-ключами',
                    'Категории, GEO-блокировки и настройки платформы',
                  ].map((item) => (
                    <div key={item} className="rounded-[1.5rem] border border-white/8 bg-white/[0.03] px-5 py-4 text-sm leading-6 text-slate-200">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-8 app-grid-auto">
              {[
                ['Видео', dashboard?.stats?.videos ?? 0, Video],
                ['Пользователи', dashboard?.stats?.users ?? 0, Shield],
                ['Просмотры', dashboard?.stats?.views ?? 0, Activity],
                ['Хранилище', dashboard?.stats?.storageUsageLabel ?? '0 МБ', Database],
              ].map(([label, value, Icon]) => (
                <div key={label as string} className="app-kpi text-white">
                  <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400">
                    <Icon className="h-4 w-4" />
                    {label}
                  </div>
                  <div className="mt-4 text-4xl font-semibold">{value as string | number}</div>
                </div>
              ))}
            </div>
            </div>
          </Section>
        </div>

        <div className="bg-[#f4f7fb] pb-10">
          <Section title="Разделы админки" description="Быстрые входы в основные рабочие зоны: модерация видео, управление пользователями и настройками платформы.">
            <div className="app-card-grid">
              {adminSections.map(({ label, href, description, icon: Icon }) => (
                <Link key={label} href={href} className="app-panel rounded-[2rem] p-6 transition hover:-translate-y-0.5 hover:shadow-[0_28px_80px_rgba(15,23,42,0.1)]">
                  <div className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                    <Icon className="h-5 w-5 text-sky-500" />
                    {label}
                  </div>
                  <div className="mt-3 text-sm leading-6 text-slate-500">{description}</div>
                </Link>
              ))}
            </div>
          </Section>

          <Section title="Последние загрузки" description="Новые видео, ожидающие модерации, проверки метаданных или настройки embed-доступа.">
            <div className="app-panel overflow-hidden rounded-[2rem]">
              <div className="grid divide-y divide-slate-100">
                {(dashboard?.recentUploads ?? []).map((video: any) => (
                  <div key={video.id} className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_auto_auto] md:items-center">
                    <div>
                      <div className="font-medium text-slate-950">{video.title}</div>
                      <div className="mt-1 text-sm text-slate-500">
                        {video.owner.name} • {new Date(video.createdAt).toLocaleString('ru-RU')}
                      </div>
                    </div>
                    <div className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{video.status}</div>
                    <a href={`/admin/videos`} className="rounded-full border border-slate-200 px-4 py-2 text-sm text-slate-700 transition hover:border-slate-300 hover:text-slate-950">
                      Открыть реестр
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
