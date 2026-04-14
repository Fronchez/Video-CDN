'use client';

import Link from 'next/link';
import { useAuthSession } from '../lib/auth';
import { Section } from './section';
import { VideoTable } from './video-table';

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string }>;
};

export function CatalogSidebarGate({ topLevelCategories }: { topLevelCategories: CategoryItem[] }) {
  const { session, ready } = useAuthSession();

  if (!ready) {
    return (
      <div className="app-panel-dark rounded-[2rem] p-6">
        <div className="h-48 animate-pulse rounded-[1.5rem] bg-white/10" />
      </div>
    );
  }

  if (!session.isAuthenticated) {
    return (
      <div className="app-panel rounded-[2rem] p-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-400">Категории</p>
        <div className="mt-5 rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5 text-sm leading-7 text-slate-600">
          Разделы фильмов, сериалов, аниме и блокировок доступны только после входа в систему.
          <div className="mt-4">
            <Link href="/login" className="inline-flex rounded-2xl bg-slate-950 px-4 py-3 font-medium text-white transition hover:bg-slate-800">
              Войти в систему
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-panel rounded-[2rem] p-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-400">Категории</p>
      <div className="mt-6 grid gap-3">
        {topLevelCategories.map((category) => (
          <div key={category.id} className="rounded-[1.25rem] border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-950">{category.name}</span>
              <span className="text-slate-400">{category.slug}</span>
            </div>
            {category.children?.length ? (
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                {category.children.map((child) => (
                  <span key={child.id} className="rounded-full border border-slate-200 bg-white px-3 py-1">
                    {child.name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CatalogLibraryGate({
  videos,
  currentCategoryName,
}: {
  videos: any[];
  currentCategoryName?: string;
}) {
  const { session, ready } = useAuthSession();

  if (!ready) {
    return (
      <div className="rounded-t-[2.5rem] bg-[#f4f7fb] pt-6">
        <Section eyebrow="Библиотека" title="Загружаем каталог" description="Проверяем сессию и доступ к библиотеке.">
          <div className="h-40 animate-pulse rounded-[2rem] bg-slate-200" />
        </Section>
      </div>
    );
  }

  if (!session.isAuthenticated) {
    return (
      <div className="rounded-t-[2.5rem] bg-[#f4f7fb] pt-6">
        <Section
          eyebrow="Библиотека"
          title="Каталог доступен после входа"
          description="Для гостей мы скрываем таблицы, категории и навигацию по разделам. Авторизуйся, и откроется полный каталог фильмов, сериалов и аниме."
        >
          <div className="app-panel rounded-[2rem] p-8">
            <div className="max-w-2xl">
              <div className="text-sm leading-7 text-slate-600">
                После входа будут доступны:
                <br />
                фильмы, сериалы, аниме, блокировки, таблица публикаций, карточки видео и персональный кабинет.
              </div>
              <div className="mt-6">
                <Link
                  href="/login"
                  className="inline-flex rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  Войти в систему
                </Link>
              </div>
            </div>
          </div>
        </Section>
      </div>
    );
  }

  return (
    <div className="rounded-t-[2.5rem] bg-[#f4f7fb] pt-6">
      <Section
        eyebrow="Библиотека"
        title={currentCategoryName ?? 'Опубликованный каталог'}
        description="Каталог публикаций доступен только авторизованным пользователям."
      >
        <VideoTable videos={videos} mode="catalog" />
      </Section>
    </div>
  );
}
