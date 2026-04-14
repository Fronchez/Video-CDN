'use client';

import { useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { hasAdminRole, hasModeratorRole, hasUploadRole, useAuthSession } from '../lib/auth';

export function AccessGuard({
  children,
  requireAuth = true,
  requireAdmin = false,
  requireModerator = false,
  requireUploader = false,
}: {
  children: ReactNode;
  requireAuth?: boolean;
  requireAdmin?: boolean;
  requireModerator?: boolean;
  requireUploader?: boolean;
}) {
  const router = useRouter();
  const { session, ready } = useAuthSession();
  const lacksAdminAccess = requireAdmin && !hasAdminRole(session.roles);
  const lacksModeratorAccess = requireModerator && !hasModeratorRole(session.roles);
  const lacksUploaderAccess = requireUploader && !hasUploadRole(session.roles);

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (requireAuth && !session.isAuthenticated) {
      router.replace('/login');
      return;
    }

    if (lacksAdminAccess || lacksModeratorAccess || lacksUploaderAccess) {
      router.replace('/dashboard');
    }
  }, [lacksAdminAccess, lacksModeratorAccess, lacksUploaderAccess, ready, requireAuth, router, session.isAuthenticated]);

  if (!ready || (requireAuth && !session.isAuthenticated) || lacksAdminAccess || lacksModeratorAccess || lacksUploaderAccess) {
    return (
      <div className="flex min-h-[40svh] items-center justify-center px-6">
        <div className="rounded-[2rem] border border-slate-200 bg-white px-6 py-5 text-center text-sm text-slate-500 shadow-sm">
          Проверяем доступ к рабочей области...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
