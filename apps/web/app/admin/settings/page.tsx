'use client';

import { useEffect, useState } from 'react';
import { AccessGuard } from '../../../components/access-guard';
import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';
import { clientGet, clientPatch } from '../../../lib/auth';

type AdminSettings = {
  branding?: { name?: string; primaryColor?: string };
  domains?: { app?: string; api?: string; web?: string; player?: string };
  metadataProviders?: {
    kinopoisk?: { apiKey?: string; apiUrl?: string };
    omdb?: { apiKey?: string; apiUrl?: string };
    mdl?: { apiKey?: string; apiUrl?: string };
    worldArt?: { urlTemplate?: string };
    shikimori?: { apiUrl?: string };
  };
  embed?: {
    defaultAllowedDomains?: string[];
    defaults?: {
      autoplay?: boolean;
      muted?: boolean;
      loop?: boolean;
      disableDownload?: boolean;
    };
  };
  limits?: { maxUploadMb?: number };
  playerGeo?: {
    blockedCountries?: string[];
    blockedMessage?: string;
  };
  ads?: {
    preroll?: {
      enabled?: boolean;
      title?: string;
      mediaUrl?: string;
      clickUrl?: string;
      ctaText?: string;
      skipAfterSeconds?: number;
      impressions?: number;
      uniqueClicks?: number;
    };
    prerollSecond?: {
      enabled?: boolean;
      title?: string;
      mediaUrl?: string;
      clickUrl?: string;
      ctaText?: string;
      skipAfterSeconds?: number;
    };
    stats?: {
      totalImpressions?: number;
      totalUniqueClicks?: number;
      slots?: Array<{
        adSlot: number;
        impressions: number;
        uniqueClicks: number;
      }>;
    };
  };
};

type SettingsForm = {
  brandingName: string;
  brandingPrimaryColor: string;
  appDomain: string;
  apiPublicUrl: string;
  webPublicUrl: string;
  playerPublicUrl: string;
  kinopoiskApiKey: string;
  kinopoiskApiUrl: string;
  omdbApiKey: string;
  omdbApiUrl: string;
  mdlApiKey: string;
  mdlApiUrl: string;
  worldArtUrlTemplate: string;
  shikimoriApiUrl: string;
  defaultEmbedAllowedDomains: string;
  defaultEmbedAutoplay: boolean;
  defaultEmbedMuted: boolean;
  defaultEmbedLoop: boolean;
  defaultEmbedDisableDownload: boolean;
  maxUploadMb: string;
  playerGeoBlockedCountries: string;
  playerGeoBlockMessage: string;
  prerollAdsEnabled: boolean;
  prerollAdTitle: string;
  prerollAdMediaUrl: string;
  prerollAdClickUrl: string;
  prerollAdCtaText: string;
  prerollSkipAfterSeconds: '5' | '10';
  prerollSecondAdEnabled: boolean;
  prerollSecondAdTitle: string;
  prerollSecondAdMediaUrl: string;
  prerollSecondAdClickUrl: string;
  prerollSecondAdCtaText: string;
  prerollSecondSkipAfterSeconds: '5' | '10';
};

const defaults: SettingsForm = {
  brandingName: 'Video CDN',
  brandingPrimaryColor: '#ff6b2c',
  appDomain: '',
  apiPublicUrl: '/api',
  webPublicUrl: '',
  playerPublicUrl: '',
  kinopoiskApiKey: '',
  kinopoiskApiUrl: 'https://api.kinopoisk.dev/v1.4/movie',
  omdbApiKey: '',
  omdbApiUrl: 'https://www.omdbapi.com',
  mdlApiKey: '',
  mdlApiUrl: 'https://api.mydramalist.com/v1',
  worldArtUrlTemplate: '',
  shikimoriApiUrl: 'https://shikimori.one/api',
  defaultEmbedAllowedDomains: '',
  defaultEmbedAutoplay: false,
  defaultEmbedMuted: false,
  defaultEmbedLoop: false,
  defaultEmbedDisableDownload: true,
  maxUploadMb: '4096',
  playerGeoBlockedCountries: '',
  playerGeoBlockMessage: 'Воспроизведение недоступно в вашем регионе.',
  prerollAdsEnabled: false,
  prerollAdTitle: 'Реклама',
  prerollAdMediaUrl: '',
  prerollAdClickUrl: '',
  prerollAdCtaText: 'Подробнее',
  prerollSkipAfterSeconds: '5',
  prerollSecondAdEnabled: false,
  prerollSecondAdTitle: 'Реклама 2',
  prerollSecondAdMediaUrl: '',
  prerollSecondAdClickUrl: '',
  prerollSecondAdCtaText: 'Подробнее',
  prerollSecondSkipAfterSeconds: '5',
};

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-[1.4rem] border border-slate-200 bg-white px-4 py-4">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-slate-900">{label}</div>
        <div className="mt-1 text-xs leading-5 text-slate-500">{description}</div>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition ${checked ? 'bg-sky-500' : 'bg-slate-200'}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  );
}

