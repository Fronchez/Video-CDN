'use client';

import Link from 'next/link';
import { useAuthSession } from '../lib/auth';

export function HomeActions() {
  const { session, ready } = useAuthSession();

  if (!ready) {
    return (
      <div className="h-11 w-72 animate-pulse rounded-2xl bg-slate-200" />
    );
  }

  return (
    <div className="flex flex-wrap gap-3 text-sm">
      <Link href={session.isAuthenticated ? '/dashboard' : '/login'} className="rounded-2xl bg-slate-950 px-4 py-3 font-medium text-white transition hover:bg-slate-800">
        {session.isAuthenticated
          ? session.hasUploadAccess
            ? 'Открыть кабинет автора'
            : 'Открыть мой аккаунт'
          : 'Войти в систему'}
      </Link>
      {session.hasModeratorAccess && !session.hasAdminAccess ? (
        <Link href="/blocked" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-700 transition hover:border-slate-300 hover:text-slate-950">
          Открыть модерацию
        </Link>
      ) : null}
      {session.hasAdminAccess ? (
        <Link href="/admin" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-700 transition hover:border-slate-300 hover:text-slate-950">
          Открыть админку
        </Link>
      ) : null}
    </div>
  );
}
