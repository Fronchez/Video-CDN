import { AppShell } from '../components/shell';
import { CatalogLibraryGate, CatalogSidebarGate } from '../components/catalog-access-gate';
import { HomeActions } from '../components/home-actions';
import { apiGet } from '../lib/api';

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const category = params.category;
  const [videos, categories] = await Promise.all([
    apiGet<any[]>(`/videos${category ? `?category=${encodeURIComponent(category)}` : ''}`),
    apiGet<any[]>('/categories'),
  ]);

  const publicRootSlugs = new Set(['movies', 'series', 'anime', 'blocked']);
  const allowedCategorySlugs = new Set(['movies', 'series', 'anime', 'anime-series', 'anime-movies', 'blocked']);
  const topLevelCategories = categories.filter(
    (category) => !category.parentId && publicRootSlugs.has(category.slug) && category.visible,
  );
  const currentCategory = categories.find((item) => item.slug === category && allowedCategorySlugs.has(item.slug));

  const quickStats = [
    { label: 'Видео в каталоге', value: videos.length },
    { label: 'Разделы', value: topLevelCategories.length },
    { label: 'Активный режим', value: currentCategory?.name ?? 'Весь каталог' },
  ];

  return (
    <AppShell>
      <section className="app-section pt-6 sm:pt-8">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid gap-6">
            <div className="app-panel rounded-[2rem] p-5 sm:p-6">
              <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="max-w-3xl">
                  <div className="text-[11px] font-medium uppercase tracking-[0.28em] text-slate-400">Рабочая поверхность</div>
                  <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                    {currentCategory ? currentCategory.name : 'Весь каталог'}
                  </div>
                  <div className="mt-3 max-w-2xl text-sm leading-7 text-slate-600 sm:text-[15px]">
                    Каталог, публикации, кабинет и административные инструменты без лишних hero-блоков и визуального шума.
                  </div>
                </div>
                <HomeActions />
              </div>

              <div className="mt-6 app-grid-auto">
                {quickStats.map((item) => (
                  <div key={item.label} className="rounded-[1.5rem] border border-slate-200 bg-slate-50 px-5 py-4">
                    <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">{item.label}</div>
                    <div className="mt-3 text-2xl font-semibold text-slate-950">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="app-panel rounded-[2rem] p-5 sm:p-6">
              <div className="grid gap-3 lg:grid-cols-3">
                {[
                  ['Обработка', 'GPU/NVENC, HLS, MP4 и прогресс генерации по этапам.'],
                  ['Структура', 'Фильмы, сериалы, сезоны, серии, озвучки и категории.'],
                  ['Управление', 'Роли, сайты, API-ключи, embed и настройки доступа.'],
                ].map(([title, text]) => (
                  <div key={title} className="rounded-[1.5rem] border border-slate-200 bg-white px-5 py-4">
                    <div className="text-sm font-semibold text-slate-950">{title}</div>
                    <div className="mt-2 text-sm leading-6 text-slate-500">{text}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <CatalogSidebarGate topLevelCategories={topLevelCategories} />
        </div>
      </section>
      <CatalogLibraryGate videos={videos} currentCategoryName={currentCategory?.name} />
    </AppShell>
  );
}
