'use client';

import Link from 'next/link';
import { PencilLine, Plus, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';
import { clientDelete, clientGet, clientPost } from '../../../lib/auth';

type UserRow = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  status: string;
  canUpload: boolean;
  storageLimitMb: number;
  bandwidthLimitMb: number;
  roles: Array<{ role: { name: string; permissions?: Array<{ key: string; description?: string | null }> } }>;
  permissions?: string[];
  sites?: Array<{ id: string; domain: string }>;
  _count?: { videos: number; apiKeys: number; auditLogs: number };
};

type RoleItem = {
  id: string;
  name: string;
  description?: string | null;
  permissions?: Array<{ id: string; key: string; description?: string | null }>;
};

const statusLabels: Record<string, string> = {
  ACTIVE: 'Активен',
  BLOCKED: 'Заблокирован',
  BANNED: 'Забанен',
  PENDING: 'Ожидает',
};

const statusStyles: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-700',
  BLOCKED: 'bg-amber-100 text-amber-700',
  BANNED: 'bg-rose-100 text-rose-700',
  PENDING: 'bg-slate-100 text-slate-700',
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    username: '',
    password: '',
    roles: ['USER'],
    canUpload: true,
    storageLimitMb: 20480,
    bandwidthLimitMb: 102400,
    status: 'ACTIVE',
  });

  async function load() {
    const [userRows, roleRows] = await Promise.all([
      clientGet<UserRow[]>('/users'),
      clientGet<RoleItem[]>('/users/roles/list'),
    ]);
    setUsers(userRows);
    setRoles(roleRows);
  }

  useEffect(() => {
    load().catch(() => {
      setUsers([]);
      setRoles([]);
    });
  }, []);

  const filteredUsers = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) {
      return users;
    }

    return users.filter((user) =>
      [user.name, user.email, user.username ?? '', user.roles.map((entry) => entry.role.name).join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }, [search, users]);

  async function handleCreateUser() {
    setSaving(true);
    try {
      await clientPost('/users', form);
      setFeedback(`Пользователь ${form.email} создан.`);
      setModalOpen(false);
      setForm({
        name: '',
        email: '',
        username: '',
        password: '',
        roles: ['USER'],
        canUpload: true,
        storageLimitMb: 20480,
        bandwidthLimitMb: 102400,
        status: 'ACTIVE',
      });
      await load();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Не удалось создать пользователя.');
    } finally {
      setSaving(false);
      window.setTimeout(() => setFeedback(null), 2600);
    }
  }

  async function handleDeleteUser(user: UserRow) {
    const confirmed = window.confirm(`Удалить пользователя ${user.email}?\n\nУчётная запись будет деактивирована и скрыта из рабочего списка.`);
    if (!confirmed) {
      return;
    }

    try {
      await clientDelete(`/users/${user.id}`);
      setFeedback(`Пользователь ${user.email} удалён.`);
      await load();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Не удалось удалить пользователя.');
    } finally {
      window.setTimeout(() => setFeedback(null), 2600);
    }
  }

  function toggleRole(role: string) {
    setForm((current) => ({
      ...current,
      roles: current.roles.includes(role) ? current.roles.filter((item) => item !== role) : [...current.roles, role],
    }));
  }

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-96px)] bg-[#f4f7fb]">
          <Section
            eyebrow="Админка / Пользователи"
            title="Управление пользователями платформы"
            description="Создавай аккаунты, назначай роли, открывай детальные настройки пользователя, управляй доступом, API-ключами, сайтами и лимитами."
          >
            <div className="grid gap-6">
              <div className="app-panel-dark rounded-[2rem] p-6 sm:p-8">
                <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                  <div className="max-w-3xl">
                    <div className="text-[11px] font-medium uppercase tracking-[0.25em] text-slate-400">Пользователи</div>
                    <div className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                      Контролируй роли, доступ, лимиты и пользовательские конфигурации из одной панели.
                    </div>
                    <div className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">
                      Рабочий реестр аккаунтов с ролями, API-ключами, сайтами, трафиком, лимитами хранения и персональными настройками.
                    </div>
                  </div>
                  <div className="app-grid-auto">
                    <div className="app-kpi text-white">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Всего пользователей</div>
                      <div className="mt-4 text-4xl font-semibold">{filteredUsers.length}</div>
                    </div>
                    <div className="app-kpi text-white">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-400">С загрузкой</div>
                      <div className="mt-4 text-4xl font-semibold">{filteredUsers.filter((user) => user.canUpload).length}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="app-panel overflow-hidden rounded-[2rem]">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-950 px-6 py-5 text-white">
                <div>
                  <div className="text-xs uppercase tracking-[0.25em] text-slate-400">Операционный реестр</div>
                  <div className="mt-2 text-2xl font-semibold">{filteredUsers.length} пользователей в панели</div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-w-[280px] items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                    <Search className="h-4 w-4 text-slate-500" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Поиск по имени, email, логину или роли"
                      className="w-full bg-transparent outline-none placeholder:text-slate-500"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#5aa8e6] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4798d9]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Создать пользователя
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-[1160px] w-full text-left">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-[0.18em] text-slate-500">
                    <tr>
                      <th className="px-5 py-4">Профиль</th>
                      <th className="px-5 py-4">Роли</th>
                      <th className="px-5 py-4">Статус</th>
                      <th className="px-5 py-4">Загрузка</th>
                      <th className="px-5 py-4">Сайты</th>
                      <th className="px-5 py-4">Лимиты</th>
                      <th className="px-5 py-4">Активность</th>
                      <th className="px-5 py-4">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                    {filteredUsers.map((user) => (
                      <tr key={user.id} className="align-top transition hover:bg-slate-50/80">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-slate-950">{user.name}</div>
                          <div className="mt-1 text-slate-500">{user.email}</div>
                          <div className="mt-2 text-xs uppercase tracking-[0.14em] text-slate-400">{user.username || 'без логина'}</div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap gap-2">
                            {user.roles.map((entry) => (
                              <span key={`${user.id}-${entry.role.name}`} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                                {entry.role.name}
                              </span>
                            ))}
                          </div>
                          {user.permissions?.length ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {user.permissions.slice(0, 4).map((permission) => (
                                <span key={`${user.id}-${permission}`} className="rounded-full bg-sky-50 px-3 py-1 text-[11px] font-medium text-sky-700">
                                  {permission}
                                </span>
                              ))}
                              {user.permissions.length > 4 ? (
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-500">+{user.permissions.length - 4}</span>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[user.status] ?? 'bg-slate-100 text-slate-700'}`}>
                            {statusLabels[user.status] ?? user.status}
                          </span>
                        </td>
                        <td className="px-5 py-4">{user.canUpload ? 'Разрешена' : 'Отключена'}</td>
                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            {(user.sites ?? []).slice(0, 3).map((site) => (
                              <div key={site.id} className="rounded-md bg-slate-100 px-3 py-1 text-xs text-slate-600">
                                {site.domain}
                              </div>
                            ))}
                            {!user.sites?.length ? <div className="text-slate-400">Не добавлены</div> : null}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          <div>{user.storageLimitMb} МБ storage</div>
                          <div className="mt-1">{user.bandwidthLimitMb} МБ трафика</div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          <div>{user._count?.videos ?? 0} видео</div>
                          <div className="mt-1">{user._count?.apiKeys ?? 0} API-ключей</div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/admin/users/${user.id}`}
                              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                            >
                              <PencilLine className="h-4 w-4" />
                              Открыть
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(user)}
                              className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-600 hover:text-white"
                            >
                              <Trash2 className="h-4 w-4" />
                              Удалить
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {feedback ? <div className="border-t border-slate-200 px-6 py-4 text-sm text-slate-600">{feedback}</div> : null}
            </div>
            </div>
          </Section>
        </div>

        {modalOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm">
            <div className="w-full max-w-3xl rounded-[2rem] border border-slate-200 bg-white shadow-[0_40px_120px_rgba(15,23,42,0.18)]">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Новый пользователь</div>
                  <div className="mt-2 text-2xl font-semibold text-slate-950">Создать учётную запись в платформе</div>
                </div>
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-200">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-6 px-6 py-6 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-slate-600">
                  Имя
                  <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Email
                  <input value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Логин
                  <input value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Пароль
                  <input type="password" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Лимит storage, МБ
                  <input type="number" value={form.storageLimitMb} onChange={(event) => setForm((current) => ({ ...current, storageLimitMb: Number(event.target.value) }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Лимит трафика, МБ
                  <input type="number" value={form.bandwidthLimitMb} onChange={(event) => setForm((current) => ({ ...current, bandwidthLimitMb: Number(event.target.value) }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white" />
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-slate-200 px-4 py-4 text-sm text-slate-600">
                  <input type="checkbox" checked={form.canUpload} onChange={(event) => setForm((current) => ({ ...current, canUpload: event.target.checked }))} />
                  Разрешить загрузку видео
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Статус
                  <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition focus:border-sky-400 focus:bg-white">
                    <option value="ACTIVE">Активен</option>
                    <option value="BLOCKED">Заблокирован</option>
                    <option value="BANNED">Забанен</option>
                    <option value="PENDING">Ожидает</option>
                  </select>
                </label>
              </div>

              <div className="border-t border-slate-200 px-6 py-6">
                <div className="mb-3 text-sm font-semibold text-slate-800">Роли</div>
                <div className="flex flex-wrap gap-3">
                          {roles.map((role) => {
                            const active = form.roles.includes(role.name);
                            return (
                              <div
                                key={role.id}
                                className={`rounded-2xl border px-4 py-3 transition ${
                                  active ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleRole(role.name)}
                                  className="text-sm font-semibold"
                                >
                                  <ShieldCheck className="mr-2 inline h-4 w-4" />
                                  {role.name}
                                </button>
                                {role.permissions?.length ? (
                                  <div className={`mt-3 flex flex-wrap gap-2 text-[11px] ${active ? 'text-white/80' : 'text-slate-500'}`}>
                                    {role.permissions.slice(0, 4).map((permission) => (
                                      <span key={`${role.id}-${permission.key}`} className={`rounded-full px-2 py-1 ${active ? 'bg-white/10' : 'bg-white'}`}>
                                        {permission.key}
                                      </span>
                                    ))}
                                    {role.permissions.length > 4 ? <span className="rounded-full bg-white/10 px-2 py-1">+{role.permissions.length - 4}</span> : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-5">
                <div className="text-sm text-slate-500">После создания откроется детальная страница пользователя для расширенных настроек.</div>
                <button
                  type="button"
                  onClick={() => void handleCreateUser()}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-full bg-[#5aa8e6] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4798d9] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Plus className="h-4 w-4" />
                  {saving ? 'Создание...' : 'Создать пользователя'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </AccessGuard>
    </AppShell>
  );
}
