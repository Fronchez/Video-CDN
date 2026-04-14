'use client';

import { AccessGuard } from '../../../components/access-guard';
import { CategoryManager } from '../../../components/category-manager';
import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';

export default function AdminCategoriesPage() {
  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-96px)] bg-[#f4f7fb] pb-12">
          <Section
            eyebrow="Админка / Категории"
            title="Категории и древовидная структура"
            description="Создавай новые категории, редактируй slug и описание, назначай родителя и собирай структуру витрины и сериалов."
          >
            <div className="grid gap-6">
              <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
                <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                  <div className="max-w-3xl">
                    <div className="text-[11px] font-medium uppercase tracking-[0.25em] text-slate-400">Категорийный контур</div>
                    <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                      Собирай витрину, деревья разделов и навигацию платформы без хаоса.
                    </div>
                    <div className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">
                      Управляй публичными категориями, сериалами, аниме-подкатегориями, slug-структурой и видимостью разделов из единого редактора.
                    </div>
                  </div>
                  <div className="grid gap-3">
                    {[
                      'Корневые разделы и подкатегории',
                      'Slug и навигационные маршруты',
                      'Структура витрины и сериалов',
                    ].map((item) => (
                      <div key={item} className="rounded-[1.5rem] border border-white/8 bg-white/[0.03] px-5 py-4 text-sm leading-6 text-slate-200">
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <CategoryManager />
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
