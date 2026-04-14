'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ReactNode, Suspense } from 'react';
import { getRoleLabel, logoutSession, useAuthSession } from '../lib/auth';
import { usePlatformBranding } from '../lib/platform-branding';
import { LoginScreen } from './login-screen';

function ShellNav({
  pathname,
  isAuthenticated,
  hasAdminAccess,
  hasModeratorAccess,
  hasUploadAccess,
  isViewerOnly,
}: {
  pathname: string;
  isAuthenticated: boolean;
  hasAdminAccess: boolean;
  hasModeratorAccess: boolean;
  hasUploadAccess: boolean;
  isViewerOnly: boolean;
}) {
  const searchParams = useSearchParams();
  const activeCategory = searchParams.get('category');

  const nav = [
    { href: '/?category=movies', label: 'Фильмы', visible: isAuthenticated, category: 'movies' },
    { href: '/?category=series', label: 'Сериалы', visible: isAuthenticated, category: 'series' },
    { href: '/?category=anime', label: 'Аниме', visible: isAuthenticated, category: 'anime' },
    { href: '/blocked', label: 'Блокировки', visible: hasModeratorAccess },
    { href: '/dashboard', label: isViewerOnly ? 'Мой аккаунт' : hasUploadAccess ? 'Кабинет автора' : 'Кабинет', visible: isAuthenticated },
    { href: '/admin', label: 'Админка', visible: hasAdminAccess },
    { href: '/login', label: isAuthenticated ? 'Сменить аккаунт' : 'Вход', visible: true },
  ];

  return (
    <nav className="flex max-w-full gap-2 overflow-x-auto pb-1 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {nav
        .filter((item) => item.visible)
        .map((item) => {
          const active =
            (item.category && pathname === '/' && activeCategory === item.category) ||
            (!item.category && item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-full px-4 py-2.5 transition ${
                active
                  ? 'border border-sky-400/25 bg-sky-400/14 text-white shadow-[0_10px_28px_rgba(14,165,233,0.18)]'
                  : 'border border-white/8 bg-white/[0.03] text-slate-300 hover:border-white/12 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, ready } = useAuthSession();
  const branding = usePlatformBranding();

  async function logout() {
    await logoutSession();
    router.push('/login');
    router.refresh();
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#020617_0%,#020817_56%,#020617_100%)] px-4">
        <div className="rounded-full border border-white/10 bg-white/[0.04] px-5 py-3 text-sm text-slate-300">
          Проверяем доступ...
        </div>
      </div>
    );
  }

  if (ready && !session.isAuthenticated) {
    return <LoginScreen platformName={branding.name} />;
  }

  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[rgba(6,11,18,0.82)] backdrop-blur-2xl">
        <div className="app-container flex flex-col gap-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/" className="inline-flex items-center gap-3 rounded-full border border-white/8 bg-white/[0.03] px-4 py-2.5">
                <span className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">{branding.name}</span>
              </Link>
              {ready && session.isAuthenticated ? (
                <div className="hidden min-w-0 rounded-full border border-white/8 bg-white/[0.025] px-4 py-2 text-sm text-slate-300 lg:block">
                  {session.hasAdminAccess
                    ? 'Административный доступ'
                    : session.hasModeratorAccess
                      ? 'Контур модерации'
                      : session.hasUploadAccess
                        ? 'Кабинет автора'
                        : 'Личный кабинет'}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm">
              {ready && session.isAuthenticated ? (
                <>
                  <div className="hidden max-w-[24rem] truncate rounded-full border border-white/8 bg-white/[0.025] px-4 py-2.5 text-slate-300 md:block">
                    {session.email} · {getRoleLabel(session.roles)}
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-slate-200 transition hover:bg-white/[0.07] hover:text-white"
                  >
                    Выйти
                  </button>
                </>
              ) : (
                <Link href="/login" className="rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-slate-200 transition hover:bg-white/[0.07] hover:text-white">
                  Войти
                </Link>
              )}
            </div>
          </div>

          <Suspense fallback={<div className="h-11 rounded-full border border-white/8 bg-white/[0.04]" />}>
            <ShellNav
              pathname={pathname}
              isAuthenticated={session.isAuthenticated}
              hasAdminAccess={session.hasAdminAccess}
              hasModeratorAccess={session.hasModeratorAccess}
              hasUploadAccess={session.hasUploadAccess}
              isViewerOnly={session.isViewerOnly}
            />
          </Suspense>
        </div>
      </header>
      <main className="app-shell-main">{children}</main>
    </div>
  );
}
