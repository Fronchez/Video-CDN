'use client';

import Link from 'next/link';
import { ArrowLeft, Copy, KeyRound, RefreshCw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGuard } from '../../../../components/access-guard';
import { PlayerCustomizationEditor } from '../../../../components/player-customization-editor';
import { AppShell } from '../../../../components/shell';
import { clientDelete, clientGet, clientPatch, clientPost } from '../../../../lib/auth';
import { copyToClipboard } from '../../../../lib/clipboard';
import { createPlayerSiteForm, defaultPlayerCustomizationOptions, PlayerSiteForm } from '../../../../lib/player-site-options';

type UserDetails = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  status: string;
  canUpload: boolean;
  storageLimitMb: number;
  bandwidthLimitMb: number;
  createdAt: string;
  roles: Array<{ role: { name: string; permissions?: Array<{ key: string; description?: string | null }> } }>;
  permissions?: string[];
  profileSettings?: {
    copyCodeWidth: string;
    copyCodeHeight: string;
    singleLinkTemplate?: string | null;
    bulkLinkTemplate?: string | null;
    playerTitleEnabled: boolean;
    playerViewsEnabled: boolean;
    playerShareEnabled: boolean;
    playerKinopoiskEnabled: boolean;
    playerImdbEnabled: boolean;
    playerWorldArtEnabled: boolean;
    playerShikimoriEnabled: boolean;
    socialTitleEnabled: boolean;
    socialViewsEnabled: boolean;
    socialShareEnabled: boolean;
    socialKinopoiskEnabled: boolean;
    socialImdbEnabled: boolean;
    socialWorldArtEnabled: boolean;
    socialShikimoriEnabled: boolean;
    socialGroupName?: string | null;
    socialGroupUrl?: string | null;
    socialImageUrl?: string | null;
  } | null;
  sites: Array<{
    id: string;
    domain: string;
    copyOnlyLink: boolean;
    pageLinkEnabled: boolean;
    playerPrimaryColor?: string | null;
    playerLogoText?: string | null;
    customCssUrl?: string | null;
    playerOptionsJson?: Partial<typeof defaultPlayerCustomizationOptions> | null;
  }>;
  apiKeys: Array<{
    id: string;
    name: string;
    keyPrefix: string;
    createdAt: string;
    lastUsedAt?: string | null;
  }>;
};

type RoleItem = {
  id: string;
  name: string;
  description?: string | null;
  permissions?: Array<{ id: string; key: string; description?: string | null }>;
};

const tabs = [
  ['profile', 'Профиль'],
  ['password', 'Изменение пароля'],
  ['copy', 'Копирование кода'],
  ['sites', 'Сайты'],
  ['player', 'Плеер (Кастомизация)'],
  ['social', 'Страница для соц сетей'],
] as const;

const defaultSettings = {
  copyCodeWidth: '960',
  copyCodeHeight: '540',
  singleLinkTemplate: '',
  bulkLinkTemplate: '',
  playerTitleEnabled: true,
  playerViewsEnabled: true,
  playerShareEnabled: true,
  playerKinopoiskEnabled: false,
  playerImdbEnabled: false,
  playerWorldArtEnabled: false,
  playerShikimoriEnabled: false,
  socialTitleEnabled: true,
  socialViewsEnabled: true,
  socialShareEnabled: true,
  socialKinopoiskEnabled: false,
  socialImdbEnabled: false,
  socialWorldArtEnabled: false,
  socialShikimoriEnabled: false,
  socialGroupName: '',
  socialGroupUrl: '',
  socialImageUrl: '',
};

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
      <span>{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 rounded-full transition ${checked ? 'bg-sky-400' : 'bg-slate-200'}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  );
}