export default function AdminSettingsPage() {
  const [form, setForm] = useState<SettingsForm>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [adStats, setAdStats] = useState<AdminSettings['ads']>();

  async function load() {
    const data = await clientGet<AdminSettings>('/settings');
    setAdStats(data.ads);
    setForm({
      brandingName: data.branding?.name ?? defaults.brandingName,
      brandingPrimaryColor: data.branding?.primaryColor ?? defaults.brandingPrimaryColor,
      appDomain: data.domains?.app ?? defaults.appDomain,
      apiPublicUrl: data.domains?.api ?? defaults.apiPublicUrl,
      webPublicUrl: data.domains?.web ?? defaults.webPublicUrl,
      playerPublicUrl: data.domains?.player ?? defaults.playerPublicUrl,
      kinopoiskApiKey: data.metadataProviders?.kinopoisk?.apiKey ?? defaults.kinopoiskApiKey,
      kinopoiskApiUrl: data.metadataProviders?.kinopoisk?.apiUrl ?? defaults.kinopoiskApiUrl,
      omdbApiKey: data.metadataProviders?.omdb?.apiKey ?? defaults.omdbApiKey,
      omdbApiUrl: data.metadataProviders?.omdb?.apiUrl ?? defaults.omdbApiUrl,
      mdlApiKey: data.metadataProviders?.mdl?.apiKey ?? defaults.mdlApiKey,
      mdlApiUrl: data.metadataProviders?.mdl?.apiUrl ?? defaults.mdlApiUrl,
      worldArtUrlTemplate: data.metadataProviders?.worldArt?.urlTemplate ?? defaults.worldArtUrlTemplate,
      shikimoriApiUrl: data.metadataProviders?.shikimori?.apiUrl ?? defaults.shikimoriApiUrl,
      defaultEmbedAllowedDomains: (data.embed?.defaultAllowedDomains ?? []).join(', '),
      defaultEmbedAutoplay: data.embed?.defaults?.autoplay ?? defaults.defaultEmbedAutoplay,
      defaultEmbedMuted: data.embed?.defaults?.muted ?? defaults.defaultEmbedMuted,
      defaultEmbedLoop: data.embed?.defaults?.loop ?? defaults.defaultEmbedLoop,
      defaultEmbedDisableDownload: data.embed?.defaults?.disableDownload ?? defaults.defaultEmbedDisableDownload,
      maxUploadMb: String(data.limits?.maxUploadMb ?? defaults.maxUploadMb),
      playerGeoBlockedCountries: (data.playerGeo?.blockedCountries ?? []).join(', '),
      playerGeoBlockMessage: data.playerGeo?.blockedMessage ?? defaults.playerGeoBlockMessage,
      prerollAdsEnabled: data.ads?.preroll?.enabled ?? defaults.prerollAdsEnabled,
      prerollAdTitle: data.ads?.preroll?.title ?? defaults.prerollAdTitle,
      prerollAdMediaUrl: data.ads?.preroll?.mediaUrl ?? defaults.prerollAdMediaUrl,
      prerollAdClickUrl: data.ads?.preroll?.clickUrl ?? defaults.prerollAdClickUrl,
      prerollAdCtaText: data.ads?.preroll?.ctaText ?? defaults.prerollAdCtaText,
      prerollSkipAfterSeconds: String(data.ads?.preroll?.skipAfterSeconds ?? defaults.prerollSkipAfterSeconds) as '5' | '10',
      prerollSecondAdEnabled: data.ads?.prerollSecond?.enabled ?? defaults.prerollSecondAdEnabled,
      prerollSecondAdTitle: data.ads?.prerollSecond?.title ?? defaults.prerollSecondAdTitle,
      prerollSecondAdMediaUrl: data.ads?.prerollSecond?.mediaUrl ?? defaults.prerollSecondAdMediaUrl,
      prerollSecondAdClickUrl: data.ads?.prerollSecond?.clickUrl ?? defaults.prerollSecondAdClickUrl,
      prerollSecondAdCtaText: data.ads?.prerollSecond?.ctaText ?? defaults.prerollSecondAdCtaText,
      prerollSecondSkipAfterSeconds: String(data.ads?.prerollSecond?.skipAfterSeconds ?? defaults.prerollSecondSkipAfterSeconds) as '5' | '10',
    });
  }

  useEffect(() => {
    load()
      .catch(() => setFeedback('Не удалось загрузить настройки платформы.'))
      .finally(() => setLoading(false));
  }, []);

  async function saveAll() {
    setSaving(true);
    try {
      await clientPatch('/settings', {
        brandingName: form.brandingName.trim(),
        brandingPrimaryColor: form.brandingPrimaryColor.trim(),
        appDomain: form.appDomain.trim(),
        apiPublicUrl: form.apiPublicUrl.trim(),
        webPublicUrl: form.webPublicUrl.trim(),
        playerPublicUrl: form.playerPublicUrl.trim(),
        kinopoiskApiKey: form.kinopoiskApiKey.trim(),
        kinopoiskApiUrl: form.kinopoiskApiUrl.trim(),
        omdbApiKey: form.omdbApiKey.trim(),
        omdbApiUrl: form.omdbApiUrl.trim(),
        mdlApiKey: form.mdlApiKey.trim(),
        mdlApiUrl: form.mdlApiUrl.trim(),
        worldArtUrlTemplate: form.worldArtUrlTemplate.trim(),
        shikimoriApiUrl: form.shikimoriApiUrl.trim(),
        defaultEmbedAllowedDomains: form.defaultEmbedAllowedDomains
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
        defaultEmbedAutoplay: form.defaultEmbedAutoplay,
        defaultEmbedMuted: form.defaultEmbedMuted,
        defaultEmbedLoop: form.defaultEmbedLoop,
        defaultEmbedDisableDownload: form.defaultEmbedDisableDownload,
        maxUploadMb: Number.parseInt(form.maxUploadMb, 10) || 4096,
        playerGeoBlockedCountries: form.playerGeoBlockedCountries
          .split(',')
          .map((value) => value.trim().toUpperCase())
          .filter(Boolean),
        playerGeoBlockMessage: form.playerGeoBlockMessage.trim(),
        prerollAdsEnabled: form.prerollAdsEnabled,
        prerollAdTitle: form.prerollAdTitle.trim(),
        prerollAdMediaUrl: form.prerollAdMediaUrl.trim(),
        prerollAdClickUrl: form.prerollAdClickUrl.trim(),
        prerollAdCtaText: form.prerollAdCtaText.trim(),
        prerollSkipAfterSeconds: Number.parseInt(form.prerollSkipAfterSeconds, 10),
        prerollSecondAdEnabled: form.prerollSecondAdEnabled,
        prerollSecondAdTitle: form.prerollSecondAdTitle.trim(),
        prerollSecondAdMediaUrl: form.prerollSecondAdMediaUrl.trim(),
        prerollSecondAdClickUrl: form.prerollSecondAdClickUrl.trim(),
        prerollSecondAdCtaText: form.prerollSecondAdCtaText.trim(),
        prerollSecondSkipAfterSeconds: Number.parseInt(form.prerollSecondSkipAfterSeconds, 10),
      });
      await load();
      setFeedback('Настройки платформы сохранены.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Не удалось сохранить настройки.');
    } finally {
      setSaving(false);
      window.setTimeout(() => setFeedback(null), 3200);
    }
  }

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-72px)] bg-[#f5f7fb]">
          <Section
            eyebrow="Админка / Настройки"
            title="Параметры платформы"
            description="Брендинг, домены, дефолты embed, лимиты, GEO-блокировка и глобальная preroll-реклама для всех видео."
          >
            <div className="grid gap-6">
              <div className="grid gap-4 xl:grid-cols-4">
                {[
                  ['Платформа', form.brandingName || 'Video CDN'],
                  ['API', form.apiPublicUrl || '/api'],
                  ['Player', form.playerPublicUrl || '/embed'],
                  ['Upload лимит', `${form.maxUploadMb || '4096'} МБ`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-[1.6rem] border border-slate-200 bg-white px-5 py-4 shadow-sm">
                    <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
                    <div className="mt-3 text-lg font-semibold text-slate-950">{value}</div>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="text-lg font-semibold text-slate-950">Брендинг и домены</div>
                  <div className="mt-1 text-sm text-slate-500">Основные адреса и визуальная идентичность продукта.</div>
                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <label className="grid gap-2 text-sm text-slate-600">
                      Название платформы
                      <input value={form.brandingName} onChange={(e) => setForm((c) => ({ ...c, brandingName: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Основной цвет
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                        <input type="color" value={form.brandingPrimaryColor} onChange={(e) => setForm((c) => ({ ...c, brandingPrimaryColor: e.target.value }))} className="h-10 w-14 rounded-lg border-0 bg-transparent" />
                        <input value={form.brandingPrimaryColor} onChange={(e) => setForm((c) => ({ ...c, brandingPrimaryColor: e.target.value }))} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                      </div>
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      App domain
                      <input value={form.appDomain} onChange={(e) => setForm((c) => ({ ...c, appDomain: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      API URL
                      <input value={form.apiPublicUrl} onChange={(e) => setForm((c) => ({ ...c, apiPublicUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Web URL
                      <input value={form.webPublicUrl} onChange={(e) => setForm((c) => ({ ...c, webPublicUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Player URL
                      <input value={form.playerPublicUrl} onChange={(e) => setForm((c) => ({ ...c, playerPublicUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                  </div>
                </div>

                <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="text-lg font-semibold text-slate-950">API-ключи и metadata providers</div>
                  <div className="mt-1 text-sm text-slate-500">Меняй ключи и адреса провайдеров прямо из админки, без пересборки контейнеров. Отдельно можно подменять домен Shikimori, если основной временно заблокирован.</div>
                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <label className="grid gap-2 text-sm text-slate-600">
                      KinoPoisk API key
                      <input value={form.kinopoiskApiKey} onChange={(e) => setForm((c) => ({ ...c, kinopoiskApiKey: e.target.value }))} placeholder="kp_xxx" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      KinoPoisk API URL
                      <input value={form.kinopoiskApiUrl} onChange={(e) => setForm((c) => ({ ...c, kinopoiskApiUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      OMDb API key
                      <input value={form.omdbApiKey} onChange={(e) => setForm((c) => ({ ...c, omdbApiKey: e.target.value }))} placeholder="omdb_xxx" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      OMDb API URL
                      <input value={form.omdbApiUrl} onChange={(e) => setForm((c) => ({ ...c, omdbApiUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      MDL API key
                      <input value={form.mdlApiKey} onChange={(e) => setForm((c) => ({ ...c, mdlApiKey: e.target.value }))} placeholder="mdl_xxx" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      MDL API URL
                      <input value={form.mdlApiUrl} onChange={(e) => setForm((c) => ({ ...c, mdlApiUrl: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600 lg:col-span-2">
                      WorldArt URL template
                      <input value={form.worldArtUrlTemplate} onChange={(e) => setForm((c) => ({ ...c, worldArtUrlTemplate: e.target.value }))} placeholder="https://www.world-art.ru/animation/animation.php?id={id}" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600 lg:col-span-2">
                      Shikimori API / домен
                      <input value={form.shikimoriApiUrl} onChange={(e) => setForm((c) => ({ ...c, shikimoriApiUrl: e.target.value }))} placeholder="https://shikimori.one/api" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                  </div>
                </div>

                <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm xl:col-span-2">
                  <div className="text-lg font-semibold text-slate-950">Embed-дефолты и лимиты</div>
                  <div className="mt-1 text-sm text-slate-500">Какими параметрами будут создаваться новые видео и серии по умолчанию.</div>
                  <div className="mt-5 grid gap-4">
                    <label className="grid gap-2 text-sm text-slate-600">
                      Разрешённые домены по умолчанию
                      <input value={form.defaultEmbedAllowedDomains} onChange={(e) => setForm((c) => ({ ...c, defaultEmbedAllowedDomains: e.target.value }))} placeholder="site.ru, app.site.ru" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Максимальный размер загрузки, МБ
                      <input value={form.maxUploadMb} onChange={(e) => setForm((c) => ({ ...c, maxUploadMb: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Toggle label="Autoplay" description="Для новых embed-конфигов." checked={form.defaultEmbedAutoplay} onChange={(value) => setForm((c) => ({ ...c, defaultEmbedAutoplay: value }))} />
                      <Toggle label="Muted" description="Включать mute по умолчанию." checked={form.defaultEmbedMuted} onChange={(value) => setForm((c) => ({ ...c, defaultEmbedMuted: value }))} />
                      <Toggle label="Loop" description="Зациклить воспроизведение по умолчанию." checked={form.defaultEmbedLoop} onChange={(value) => setForm((c) => ({ ...c, defaultEmbedLoop: value }))} />
                      <Toggle label="Отключить скачивание" description="Прятать прямой доступ к скачиванию в новых embed-настройках." checked={form.defaultEmbedDisableDownload} onChange={(value) => setForm((c) => ({ ...c, defaultEmbedDisableDownload: value }))} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
                <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="text-lg font-semibold text-slate-950">GEO-блокировка</div>
                  <div className="mt-1 text-sm text-slate-500">Глобальные ограничения воспроизведения на уровне плеера. Поддерживается значение <span className="font-semibold text-slate-800">ALL</span>.</div>
                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <label className="grid gap-2 text-sm text-slate-600">
                      Заблокированные страны
                      <input value={form.playerGeoBlockedCountries} onChange={(e) => setForm((c) => ({ ...c, playerGeoBlockedCountries: e.target.value }))} placeholder="RU, TR, BY" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Сообщение блокировки
                      <input value={form.playerGeoBlockMessage} onChange={(e) => setForm((c) => ({ ...c, playerGeoBlockMessage: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                  </div>
                </div>

                <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="text-lg font-semibold text-slate-950">Краткая памятка</div>
                  <div className="mt-4 space-y-3 text-sm leading-6 text-slate-500">
                    <p>Новые embed-дефолты применяются к новым видео и сериям, а не переписывают уже существующие настройки роликов.</p>
                    <p>Preroll-реклама будет запускаться перед каждым видео и эпизодом, если указан хотя бы один рабочий MP4-URL рекламного ролика.</p>
                    <p>Для пропуска поддерживаются значения 5 и 10 секунд.</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[1.8rem] border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-lg font-semibold text-slate-950">Глобальная видеореклама</div>
                    <div className="mt-1 text-sm text-slate-500">Preroll-плеер перед стартом основного видео. Рекомендуется прямой MP4-URL рекламного ролика.</div>
                  </div>
                  <div className={`rounded-full px-3 py-1 text-xs font-semibold ${form.prerollAdsEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {form.prerollAdsEnabled ? 'Активна' : 'Выключена'}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 xl:grid-cols-3">
                  <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50 px-4 py-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Показы</div>
                    <div className="mt-3 text-2xl font-semibold text-slate-950">{adStats?.stats?.totalImpressions ?? 0}</div>
                  </div>
                  <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50 px-4 py-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Уникальные клики</div>
                    <div className="mt-3 text-2xl font-semibold text-slate-950">{adStats?.stats?.totalUniqueClicks ?? 0}</div>
                  </div>
                  <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                    {adStats?.stats?.slots?.map((slot) => (
                      <div key={slot.adSlot} className="flex items-center justify-between py-1">
                        <span>Слот {slot.adSlot}</span>
                        <span>{slot.impressions} показов / {slot.uniqueClicks} уник. кликов</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <Toggle label="Включить preroll" description="Показывать рекламный ролик перед стартом любого видео или эпизода." checked={form.prerollAdsEnabled} onChange={(value) => setForm((c) => ({ ...c, prerollAdsEnabled: value }))} />
                  <label className="grid gap-2 text-sm text-slate-600">
                    Заголовок рекламы
                    <input value={form.prerollAdTitle} onChange={(e) => setForm((c) => ({ ...c, prerollAdTitle: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                  </label>
                  <label className="grid gap-2 text-sm text-slate-600">
                    Кнопка CTA
                    <input value={form.prerollAdCtaText} onChange={(e) => setForm((c) => ({ ...c, prerollAdCtaText: e.target.value }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                  </label>
                  <label className="grid gap-2 text-sm text-slate-600 md:col-span-2 xl:col-span-2">
                    MP4 URL рекламного ролика
                    <input value={form.prerollAdMediaUrl} onChange={(e) => setForm((c) => ({ ...c, prerollAdMediaUrl: e.target.value }))} placeholder="https://cdn.example.com/ads/preroll.mp4" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                  </label>
                  <label className="grid gap-2 text-sm text-slate-600">
                    Ссылка по клику
                    <input value={form.prerollAdClickUrl} onChange={(e) => setForm((c) => ({ ...c, prerollAdClickUrl: e.target.value }))} placeholder="https://partner.example.com" className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400" />
                  </label>
                  <label className="grid gap-2 text-sm text-slate-600">
                    Пропуск рекламы
                    <select value={form.prerollSkipAfterSeconds} onChange={(e) => setForm((c) => ({ ...c, prerollSkipAfterSeconds: e.target.value as '5' | '10' }))} className="rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-slate-400">
                      <option value="5">Через 5 секунд</option>
                      <option value="10">Через 10 секунд</option>
                    </select>
                  </label>
                </div>

                <div className="mt-6 rounded-[1.6rem] border border-slate-200 bg-slate-50 p-5">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-base font-semibold text-slate-950">Второй preroll</div>
                      <div className="mt-1 text-sm text-slate-500">Если включён, будет воспроизводиться сразу после первого preroll.</div>
                    </div>
                    <Toggle label="Включить второй ролик" description="Последовательный показ двух рекламных видео." checked={form.prerollSecondAdEnabled} onChange={(value) => setForm((c) => ({ ...c, prerollSecondAdEnabled: value }))} />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <label className="grid gap-2 text-sm text-slate-600">
                      Заголовок второго ролика
                      <input value={form.prerollSecondAdTitle} onChange={(e) => setForm((c) => ({ ...c, prerollSecondAdTitle: e.target.value }))} className="rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Кнопка CTA
                      <input value={form.prerollSecondAdCtaText} onChange={(e) => setForm((c) => ({ ...c, prerollSecondAdCtaText: e.target.value }))} className="rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Пропуск второго ролика
                      <select value={form.prerollSecondSkipAfterSeconds} onChange={(e) => setForm((c) => ({ ...c, prerollSecondSkipAfterSeconds: e.target.value as '5' | '10' }))} className="rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-slate-400">
                        <option value="5">Через 5 секунд</option>
                        <option value="10">Через 10 секунд</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600 md:col-span-2 xl:col-span-2">
                      MP4 URL второго рекламного ролика
                      <input value={form.prerollSecondAdMediaUrl} onChange={(e) => setForm((c) => ({ ...c, prerollSecondAdMediaUrl: e.target.value }))} placeholder="https://cdn.example.com/ads/preroll-2.mp4" className="rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                    <label className="grid gap-2 text-sm text-slate-600">
                      Ссылка по клику
                      <input value={form.prerollSecondAdClickUrl} onChange={(e) => setForm((c) => ({ ...c, prerollSecondAdClickUrl: e.target.value }))} placeholder="https://partner.example.com/offer-2" className="rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-slate-400" />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.8rem] border border-slate-200 bg-white px-5 py-4 shadow-sm">
                <div className="text-sm text-slate-500">{loading ? 'Загрузка настроек…' : feedback ?? 'Все изменения сохраняются централизованно и используются API, embed и player runtime.'}</div>
                <button type="button" disabled={saving || loading} onClick={() => void saveAll()} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? 'Сохранение…' : 'Сохранить настройки платформы'}
                </button>
              </div>
            </div>
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
