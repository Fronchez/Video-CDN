'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AUTH_STORAGE_KEY, buildSessionFromUser, fetchCurrentUser } from '../lib/auth';
import { usePlatformBranding } from '../lib/platform-branding';
import { getClientApiUrl } from '../lib/public-urls';

function resolveLandingPath(session: ReturnType<typeof buildSessionFromUser>) {
  if (session.hasAdminAccess) {
    return '/admin';
  }
  if (session.hasModeratorAccess) {
    return '/blocked';
  }
  return '/dashboard';
}

export function LoginScreen({ platformName }: { platformName?: string }) {
  const router = useRouter();
  const apiUrl = getClientApiUrl();
  const fallbackBranding = usePlatformBranding();
  const brandingName = platformName ?? fallbackBranding.name;
  const [email, setEmail] = useState('owner@videocdn.local');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('Выполняется вход...');
    const response = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      setStatus(await response.text());
      return;
    }

    const data = await response.json();
    if (data?.accessToken) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, data.accessToken);
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }

    const currentUser = await fetchCurrentUser();
    const session = buildSessionFromUser(currentUser);
    const destination = resolveLandingPath(session);
    setStatus(
      destination === '/admin'
        ? 'Вход выполнен. Перенаправляем в админку...'
        : destination === '/blocked'
          ? 'Вход выполнен. Перенаправляем в контур модерации...'
          : 'Вход выполнен. Перенаправляем в кабинет...',
    );
    window.setTimeout(() => {
      router.push(destination);
      router.refresh();
    }, 300);
  }

  return (
    <div className="flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,rgba(14,165,233,0.14),transparent_34%),linear-gradient(180deg,#020617_0%,#020817_56%,#020617_100%)] px-4 py-10 sm:px-6">
      <div className="w-full max-w-[1120px] overflow-hidden rounded-[2rem] border border-white/10 bg-[rgba(4,10,19,0.82)] shadow-[0_40px_120px_rgba(2,6,23,0.55)] backdrop-blur-2xl">
        <div className="grid min-h-[720px] lg:grid-cols-[1fr_520px]">
          <div className="relative hidden overflow-hidden lg:block">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.18),transparent_28%),radial-gradient(circle_at_80%_18%,rgba(14,165,233,0.14),transparent_26%),linear-gradient(160deg,rgba(15,23,42,0.95),rgba(2,6,23,0.86))]" />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
            <div className="relative flex h-full flex-col justify-between p-10 text-white">
              <div>
                <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5">
                  <span className="font-display text-xl font-semibold tracking-tight">{brandingName}</span>
                </div>
                <div className="mt-10 max-w-xl">
                  <div className="text-[11px] uppercase tracking-[0.34em] text-sky-300">Платформа видеодистрибуции</div>
                  <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-white">
                    Только авторизованный доступ к каталогу, кабинету и встраиваемому плееру.
                  </h1>
                  <p className="mt-6 max-w-lg text-sm leading-7 text-slate-300">
                    После входа откроются витрина, управление сериалами и эпизодами, пользовательские сайты, embed-настройки и вся рабочая панель платформы.
                  </p>
                </div>
              </div>

              <div className="grid gap-3">
                {[
                  'Модерация, публикация и защита доступа к видео',
                  'Сериалы, сезоны, серии, озвучки и автопереходы',
                  'Гибкая кастомизация iframe-плеера и embed-политик',
                ].map((item) => (
                  <div key={item} className="rounded-2xl border border-white/10 bg-white/[0.045] px-5 py-4 text-sm text-slate-100">
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center bg-white px-5 py-8 sm:px-8 lg:px-10">
            <form onSubmit={onSubmit} className="mx-auto grid w-full max-w-[420px] gap-6 text-slate-950">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-400">Авторизация</div>
                <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Вход в платформу</div>
                <div className="mt-3 text-sm leading-6 text-slate-500">
                  Для неавторизованных пользователей доступен только этот экран входа.
                </div>
              </div>

              <div className="grid gap-4">
                <label className="grid gap-2 text-sm">
                  <span className="text-slate-600">Почта</span>
                  <input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 transition focus:border-sky-400 focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="grid gap-2 text-sm">
                  <span className="text-slate-600">Пароль</span>
                  <input
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type="password"
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 transition focus:border-sky-400 focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              <button className="rounded-2xl bg-slate-950 px-5 py-4 text-sm font-semibold text-white transition hover:bg-slate-800">
                Войти
              </button>

              {status ? <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-500">{status}</div> : null}

              <div className="grid gap-3 border-t border-slate-200 pt-6 text-sm text-slate-500">
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  Seed-аккаунт: <span className="font-medium text-slate-800">owner@videocdn.local</span>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  Пароль задаётся при сидировании окружения и больше не подставляется автоматически, чтобы форма не показывала устаревшее значение.
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
