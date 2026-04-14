'use client';

import Link from 'next/link';
import { ArrowLeft, Copy, KeyRound, RefreshCw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { PlayerCustomizationEditor } from '../../../components/player-customization-editor';
import { AppShell } from '../../../components/shell';
import { createPlayerSiteForm, defaultPlayerCustomizationOptions, PlayerSiteForm } from '../../../lib/player-site-options';
import { clientDelete, clientGet, clientPatch, clientPost } from '../../../lib/auth';
import { copyToClipboard } from '../../../lib/clipboard';

type Me = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  roles: Array<{ role: { name: string } }>;
  profileSettings?: {
    copyCodeWidth: string;
    copyCodeHeight: string;
    singleLinkTemplate?: string | null;
    bulkLinkTemplate?: string | null;
    playerTitleEnabled: boolean;
    playerViewsEnabled: boolean;
    playerShareEnabled: boolean;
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
  apiKeys: Array<{ id: string; keyPrefix: string }>;
};

const tabs = [
  ['profile', 'Профиль'],
  ['password', 'Пароль'],
  ['copy', 'Копирование кода'],
  ['sites', 'Сайты'],
  ['player', 'Плеер'],
  ['social', 'Соцсети'],
] as const;

const defaults = {
  copyCodeWidth: '960',
  copyCodeHeight: '540',
  singleLinkTemplate: '',
  bulkLinkTemplate: '',
  playerTitleEnabled: true,
  playerViewsEnabled: true,
  playerShareEnabled: true,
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

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
      <span>{label}</span>
      <button type="button" onClick={() => onChange(!checked)} className={`relative h-7 w-12 rounded-full transition ${checked ? 'bg-sky-400' : 'bg-slate-200'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  );
}

export default function DashboardSettingsPage() {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number][0]>('profile');
  const [user, setUser] = useState<Me | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [profile, setProfile] = useState({ name: '', email: '', username: '' });
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newSite, setNewSite] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [settings, setSettings] = useState(defaults);
  const [siteForms, setSiteForms] = useState<Record<string, PlayerSiteForm>>({});

  async function load() {
    const me = await clientGet<Me>('/users/me');
    setUser(me);
    setApiKey(me.apiKeys[0]?.keyPrefix ?? '');
    setProfile({ name: me.name, email: me.email, username: me.username ?? '' });
    setSettings({
      ...defaults,
      ...me.profileSettings,
      singleLinkTemplate: me.profileSettings?.singleLinkTemplate ?? '',
      bulkLinkTemplate: me.profileSettings?.bulkLinkTemplate ?? '',
      socialGroupName: me.profileSettings?.socialGroupName ?? '',
      socialGroupUrl: me.profileSettings?.socialGroupUrl ?? '',
      socialImageUrl: me.profileSettings?.socialImageUrl ?? '',
    });
    setSiteForms(
      Object.fromEntries(
        me.sites.map((site) => [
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
    setSelectedSiteId((current) => (me.sites.some((site) => site.id === current) ? current : (me.sites[0]?.id ?? '')));
  }

  useEffect(() => { load().catch(() => setUser(null)); }, []);
  const currentSite = useMemo(() => user?.sites.find((site) => site.id === selectedSiteId) ?? null, [selectedSiteId, user]);
  const say = (message: string) => { setFeedback(message); window.setTimeout(() => setFeedback(null), 2600); };

  async function saveProfile() {
    try { await clientPatch('/users/me', { name: profile.name, username: profile.username }); await load(); say('Профиль обновлён.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось сохранить профиль.'); }
  }

  async function savePassword() {
    if (!password || password !== passwordConfirm) return say('Проверь новый пароль и подтверждение.');
    try { await clientPatch('/users/me/password', { password }); setPassword(''); setPasswordConfirm(''); say('Пароль обновлён.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось обновить пароль.'); }
  }

  async function saveSettings() {
    try { await clientPatch('/users/me/settings', settings); await load(); say('Настройки сохранены.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось сохранить настройки.'); }
  }

  async function rotateKey() {
    try { const result = await clientPost<{ value: string }>('/users/me/api-keys/rotate', {}); setApiKey(result.value); await load(); say('Публичный API-ключ перевыпущен.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось перевыпустить API-ключ.'); }
  }

  async function addSite() {
    if (!newSite.trim()) return;
    try { await clientPost('/users/me/sites', { domain: newSite.trim() }); setNewSite(''); await load(); say('Сайт добавлен.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось добавить сайт.'); }
  }

  async function saveSite(siteId: string) {
    try { await clientPatch(`/users/me/sites/${siteId}`, siteForms[siteId]); await load(); say('Настройки сайта сохранены.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось сохранить настройки сайта.'); }
  }

  async function removeSite(siteId: string) {
    try { await clientDelete(`/users/me/sites/${siteId}`); await load(); say('Сайт удалён.'); }
    catch (error) { say(error instanceof Error ? error.message : 'Не удалось удалить сайт.'); }
  }

  return (
    <AppShell>
      <AccessGuard>
        <div className="min-h-[calc(100svh-72px)] bg-[#f3f5f7] px-4 py-8 md:px-8">
          <div className="mx-auto max-w-[1320px]">
            <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:text-slate-950"><ArrowLeft className="h-4 w-4" />Назад в кабинет</Link>
            <div className="mt-6 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_32px_120px_rgba(15,23,42,0.08)]">
              <div className="grid lg:grid-cols-[220px_minmax(0,1fr)]">
                <aside className="border-r border-slate-200 bg-[#fafafa] p-5">
                  <div className="mb-6 text-sm font-semibold text-slate-900">Мои настройки</div>
                  <div className="space-y-1">{tabs.map(([id, label]) => <button key={id} type="button" onClick={() => setActiveTab(id)} className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${activeTab === id ? 'bg-slate-950 font-semibold text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}</div>
                </aside>
                <div className="p-6">
                  {!user ? <div className="p-10 text-slate-400">Загрузка профиля пользователя...</div> : null}
                  {user && activeTab === 'profile' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Информация</div><div className="mt-2 text-sm text-slate-500">Управляй своим логином, именем и публичным API-ключом.</div></div>
                    <div className="grid gap-4 md:grid-cols-[1.4fr_auto_auto]">
                      <label className="grid gap-2 text-sm text-slate-600">Публичный API ключ<input value={apiKey} readOnly className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none" /></label>
                      <button type="button" onClick={() => copyToClipboard(apiKey).then(() => say('API-ключ скопирован в буфер.'))} className="self-end rounded-xl bg-sky-500 px-4 py-3 text-white transition hover:bg-sky-600"><Copy className="h-4 w-4" /></button>
                      <button type="button" onClick={() => void rotateKey()} className="self-end rounded-xl bg-slate-200 px-4 py-3 text-slate-700 transition hover:bg-slate-300"><RefreshCw className="h-4 w-4" /></button>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-slate-600">Логин<input value={profile.username} onChange={(e) => setProfile((c) => ({ ...c, username: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                      <label className="grid gap-2 text-sm text-slate-600">Email<input value={profile.email} readOnly className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-500 outline-none" /></label>
                      <label className="grid gap-2 text-sm text-slate-600">Имя<input value={profile.name} onChange={(e) => setProfile((c) => ({ ...c, name: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600"><div className="font-medium text-slate-900">Роли</div><div className="mt-2 flex flex-wrap gap-2">{user.roles.map((entry) => <span key={entry.role.name} className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">{entry.role.name}</span>)}</div></div>
                    </div>
                    <button type="button" onClick={() => void saveProfile()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600"><Save className="h-4 w-4" />Сохранить профиль</button>
                  </div> : null}
                  {user && activeTab === 'password' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Изменение пароля</div><div className="mt-2 text-sm text-slate-500">Смена пароля для твоего аккаунта.</div></div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-slate-600">Новый пароль<input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                      <label className="grid gap-2 text-sm text-slate-600">Повторите пароль<input type={showPassword ? 'text' : 'password'} value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button type="button" onClick={() => setShowPassword((c) => !c)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">{showPassword ? 'Скрыть пароль' : 'Показать пароль'}</button>
                      <button type="button" onClick={() => { const generated = `${Math.random().toString(36).slice(2, 8)}${Math.random().toString(36).slice(2, 6).toUpperCase()}9!`; setPassword(generated); setPasswordConfirm(generated); setShowPassword(true); say('Сгенерирован новый пароль.'); }} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Сгенерировать пароль</button>
                    </div>
                    <button type="button" onClick={() => void savePassword()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600"><KeyRound className="h-4 w-4" />Изменить пароль</button>
                  </div> : null}
                  {user && activeTab === 'copy' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Копирование кода</div><div className="mt-2 text-sm text-slate-500">Шаблоны iframe и параметры копирования ссылок для твоих публикаций.</div></div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-slate-600">Ширина<input value={settings.copyCodeWidth} onChange={(e) => setSettings((c) => ({ ...c, copyCodeWidth: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                      <label className="grid gap-2 text-sm text-slate-600">Высота<input value={settings.copyCodeHeight} onChange={(e) => setSettings((c) => ({ ...c, copyCodeHeight: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    </div>
                    <label className="grid gap-2 text-sm text-slate-600">Шаблон одной ссылки<input value={settings.singleLinkTemplate} onChange={(e) => setSettings((c) => ({ ...c, singleLinkTemplate: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    <label className="grid gap-2 text-sm text-slate-600">Шаблон массового копирования<textarea value={settings.bulkLinkTemplate} onChange={(e) => setSettings((c) => ({ ...c, bulkLinkTemplate: e.target.value }))} rows={4} className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    <button type="button" onClick={() => void saveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600"><Save className="h-4 w-4" />Сохранить</button>
                  </div> : null}
                  {user && activeTab === 'sites' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Сайты</div><div className="mt-2 text-sm text-slate-500">Доступные домены для embed, статистики и кастомизации плеера.</div></div>
                    <div className="flex flex-wrap gap-3">
                      <input value={newSite} onChange={(e) => setNewSite(e.target.value)} placeholder="example.com" className="min-w-[320px] rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                      <button type="button" onClick={() => void addSite()} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600">Добавить сайт</button>
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-slate-200">
                      {user.sites.map((site) => <div key={site.id} className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-b-0"><div className="font-medium text-slate-800">{site.domain}</div><div className="flex items-center gap-2"><button type="button" onClick={() => setSelectedSiteId(site.id)} className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-200">Настроить</button><button type="button" onClick={() => void removeSite(site.id)} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 transition hover:bg-rose-600 hover:text-white">Удалить</button></div></div>)}
                      {!user.sites.length ? <div className="px-5 py-8 text-slate-400">У тебя пока нет привязанных сайтов.</div> : null}
                    </div>
                  </div> : null}
                  {user && activeTab === 'player' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Плеер</div><div className="mt-2 text-sm text-slate-500">Индивидуальные параметры плеера для каждого сайта.</div></div>
                    <div className="overflow-hidden rounded-2xl border border-slate-200"><div className="divide-y divide-slate-100">{user.sites.map((site) => <button key={site.id} type="button" onClick={() => setSelectedSiteId(site.id)} className={`flex w-full items-center justify-between px-5 py-4 text-left transition ${selectedSiteId === site.id ? 'bg-slate-950 text-white' : 'hover:bg-slate-50'}`}><span>{site.domain}</span><span className={`rounded-md px-3 py-1 text-xs font-semibold ${selectedSiteId === site.id ? 'bg-white/10 text-white' : 'bg-sky-100 text-sky-700'}`}>Настроить</span></button>)}</div></div>
                    <PlayerCustomizationEditor
                      sites={user.sites}
                      selectedSiteId={selectedSiteId}
                      setSelectedSiteId={setSelectedSiteId}
                      siteForms={siteForms}
                      setSiteForms={setSiteForms}
                      saveSite={saveSite}
                      emptyMessage="Добавь хотя бы один сайт, чтобы настроить внешний вид плеера."
                    />
                  </div> : null}
                  {user && activeTab === 'social' ? <div className="space-y-6">
                    <div><div className="text-3xl font-semibold text-slate-950">Страница для соцсетей</div><div className="mt-2 text-sm text-slate-500">Управление блоками, ссылками и превью для страницы с плеером.</div></div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Toggle label="Название фильма" checked={settings.socialTitleEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialTitleEnabled: value }))} />
                      <Toggle label="Просмотры" checked={settings.socialViewsEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialViewsEnabled: value }))} />
                      <Toggle label="Поделиться" checked={settings.socialShareEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialShareEnabled: value }))} />
                      <Toggle label="Ссылка на КиноПоиск" checked={settings.socialKinopoiskEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialKinopoiskEnabled: value }))} />
                      <Toggle label="Ссылка на IMDb" checked={settings.socialImdbEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialImdbEnabled: value }))} />
                      <Toggle label="Ссылка на World Art" checked={settings.socialWorldArtEnabled} onChange={(value) => setSettings((c) => ({ ...c, socialWorldArtEnabled: value }))} />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-slate-600">Название канала / группы<input value={settings.socialGroupName} onChange={(e) => setSettings((c) => ({ ...c, socialGroupName: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                      <label className="grid gap-2 text-sm text-slate-600">Ссылка на канал / группу<input value={settings.socialGroupUrl} onChange={(e) => setSettings((c) => ({ ...c, socialGroupUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    </div>
                    <label className="grid gap-2 text-sm text-slate-600">URL изображения превью<input value={settings.socialImageUrl} onChange={(e) => setSettings((c) => ({ ...c, socialImageUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" /></label>
                    <button type="button" onClick={() => void saveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600"><Save className="h-4 w-4" />Сохранить</button>
                  </div> : null}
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
