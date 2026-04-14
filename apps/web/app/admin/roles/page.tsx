'use client';

import { AlertTriangle, KeyRound, Lock, Search, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';
import { clientGet, clientPatch } from '../../../lib/auth';

type RoleItem = {
  id: string;
  name: string;
  description?: string | null;
  assignedUsersCount: number;
  isSystem?: boolean;
  editable?: boolean;
  immutableReason?: string | null;
  permissions: Array<{ id: string; key: string; description?: string | null }>;
};

type PermissionItem = {
  id: string;
  key: string;
  description?: string | null;
};

type DeniedAccessLog = {
  id: string;
  createdAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: {
    method?: string;
    path?: string;
    requiredRoles?: string[];
    requiredPermissions?: string[];
  } | null;
  actor?: {
    id: string;
    email: string;
    name: string;
  } | null;
};

export default function AdminRolesPage() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [deniedLogs, setDeniedLogs] = useState<DeniedAccessLog[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null);
  const [permissionSearch, setPermissionSearch] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, { type: 'success' | 'error'; message: string }>>({});

  useEffect(() => {
    Promise.all([clientGet<RoleItem[]>('/users/roles/list'), clientGet<PermissionItem[]>('/users/permissions/list'), clientGet<DeniedAccessLog[]>('/admin/access-denied')])
      .then(([roleRows, permissionRows, deniedRows]) => {
        setRoles(roleRows);
        setPermissions(permissionRows);
        setDeniedLogs(deniedRows);
        setDrafts(Object.fromEntries(roleRows.map((role) => [role.id, role.permissions.map((permission) => permission.key)])));
      })
      .catch(() => {
        setRoles([]);
        setPermissions([]);
        setDeniedLogs([]);
      });
  }, []);

  const permissionCount = useMemo(() => new Set(roles.flatMap((role) => role.permissions.map((permission) => permission.key))).size, [roles]);
  const draftChangedMap = useMemo(
    () =>
      Object.fromEntries(
        roles.map((role) => {
          const source = [...role.permissions.map((permission) => permission.key)].sort().join('|');
          const draft = [...(drafts[role.id] ?? [])].sort().join('|');
          return [role.id, source !== draft];
        }),
      ) as Record<string, boolean>,
    [drafts, roles],
  );

  function togglePermission(roleId: string, permissionKey: string) {
    setFeedback((current) => {
      const next = { ...current };
      delete next[roleId];
      return next;
    });
    setDrafts((current) => {
      const currentRolePermissions = current[roleId] ?? [];
      const nextPermissions = currentRolePermissions.includes(permissionKey)
        ? currentRolePermissions.filter((item) => item !== permissionKey)
        : [...currentRolePermissions, permissionKey];

      return {
        ...current,
        [roleId]: nextPermissions.sort(),
      };
    });
  }

  async function saveRolePermissions(roleId: string) {
    setSavingRoleId(roleId);
    try {
      const updatedRoles = await clientPatch<RoleItem[]>(`/users/roles/${roleId}/permissions`, {
        permissions: drafts[roleId] ?? [],
      });
      setRoles(updatedRoles);
      setDrafts(Object.fromEntries(updatedRoles.map((role) => [role.id, role.permissions.map((permission) => permission.key)])));
      setFeedback((current) => ({
        ...current,
        [roleId]: { type: 'success', message: 'Права роли успешно обновлены.' },
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить права роли.';
      setFeedback((current) => ({
        ...current,
        [roleId]: { type: 'error', message },
      }));
    } finally {
      setSavingRoleId(null);
    }
  }

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-96px)] bg-[#f4f7fb] pb-10">
          <Section
            eyebrow="Админка / Роли"
            title="Роли и права доступа"
            description="Матрица permission-key по ролям, количество назначенных пользователей и последние реальные отказы доступа в системе."
          >
            <div className="grid gap-6">
              <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
                <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                  <div className="max-w-3xl">
                    <div className="text-[11px] font-medium uppercase tracking-[0.25em] text-slate-400">Permission map</div>
                    <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                      Единый экран ролей, action-key и реального контроля доступа.
                    </div>
                    <div className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">
                      Здесь видно, какие роли что могут делать, сколько пользователей назначено на каждую роль и какие попытки доступа были отклонены guard-слоем.
                    </div>
                  </div>
                  <div className="app-grid-auto">
                    <div className="app-kpi text-white">
                      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400">
                        <ShieldCheck className="h-4 w-4" />
                        Ролей
                      </div>
                      <div className="mt-4 text-4xl font-semibold">{roles.length}</div>
                    </div>
                    <div className="app-kpi text-white">
                      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400">
                        <KeyRound className="h-4 w-4" />
                        Permission key
                      </div>
                      <div className="mt-4 text-4xl font-semibold">{permissionCount}</div>
                    </div>
                    <div className="app-kpi text-white">
                      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400">
                        <Users className="h-4 w-4" />
                        Отказов доступа
                      </div>
                      <div className="mt-4 text-4xl font-semibold">{deniedLogs.length}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-6">
                {roles.map((role) => (
                  <div key={role.id} className="app-panel rounded-[2rem] p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Роль</div>
                        <div className="mt-2 text-2xl font-semibold text-slate-950">{role.name}</div>
                        <div className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{role.description || 'Описание роли не задано.'}</div>
                      </div>
                      <div className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                        Назначено пользователей: {role.assignedUsersCount}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {role.permissions.map((permission) => (
                        <span key={permission.id} className="rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
                          {permission.key}
                        </span>
                      ))}
                      {!role.permissions.length ? <span className="text-sm text-slate-400">Для роли пока нет назначенных permission-key.</span> : null}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedRoleId((current) => (current === role.id ? null : role.id))}
                        className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        {expandedRoleId === role.id ? 'Скрыть редактор' : 'Редактировать права'}
                      </button>
                      {role.isSystem ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                          <Lock className="h-3.5 w-3.5" />
                          Системная роль
                        </span>
                      ) : null}
                      {role.editable === false ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {role.immutableReason ?? 'Роль недоступна для редактирования'}
                        </span>
                      ) : null}
                    </div>

                    {expandedRoleId === role.id ? (
                    <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">Редактирование permission-key</div>
                          <div className="mt-1 text-xs text-slate-500">Изменения сохраняются только после явного подтверждения.</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void saveRolePermissions(role.id)}
                          disabled={savingRoleId === role.id || role.editable === false || !draftChangedMap[role.id]}
                          className="rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {savingRoleId === role.id ? 'Сохраняем...' : 'Сохранить права роли'}
                        </button>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <label className="relative w-full max-w-md">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            value={permissionSearch[role.id] ?? ''}
                            onChange={(event) =>
                              setPermissionSearch((current) => ({
                                ...current,
                                [role.id]: event.target.value,
                              }))
                            }
                            placeholder="Фильтр по permission-key"
                            className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-slate-300"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((current) => ({
                              ...current,
                              [role.id]: role.permissions.map((permission) => permission.key),
                            }))
                          }
                          disabled={!draftChangedMap[role.id]}
                          className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          Сбросить изменения
                        </button>
                      </div>
                      {feedback[role.id] ? (
                        <div
                          className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
                            feedback[role.id]?.type === 'success'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {feedback[role.id]?.message}
                        </div>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        {permissions
                          .filter((permission) => {
                            const search = (permissionSearch[role.id] ?? '').trim().toLowerCase();
                            if (!search) {
                              return true;
                            }

                            return (
                              permission.key.toLowerCase().includes(search) ||
                              (permission.description ?? '').toLowerCase().includes(search)
                            );
                          })
                          .map((permission) => {
                          const active = (drafts[role.id] ?? []).includes(permission.key);
                          return (
                            <button
                              key={`${role.id}-${permission.id}`}
                              type="button"
                              onClick={() => togglePermission(role.id, permission.key)}
                              disabled={role.editable === false}
                              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                                active ? 'bg-slate-950 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                              title={permission.description ?? permission.key}
                            >
                              {permission.key}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="app-panel overflow-hidden rounded-[2rem]">
                <div className="border-b border-slate-200 px-6 py-5">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Audit / Access denied</div>
                  <div className="mt-2 text-2xl font-semibold text-slate-950">Последние отказанные попытки доступа</div>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-[1120px] w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-[0.16em] text-slate-500">
                      <tr>
                        <th className="px-5 py-4">Время</th>
                        <th className="px-5 py-4">Пользователь</th>
                        <th className="px-5 py-4">Метод / путь</th>
                        <th className="px-5 py-4">Требуемые роли</th>
                        <th className="px-5 py-4">Требуемые права</th>
                        <th className="px-5 py-4">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {deniedLogs.map((log) => (
                        <tr key={log.id} className="align-top">
                          <td className="px-5 py-4 text-slate-500">{new Date(log.createdAt).toLocaleString('ru-RU')}</td>
                          <td className="px-5 py-4">
                            <div className="font-medium text-slate-950">{log.actor?.name ?? 'Неавторизованный запрос'}</div>
                            <div className="mt-1 text-slate-500">{log.actor?.email ?? 'без пользователя'}</div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="font-medium text-slate-950">{log.metadata?.method ?? '—'}</div>
                            <div className="mt-1 break-all text-slate-500">{log.metadata?.path ?? '—'}</div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex max-w-[220px] flex-wrap gap-2">
                              {(log.metadata?.requiredRoles ?? []).map((role) => (
                                <span key={`${log.id}-${role}`} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                                  {role}
                                </span>
                              ))}
                              {!log.metadata?.requiredRoles?.length ? <span className="text-slate-400">—</span> : null}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex max-w-[320px] flex-wrap gap-2">
                              {(log.metadata?.requiredPermissions ?? []).map((permission) => (
                                <span key={`${log.id}-${permission}`} className="rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
                                  {permission}
                                </span>
                              ))}
                              {!log.metadata?.requiredPermissions?.length ? <span className="text-slate-400">—</span> : null}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-slate-500">{log.ipAddress || '—'}</td>
                        </tr>
                      ))}
                      {!deniedLogs.length ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                            Пока нет записей о denied-доступах.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