export default function AdminUserDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const [userId, setUserId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number][0]>('profile');
  const [user, setUser] = useState<UserDetails | null>(null);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('page');
  const [publicApiKey, setPublicApiKey] = useState<string>('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newSite, setNewSite] = useState('');
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    username: '',
    status: 'ACTIVE',
    canUpload: true,
    storageLimitMb: 20480,
    bandwidthLimitMb: 102400,
    roles: [] as string[],
  });
  const [settingsForm, setSettingsForm] = useState(defaultSettings);
  const [siteForms, setSiteForms] = useState<Record<string, PlayerSiteForm>>({});

  async function load(id: string) {
    const [userRow, rolesRows] = await Promise.all([
      clientGet<UserDetails>(`/users/${id}`),
      clientGet<RoleItem[]>('/users/roles/list'),
    ]);

    setUser(userRow);
    setRoles(rolesRows);
    setProfileForm({
      name: userRow.name,
      email: userRow.email,
      username: userRow.username ?? '',
      status: userRow.status,
      canUpload: userRow.canUpload,
      storageLimitMb: userRow.storageLimitMb,
      bandwidthLimitMb: userRow.bandwidthLimitMb,
      roles: userRow.roles.map((entry) => entry.role.name),
    });
    setSettingsForm({
      ...defaultSettings,
      ...userRow.profileSettings,
      singleLinkTemplate: userRow.profileSettings?.singleLinkTemplate ?? '',
      bulkLinkTemplate: userRow.profileSettings?.bulkLinkTemplate ?? '',
      socialGroupName: userRow.profileSettings?.socialGroupName ?? '',
      socialGroupUrl: userRow.profileSettings?.socialGroupUrl ?? '',
      socialImageUrl: userRow.profileSettings?.socialImageUrl ?? '',
    });
    setSiteForms(
      Object.fromEntries(
        userRow.sites.map((site) => [
          site.id,
          createPlayerSiteForm({
            domain: site.domain,
            copyOnlyLink: site.copyOnlyLink,
            pageLinkEnabled: site.pageLinkEnabled,
            playerPrimaryColor: site.playerPrimaryColor ?? '#38bdf8',
            playerLogoText: site.playerLogoText ?? 'Video CDN',
            customCssUrl: site.customCssUrl ?? '',
            playerOptionsJson: site.playerOptionsJson ?? undefined,
          }),
        ]),
      ),
    );
    setSelectedSiteId((current) => (userRow.sites.some((site) => site.id === current) ? current : (userRow.sites[0]?.id ?? 'page')));
    setPublicApiKey(userRow.apiKeys[0]?.keyPrefix ?? '');
  }

  useEffect(() => {
    params.then(({ id }) => {
      setUserId(id);
      load(id).catch(() => setUser(null));
    });
  }, [params]);

  const selectedSite = useMemo(() => {
    if (!user) return null;
    return user.sites.find((site) => site.id === selectedSiteId) ?? null;
  }, [selectedSiteId, user]);

  function showFeedback(message: string) {
    setFeedback(message);
    window.setTimeout(() => setFeedback(null), 2600);
  }

  function toggleRole(role: string) {
    setProfileForm((current) => ({
      ...current,
      roles: current.roles.includes(role) ? current.roles.filter((item) => item !== role) : [...current.roles, role],
    }));
  }

  function generatePassword() {
    const generated = `${Math.random().toString(36).slice(2, 8)}${Math.random().toString(36).slice(2, 6).toUpperCase()}9!`;
    setPassword(generated);
    setPasswordConfirm(generated);
    setShowPassword(true);
    showFeedback('Сгенерирован новый пароль для пользователя.');
  }

  async function saveProfile() {
    if (!userId) return;
    try {
      await clientPatch(`/users/${userId}`, {
        name: profileForm.name,
        username: profileForm.username,
        status: profileForm.status,
        canUpload: profileForm.canUpload,
        storageLimitMb: profileForm.storageLimitMb,
        bandwidthLimitMb: profileForm.bandwidthLimitMb,
      });
      await clientPatch(`/users/${userId}/roles`, { roles: profileForm.roles });
      await load(userId);
      showFeedback('Профиль пользователя обновлён.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось сохранить профиль.');
    }
  }

  async function savePassword() {
    if (!userId) return;
    if (!password || password !== passwordConfirm) {
      showFeedback('Проверь новый пароль и подтверждение.');
      return;
    }

    try {
      await clientPatch(`/users/${userId}/password`, { password });
      setPassword('');
      setPasswordConfirm('');
      showFeedback('Пароль пользователя обновлён.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось обновить пароль.');
    }
  }

  async function saveSettings() {
    if (!userId) return;
    try {
      await clientPatch(`/users/${userId}/settings`, settingsForm);
      await load(userId);
      showFeedback('Настройки пользователя сохранены.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось сохранить настройки.');
    }
  }

  async function rotateApiKey() {
    if (!userId) return;
    try {
      const result = await clientPost<{ value: string; keyPrefix: string }>(`/users/${userId}/api-keys/rotate`, {});
      setPublicApiKey(result.value);
      showFeedback('Публичный API-ключ перевыпущен. Скопируй новое значение, пока оно отображается.');
      await load(userId);
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось перевыпустить API-ключ.');
    }
  }

  async function addSite() {
    if (!userId || !newSite.trim()) return;
    try {
      await clientPost(`/users/${userId}/sites`, { domain: newSite.trim() });
      setNewSite('');
      await load(userId);
      showFeedback('Сайт добавлен в профиль пользователя.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось добавить сайт.');
    }
  }

  async function saveSite(siteId: string) {
    if (!userId) return;
    try {
      await clientPatch(`/users/${userId}/sites/${siteId}`, siteForms[siteId]);
      await load(userId);
      showFeedback('Настройки сайта сохранены.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось сохранить настройки сайта.');
    }
  }

  async function removeSite(siteId: string) {
    if (!userId) return;
    try {
      await clientDelete(`/users/${userId}/sites/${siteId}`);
      await load(userId);
      showFeedback('Сайт удалён.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Не удалось удалить сайт.');
    }
  }

  async function copyApiKey() {
    if (!publicApiKey) return;
    await copyToClipboard(publicApiKey);
    showFeedback('API-ключ скопирован в буфер.');
  }

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-72px)] bg-[#f3f5f7] px-4 py-8 md:px-8">
          <div className="mx-auto max-w-[1320px]">
            <Link href="/admin/users" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:text-slate-950">
              <ArrowLeft className="h-4 w-4" />
              Назад к пользователям
            </Link>

            <div className="mt-6 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_32px_120px_rgba(15,23,42,0.08)]">
              <div className="grid lg:grid-cols-[220px_minmax(0,1fr)]">
                <aside className="border-r border-slate-200 bg-[#fafafa] p-5">
                  <div className="mb-6 text-sm font-semibold text-slate-900">Профиль</div>
                  <div className="space-y-1">
                    {tabs.map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                          activeTab === id ? 'bg-slate-950 font-semibold text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </aside>

                <div className="p-6">
                  {user ? (
                    <>
                      {activeTab === 'profile' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Информация</div>
                            <div className="mt-2 text-sm text-slate-500">Управление базовым профилем пользователя, ролями, лимитами и публичным API-ключом.</div>
                          </div>

                          <div className="grid gap-4 md:grid-cols-[1.4fr_auto_auto]">
                            <label className="grid gap-2 text-sm text-slate-600">
                              Публичный API ключ
                              <input value={publicApiKey} readOnly className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none" />
                            </label>
                            <button type="button" onClick={() => void copyApiKey()} className="self-end rounded-xl bg-sky-500 px-4 py-3 text-white transition hover:bg-sky-600">
                              <Copy className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => void rotateApiKey()} className="self-end rounded-xl bg-slate-200 px-4 py-3 text-slate-700 transition hover:bg-slate-300">
                              <RefreshCw className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <label className="grid gap-2 text-sm text-slate-600">
                              Логин
                              <input value={profileForm.username} onChange={(event) => setProfileForm((current) => ({ ...current, username: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Email
                              <input value={profileForm.email} readOnly className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-500 outline-none" />
                            </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Имя
                              <input value={profileForm.name} onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Статус
                              <select value={profileForm.status} onChange={(event) => setProfileForm((current) => ({ ...current, status: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400">
                                <option value="ACTIVE">Активен</option>
                                <option value="BLOCKED">Заблокирован</option>
                                <option value="BANNED">Забанен</option>
                                <option value="PENDING">Ожидает</option>
                              </select>
                            </label>
                          </div>

                          <div className="grid gap-4 md:grid-cols-3">
                              <label className="grid gap-2 text-sm text-slate-600">
                                Хранилище, МБ
                                <input type="number" value={profileForm.storageLimitMb} onChange={(event) => setProfileForm((current) => ({ ...current, storageLimitMb: Number(event.target.value) }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                              </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Трафик, МБ
                              <input type="number" value={profileForm.bandwidthLimitMb} onChange={(event) => setProfileForm((current) => ({ ...current, bandwidthLimitMb: Number(event.target.value) }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                            <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-4 text-sm text-slate-700">
                              <input type="checkbox" checked={profileForm.canUpload} onChange={(event) => setProfileForm((current) => ({ ...current, canUpload: event.target.checked }))} />
                              Разрешить загрузку видео
                            </label>
                          </div>

                          <div>
                            <div className="mb-3 text-sm font-semibold text-slate-800">Роли пользователя</div>
                            <div className="flex flex-wrap gap-3">
                              {roles.map((role) => {
                                const active = profileForm.roles.includes(role.name);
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
                                      {role.name}
                                    </button>
                                    {role.permissions?.length ? (
                                      <div className={`mt-3 flex flex-wrap gap-2 text-[11px] ${active ? 'text-white/80' : 'text-slate-500'}`}>
                                        {role.permissions.slice(0, 6).map((permission) => (
                                          <span key={`${role.id}-${permission.key}`} className={`rounded-full px-2 py-1 ${active ? 'bg-white/10' : 'bg-white'}`}>
                                            {permission.key}
                                          </span>
                                        ))}
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <div className="mb-3 text-sm font-semibold text-slate-800">Эффективные права пользователя</div>
                            <div className="flex flex-wrap gap-2">
                              {(user.permissions ?? []).map((permission) => (
                                <span key={permission} className="rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
                                  {permission}
                                </span>
                              ))}
                              {!user.permissions?.length ? <span className="text-sm text-slate-400">Права не найдены.</span> : null}
                            </div>
                          </div>

                          <div>
                            <div className="mb-3 text-sm font-semibold text-slate-800">Сайты пользователя</div>
                            <div className="flex flex-wrap gap-2">
                              {user.sites.length ? user.sites.map((site) => (
                                <span key={site.id} className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">
                                  {site.domain}
                                </span>
                              )) : <span className="text-slate-400">Сайты ещё не добавлены.</span>}
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => void saveProfile()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
                              <Save className="h-4 w-4" />
                              Сохранить
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {activeTab === 'password' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Изменение пароля</div>
                            <div className="mt-2 text-sm text-slate-500">Администратор может задать новый пароль и мгновенно обновить доступ к учётной записи.</div>
                          </div>

                            <div className="grid gap-4 md:grid-cols-2">
                              <label className="grid gap-2 text-sm text-slate-600">
                                Новый пароль
                                <input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                              </label>
                              <label className="grid gap-2 text-sm text-slate-600">
                                Повторите новый пароль
                                <input type={showPassword ? 'text' : 'password'} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                              </label>
                            </div>

                            <div className="flex flex-wrap gap-3">
                              <button type="button" onClick={() => setShowPassword((current) => !current)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                                {showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                              </button>
                              <button type="button" onClick={generatePassword} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                                Сгенерировать пароль
                              </button>
                            </div>

                          <button type="button" onClick={() => void savePassword()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
                            <KeyRound className="h-4 w-4" />
                            Изменить пароль
                          </button>
                        </div>
                      ) : null}

                      {activeTab === 'copy' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Настройки копирования кода</div>
                            <div className="mt-2 text-sm text-slate-500">Параметры iframe-кода, шаблон одной ссылки и шаблон массового копирования для конкретного пользователя.</div>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <label className="grid gap-2 text-sm text-slate-600">
                              Ширина
                              <input value={settingsForm.copyCodeWidth} onChange={(event) => setSettingsForm((current) => ({ ...current, copyCodeWidth: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Высота
                              <input value={settingsForm.copyCodeHeight} onChange={(event) => setSettingsForm((current) => ({ ...current, copyCodeHeight: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                          </div>

                          <label className="grid gap-2 text-sm text-slate-600">
                            Шаблон для копирования одной ссылки
                            <input value={settingsForm.singleLinkTemplate} onChange={(event) => setSettingsForm((current) => ({ ...current, singleLinkTemplate: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                          </label>

                          <label className="grid gap-2 text-sm text-slate-600">
                            Шаблон для массового копирования ссылок
                            <textarea value={settingsForm.bulkLinkTemplate} onChange={(event) => setSettingsForm((current) => ({ ...current, bulkLinkTemplate: event.target.value }))} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                          </label>

                          <button type="button" onClick={() => void saveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
                            <Save className="h-4 w-4" />
                            Сохранить
                          </button>
                        </div>
                      ) : null}

                      {activeTab === 'sites' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Сайты</div>
                            <div className="mt-2 text-sm text-slate-500">После добавления сайта пользователь сможет привязывать к нему статистику и индивидуальные настройки плеера.</div>
                          </div>

                          <div className="flex flex-wrap gap-3">
                            <input value={newSite} onChange={(event) => setNewSite(event.target.value)} placeholder="example.com" className="min-w-[320px] rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            <button type="button" onClick={() => void addSite()} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
                              Добавить сайт
                            </button>
                          </div>

                          <div className="overflow-hidden rounded-2xl border border-slate-200">
                            {(user.sites ?? []).map((site) => (
                              <div key={site.id} className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-b-0">
                                <div className="font-medium text-slate-800">{site.domain}</div>
                                <div className="flex items-center gap-2">
                                  <button type="button" onClick={() => setSelectedSiteId(site.id)} className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-200">
                                    Настроить
                                  </button>
                                  <button type="button" onClick={() => void removeSite(site.id)} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 transition hover:bg-rose-600 hover:text-white">
                                    Удалить
                                  </button>
                                </div>
                              </div>
                            ))}
                            {!user.sites.length ? <div className="px-5 py-8 text-slate-400">У пользователя пока нет привязанных сайтов.</div> : null}
                          </div>
                        </div>
                      ) : null}

                      {activeTab === 'player' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Настройки плеера</div>
                            <div className="mt-2 text-sm text-slate-500">У каждого сайта можно сохранить свои параметры отображения embed-плеера и поведения ссылки на страницу.</div>
                          </div>

                          <div className="overflow-hidden rounded-2xl border border-slate-200">
                            <div className="divide-y divide-slate-100">
                              {[...(user.sites ?? []), { id: 'page', domain: 'Страница с плеером' }].map((site) => (
                                <button
                                  key={site.id}
                                  type="button"
                                  onClick={() => setSelectedSiteId(site.id)}
                                  className={`flex w-full items-center justify-between px-5 py-4 text-left transition ${selectedSiteId === site.id ? 'bg-slate-950 text-white' : 'hover:bg-slate-50'}`}
                                >
                                  <span>{site.domain}</span>
                                  <span className={`rounded-md px-3 py-1 text-xs font-semibold ${selectedSiteId === site.id ? 'bg-white/10 text-white' : 'bg-sky-100 text-sky-700'}`}>Настроить</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          <PlayerCustomizationEditor
                            sites={user.sites}
                            selectedSiteId={selectedSiteId}
                            setSelectedSiteId={setSelectedSiteId}
                            siteForms={siteForms}
                            setSiteForms={setSiteForms}
                            saveSite={saveSite}
                            emptyMessage="Выбери сайт из списка выше, чтобы управлять индивидуальными настройками плеера."
                          />
                        </div>
                      ) : null}
                      {activeTab === 'social' ? (
                        <div className="space-y-6">
                          <div>
                            <div className="text-3xl font-semibold text-slate-950">Настройки страницы с плеером</div>
                            <div className="mt-2 text-sm text-slate-500">Параметры страницы для соцсетей, каналов и групп: отображаемые метаданные, блок с группой и изображение предпросмотра.</div>
                          </div>

                            <div className="grid gap-3 md:grid-cols-3">
                              <ToggleRow label="Название фильма" checked={settingsForm.socialTitleEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialTitleEnabled: value }))} />
                              <ToggleRow label="Просмотры" checked={settingsForm.socialViewsEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialViewsEnabled: value }))} />
                              <ToggleRow label="Поделиться" checked={settingsForm.socialShareEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialShareEnabled: value }))} />
                              <ToggleRow label="Ссылка на КиноПоиск" checked={settingsForm.socialKinopoiskEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialKinopoiskEnabled: value }))} />
                            <ToggleRow label="Ссылка на IMDb" checked={settingsForm.socialImdbEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialImdbEnabled: value }))} />
                            <ToggleRow label="Ссылка на World Art" checked={settingsForm.socialWorldArtEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialWorldArtEnabled: value }))} />
                            <ToggleRow label="Ссылка на Shikimori" checked={settingsForm.socialShikimoriEnabled} onChange={(value) => setSettingsForm((current) => ({ ...current, socialShikimoriEnabled: value }))} />
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <label className="grid gap-2 text-sm text-slate-600">
                              Название канала / группы
                              <input value={settingsForm.socialGroupName} onChange={(event) => setSettingsForm((current) => ({ ...current, socialGroupName: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                            <label className="grid gap-2 text-sm text-slate-600">
                              Ссылка на канал / группу
                              <input value={settingsForm.socialGroupUrl} onChange={(event) => setSettingsForm((current) => ({ ...current, socialGroupUrl: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                            </label>
                          </div>

                          <label className="grid gap-2 text-sm text-slate-600">
                            URL изображения превью
                            <input value={settingsForm.socialImageUrl} onChange={(event) => setSettingsForm((current) => ({ ...current, socialImageUrl: event.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                          </label>

                          <div className="rounded-2xl border border-slate-200 bg-[#101010] p-5 text-white">
                            <div className="flex items-center justify-between gap-4">
                              <div className="text-xl font-semibold">{settingsForm.socialTitleEnabled ? `${user.name} • Страница с плеером` : 'Плеер'}</div>
                              <div className="flex gap-2 text-sm">
                                {settingsForm.socialKinopoiskEnabled ? <span className="rounded border border-white/10 px-3 py-1">КиноПоиск</span> : null}
                                {settingsForm.socialImdbEnabled ? <span className="rounded border border-white/10 px-3 py-1">IMDb</span> : null}
                                {settingsForm.socialWorldArtEnabled ? <span className="rounded border border-white/10 px-3 py-1">World Art</span> : null}
                              </div>
                            </div>
                            <div className="mt-4 text-sm text-slate-300">{settingsForm.socialGroupName || 'Название группы/канала'} • {settingsForm.socialGroupUrl || 'https://example.com/group'}</div>
                          </div>

                          <button type="button" onClick={() => void saveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">
                            <Save className="h-4 w-4" />
                            Сохранить
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="p-10 text-slate-400">Загрузка профиля пользователя...</div>
                  )}
                </div>
              </div>

              {feedback ? <div className="border-t border-slate-200 px-6 py-4 text-sm text-slate-600">{feedback}</div> : null}
            </div>
          </div>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
