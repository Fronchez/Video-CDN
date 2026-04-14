/// <reference types="vite/client" />

function resolveApiBase() {
  const explicit = import.meta.env.VITE_API_URL;
  if (explicit) {
    return explicit;
  }

  const { protocol, hostname, port } = window.location;
  if (hostname.startsWith('player.')) {
    return `${protocol}//api.${hostname.slice('player.'.length)}`;
  }

  if (hostname === 'player') {
    return `${protocol}//api${port ? `:${port}` : ''}`;
  }

  return `${window.location.origin}/api`;
}

const apiBase = resolveApiBase();
const currentUrl = new URL(window.location.href);
const publicId = currentUrl.pathname.split('/').filter(Boolean).pop() ?? '';
const token = currentUrl.searchParams.get('token');
const resetAdCooldown = currentUrl.searchParams.get('resetAdCooldown') === '1';
const root = document.getElementById('app');

type PlaybackConfig = {
  video: {
    id: string;
    title: string;
    episodeTitle?: string | null;
    dubbingLabel?: string | null;
    ageRating?: string | null;
    description?: string | null;
    originalTitle?: string | null;
    releaseYear?: number | null;
    viewCount?: number | null;
    poster?: string | null;
    durationSeconds?: number | null;
    timelinePreviews?: Array<{ timeSeconds: number; url: string }>;
    externalLinks?: Record<string, string | null | undefined>;
  };
  series?: {
    id: string;
    title: string;
    activeEpisodeId: string;
    seasons: Array<{
      seasonNumber: number;
      episodes: Array<{
        title: string;
        episodeTitle?: string | null;
        episodeNumber?: number | null;
        activeDubId?: string | null;
        dubs: Array<{
          id: string;
          publicId: string;
          dubbingLabel?: string | null;
          dubbingOrder?: number | null;
          status: string;
          durationSeconds?: number | null;
          active: boolean;
        }>;
      }>;
    }>;
  } | null;
  playback: {
    hlsMaster?: string | null;
    sources?: Array<{ label: string; url: string; height: number }>;
    fallbackOrigin?: string | null;
  };
  embed: {
    pageUrl?: string | null;
    iframeCode?: string | null;
  };
  advertising?: {
    enabled: boolean;
    cooldownMinutes?: number;
    prerolls?: Array<{
      adSlot: number;
      title?: string | null;
      mediaUrl?: string | null;
      clickUrl?: string | null;
      ctaText?: string | null;
      skipAfterSeconds?: number;
    }>;
  };
  ui: {
    autoplay: boolean;
    muted: boolean;
    loop: boolean;
    logoText?: string | null;
    watermarkText?: string | null;
    primaryColor?: string | null;
    customCssUrl?: string | null;
    pageLinkEnabled?: boolean;
    copyOnlyLink?: boolean;
    showLogo: boolean;
    showTitle: boolean;
    showEpisodeTitle: boolean;
    showDescription: boolean;
    showExternalLinks: boolean;
    showKinopoiskLink: boolean;
    showImdbLink: boolean;
    showWorldArtLink: boolean;
    showShikimoriLink: boolean;
    showMdlLink: boolean;
    showSeasonSelector: boolean;
    showEpisodeSelector: boolean;
    showDubbingSelector: boolean;
    showQualitySelector: boolean;
    showSpeedSelector: boolean;
    showSubtitlesButton: boolean;
    showPipButton: boolean;
    showTheaterButton: boolean;
    showFullscreenButton: boolean;
    showTimelinePreview: boolean;
    showShareButton: boolean;
    showWatermark: boolean;
    enableDoubleTapSeek: boolean;
    enableKeyboardShortcuts: boolean;
    enableBackgroundPreload: boolean;
    enableAutoNextEpisode: boolean;
    autoNextDelaySeconds: number;
    controlsOpacity: number;
    backgroundMode: 'minimal' | 'poster' | 'cinema';
    defaultQuality: 'auto' | '360p' | '480p' | '720p' | '1080p';
    defaultPlaybackRate: '0.75' | '1' | '1.25' | '1.5' | '1.75' | '2';
  };
};

type QualityItem = { value: string; label: string; kind: 'auto' | 'hls' | 'mp4'; url?: string; level?: number };
type PlaybackMemory = {
  scope: 'series' | 'video';
  targetPublicId: string;
  timeSeconds: number;
  seriesId?: string;
  savedAt: number;
};
type AudioMemory = {
  volume: number;
  muted: boolean;
  savedAt: number;
};
type AdMemory = {
  lastShownAt: number;
};
type PrerollItem = NonNullable<NonNullable<PlaybackConfig['advertising']>['prerolls']>[number];

if (!root) throw new Error('Корневой контейнер плеера не найден');
const appRoot = root;

const parentSite = (() => {
  try {
    return document.referrer ? new URL(document.referrer).hostname : null;
  } catch {
    return null;
  }
})();

const iconPlay = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>`;
const iconPause = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const iconSettings = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="m19.14 12.94.04-.94-.04-.94 2.03-1.58a.5.5 0 0 0 .12-.63l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.3 7.3 0 0 0-1.63-.94L14.4 2.8a.5.5 0 0 0-.49-.4h-3.82a.5.5 0 0 0-.49.4l-.36 2.53c-.58.23-1.12.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.7 8.85a.5.5 0 0 0 .12.63l2.03 1.58-.04.94.04.94L2.82 14.5a.5.5 0 0 0-.12.63l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.53a.5.5 0 0 0 .49.4h3.82a.5.5 0 0 0 .49-.4l.36-2.53c.58-.23 1.12-.55 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.63zM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5"/></svg>`;
const iconPip = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 7H5v10h14zm0-2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm-1 7h-6v4h6z"/></svg>`;
const iconFullscreenEnter = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 5h6v2H7v4H5zm12 0h2v6h-2V7h-4V5zM5 13h2v4h4v2H5zm12 0h2v6h-6v-2h4z"/></svg>`;
const iconFullscreenExit = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><polyline points="14 20 14 14 20 14"></polyline><polyline points="10 4 10 10 4 10"></polyline></svg>`;
const iconSubtitles = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 6h16v12H4zm2 2v8h12V8zm1 2h4v2H7zm0 3h2v2H7zm5-3h5v2h-5zm0 3h5v2h-5z"/></svg>`;
const iconTheater = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 7h18v10H3zm2 2v6h14V9z"/></svg>`;
const iconShare = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 16a3 3 0 0 0-2.39 1.18l-6.94-3.47a3.3 3.3 0 0 0 0-1.42l6.94-3.47A3 3 0 1 0 15 7a3.2 3.2 0 0 0 .05.53L8.1 11a3 3 0 1 0 0 2l6.95 3.47A3 3 0 1 0 18 16"/></svg>`;

function volumeIcon(volume: number, muted: boolean) {
  if (muted || volume === 0) return `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.5 12 19 14.5 17.5 16 15 13.5 12.5 16 11 14.5 13.5 12 11 9.5 12.5 8 15 10.5 17.5 8 19 9.5zM5 9h3l4-4v14l-4-4H5z"/></svg>`;
  if (volume < 0.5) return `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 9h3l4-4v14l-4-4H5zm10.5 3a3.5 3.5 0 0 0-2-3.15v6.29A3.5 3.5 0 0 0 15.5 12"/></svg>`;
  return `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 9h3l4-4v14l-4-4H5zm9 3a5 5 0 0 0-2.5-4.33v8.66A5 5 0 0 0 14 12m0-8.5v2.06A8 8 0 0 1 19 12a8 8 0 0 1-5 7.44v2.06A10 10 0 0 0 21 12 10 10 0 0 0 14 3.5"/></svg>`;
}

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const s = Math.floor(value % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function normalizeExternalUrl(value?: string | null) {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function buildVisitorKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createConfigUrl(id: string) {
  const params = new URLSearchParams();
  if (token) params.set('jwt', token);
  if (parentSite) params.set('site', parentSite);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return `${apiBase}/player/${id}${suffix}`;
}

async function boot() {
  const response = await fetch(createConfigUrl(publicId));
  if (!response.ok) throw new Error(await response.text());
  let currentConfig = (await response.json()) as PlaybackConfig;

  if (currentConfig.ui.customCssUrl) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = currentConfig.ui.customCssUrl;
    document.head.appendChild(link);
  }

  appRoot.innerHTML = `
    <style>
    :root{color-scheme:dark;--primary:${currentConfig.ui.primaryColor ?? '#ff0000'};--soft:rgba(255,255,255,.78);--soft-2:rgba(255,255,255,.58);--panel:rgba(18,18,18,.94);--hover:rgba(255,255,255,.1);--controls-opacity:${Math.min(1, Math.max(0, (currentConfig.ui.controlsOpacity ?? 72) / 100)).toFixed(2)};--controls-blur:${(() => {
      const controlsOpacity = Math.min(100, Math.max(0, currentConfig.ui.controlsOpacity ?? 72));
      if (controlsOpacity <= 35) {
        return '0px';
      }
      if (controlsOpacity <= 55) {
        return '6px';
      }
      return '12px';
    })()}}
    *{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#000}body{font-family:Arial,Helvetica,sans-serif;background:#000;color:#fff;overflow:hidden}
    .player{position:relative;width:100%;height:100svh;overflow:hidden;background:#000}.player::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.62) 0%,transparent 20%,transparent 68%,rgba(0,0,0,.92) 100%)}
    .player.cursor-hidden,.player.cursor-hidden *{cursor:none!important}
    .player[data-mode="poster"]::before,.player[data-mode="cinema"]::before{content:"";position:absolute;inset:-12%;background-image:var(--poster-image);background-size:cover;background-position:center;filter:blur(32px) saturate(1.08);opacity:.34;transform:scale(1.12)}
    .player[data-mode="cinema"]::before{opacity:.22;filter:blur(40px) saturate(1.08)}.player.theater{background:#020617}
    video{width:100%;height:100%;object-fit:contain;background:#000;position:relative;z-index:1}
    .topbar,.controls,.center-play,.watermark,.meta-strip{transition:opacity .18s ease,transform .18s ease}.player.idle .topbar,.player.idle .controls,.player.idle .center-play,.player.idle .watermark,.player.idle .meta-strip{opacity:0;transform:translateY(8px)}
    .topbar{position:absolute;left:0;right:0;top:0;z-index:4;padding:14px 16px;display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.top-left{display:grid;gap:8px;min-width:0;max-width:min(820px,80vw)}.top-right{display:flex;align-items:flex-start;justify-content:flex-end;gap:12px;min-width:0}
    .brand{display:inline-flex;align-items:center;gap:8px;color:var(--soft);font-size:13px}.brand-dot{width:8px;height:8px;border-radius:999px;background:var(--primary)}
    .title{font-size:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.episode{font-size:13px;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.description{max-width:860px;font-size:13px;line-height:1.6;color:var(--soft-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .top-series{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .meta-strip{position:absolute;left:16px;right:16px;top:96px;z-index:4;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.meta-links,.meta-pills{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.meta-link,.meta-pill{border:1px solid rgba(255,255,255,.12);background:rgba(10,10,10,.5);color:#fff;border-radius:999px;padding:8px 12px;font-size:12px}.meta-link{text-decoration:none}
    .center-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;width:72px;height:72px;border:0;border-radius:999px;background:rgba(0,0,0,.56);color:#fff;display:grid;place-items:center;cursor:pointer}.center-play svg,.icon-btn svg{width:24px;height:24px}.center-play svg{width:34px;height:34px}
    .controls{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:0 12px 10px}.controls-shell{display:grid;gap:8px;padding:10px 12px 12px;border-radius:20px;background:rgba(8,8,10,var(--controls-opacity));backdrop-filter:blur(var(--controls-blur))}.series-switcher{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .series-meta{display:grid;gap:3px;min-width:0}.series-label{font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.08em}.series-title{font-size:13px;font-weight:600}.series-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.series-select{min-width:104px;height:32px;border:1px solid rgba(255,255,255,.10);background:rgba(9,9,11,.9);color:#fff;border-radius:8px;padding:0 30px 0 10px;outline:none;font-size:12px;font-weight:600;line-height:32px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.03)}.series-select:hover{background:rgba(12,12,15,.96)}.series-select option{background:#0b0b0f;color:#fff}
    .progress-wrap{position:relative;padding:18px 0 0}.progress,.volume{width:100%;-webkit-appearance:none;appearance:none;outline:none}.progress{height:4px;border-radius:999px;background:linear-gradient(90deg,var(--primary) 0%,var(--primary) 0%,rgba(255,255,255,.28) 0%,rgba(255,255,255,.28) 100%)}.volume{height:4px;border-radius:999px;background:linear-gradient(90deg,#fff 0%,#fff 100%,rgba(255,255,255,.28) 100%,rgba(255,255,255,.28) 100%)}
    .progress::-webkit-slider-thumb,.volume::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;border-radius:999px;border:0;opacity:0}.progress-wrap:hover .progress::-webkit-slider-thumb,.volume-wrap:hover .volume::-webkit-slider-thumb{opacity:1}.progress::-webkit-slider-thumb{background:var(--primary)}.volume::-webkit-slider-thumb{background:#fff}
    .progress-preview{position:absolute;left:0;bottom:18px;display:grid;gap:6px;min-width:132px;opacity:0;pointer-events:none;transition:opacity .12s ease}.progress-preview.show{opacity:1}.progress-thumb{width:132px;height:74px;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.16);background:#0f0f0f;box-shadow:0 10px 24px rgba(0,0,0,.38)}.progress-thumb img{display:block;width:100%;height:100%;object-fit:cover}.tooltip{justify-self:center;padding:4px 7px;border-radius:6px;background:rgba(0,0,0,.92);font-size:11px;line-height:1}
    .bottom{display:flex;align-items:center;justify-content:space-between;gap:12px}.left,.right{display:flex;align-items:center;gap:4px;min-width:0}.icon-btn{width:36px;height:36px;border:0;border-radius:999px;background:transparent;color:#fff;display:grid;place-items:center;cursor:pointer;position:relative}.icon-btn:hover,.menu-item:hover{background:var(--hover)}
    .icon-btn[data-tip]::after{content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap;padding:4px 6px;border-radius:4px;background:rgba(0,0,0,.88);font-size:11px;opacity:0;pointer-events:none}.icon-btn[data-tip]:hover::after{opacity:1}
    .time{font-size:13px;white-space:nowrap;margin-left:6px}.volume-wrap{display:flex;align-items:center;gap:6px;width:124px;max-width:124px;flex:0 0 124px;overflow:hidden}
    .settings{position:relative}.menu{position:absolute;right:0;bottom:44px;width:240px;background:var(--panel);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:8px;box-shadow:0 16px 40px rgba(0,0,0,.42);display:none}.menu.open{display:block}.menu-header{padding:8px 10px;font-size:12px;color:var(--soft);border-bottom:1px solid rgba(255,255,255,.14);margin-bottom:6px}.menu-group{display:grid;gap:2px;padding:4px 0}.menu-label{padding:6px 10px;font-size:11px;color:var(--soft);text-transform:uppercase;letter-spacing:.04em}.menu-item{width:100%;border:0;background:transparent;color:#fff;border-radius:8px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;cursor:pointer}.menu-item.active{background:rgba(255,255,255,.1)}.menu-item small{color:var(--soft)}
    .watermark{position:absolute;right:16px;bottom:74px;z-index:4;font-size:11px;color:rgba(255,255,255,.68)}.age-badge{display:none;align-items:center;justify-content:center;min-width:88px;height:88px;padding:10px 16px;border-radius:18px;background:rgba(120,24,27,.3);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(8px);font-size:40px;font-weight:700;line-height:1;color:rgba(255,255,255,.92);transition:opacity .24s ease,transform .24s ease}.age-badge.show{display:flex}.age-badge.fade{opacity:0;transform:translateY(-6px)}.loading{position:absolute;inset:0;z-index:7;display:grid;place-items:center;pointer-events:none}.loading.hidden{display:none}.spinner{width:40px;height:40px;border-radius:999px;border:3px solid rgba(255,255,255,.2);border-top-color:#fff;animation:spin .8s linear infinite}.toast{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;padding:10px 14px;border-radius:999px;background:rgba(0,0,0,.72);font-size:14px;font-weight:600;opacity:0;pointer-events:none}.toast.show{opacity:1}
    .ad-layer{position:absolute;inset:0;z-index:9;background:#000;display:none}.ad-layer.show{display:block}.ad-video{width:100%;height:100%;object-fit:contain;background:#000}.ad-ui{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:16px;pointer-events:none}.ad-top,.ad-bottom{display:flex;align-items:center;justify-content:space-between;gap:12px}.ad-top-right{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding-right:204px}.ad-badge,.ad-timer,.ad-link,.ad-skip,.ad-fallback{pointer-events:auto}.ad-badge,.ad-timer{display:inline-flex;align-items:center;border:1px solid rgba(255,255,255,.12);background:rgba(8,8,10,.82);backdrop-filter:blur(10px);border-radius:999px;padding:8px 12px;font-size:12px;font-weight:600;color:#fff}.ad-link,.ad-skip{display:inline-flex;align-items:center;justify-content:center;min-height:40px;border:1px solid rgba(255,255,255,.12);background:rgba(8,8,10,.88);color:#fff;border-radius:999px;padding:10px 14px;font-size:12px;font-weight:700;cursor:pointer;text-decoration:none}.ad-link{background:color-mix(in srgb,var(--primary) 55%, #0b1120)}.ad-skip{position:absolute;top:16px;right:16px;z-index:2;min-width:188px;background:rgba(15,23,42,.94)}.ad-skip[disabled]{cursor:not-allowed;opacity:1;color:rgba(255,255,255,.82)}.ad-fallback{display:none;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1;max-width:min(520px,calc(100% - 32px));padding:18px 20px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(5,8,15,.78);backdrop-filter:blur(16px);text-align:center;font-size:14px;line-height:1.6;color:rgba(255,255,255,.86)}.ad-fallback.show{display:block}@media (max-width:680px){.ad-ui{padding:12px}.ad-top{align-items:flex-start;gap:10px}.ad-top-right{width:100%;padding-right:0}.ad-skip{top:12px;right:12px;min-width:0;width:calc(100% - 24px)}.ad-bottom{justify-content:flex-end}.ad-fallback{max-width:calc(100% - 24px)}}
    @keyframes spin{to{transform:rotate(360deg)}}@media (max-width:920px){.topbar{padding:10px 12px}.meta-strip{top:112px}.top-series{width:100%}.series-switcher{display:grid}.volume-wrap{width:92px;max-width:92px;flex-basis:92px}.age-badge{min-width:74px;height:74px;font-size:32px}}@media (max-width:680px){.top-left{max-width:100%}.top-right{width:auto}.brand{display:none}.description{display:none}.volume-wrap{display:none}.meta-strip{top:86px}.top-series{gap:6px}.series-row{width:100%}.series-select{flex:1 1 100%;min-width:0}.age-badge{min-width:62px;height:62px;padding:8px 12px;font-size:28px}}
  </style>
  <div class="player" id="playerRoot" data-mode="${currentConfig.ui.backgroundMode}" style="--poster-image:url('${currentConfig.video.poster ?? ''}')">
    <video id="video" playsinline preload="${currentConfig.ui.enableBackgroundPreload ? 'auto' : 'metadata'}" poster="${currentConfig.video.poster ?? ''}" ${currentConfig.ui.autoplay ? 'autoplay' : ''} ${currentConfig.ui.muted ? 'muted' : ''} ${currentConfig.ui.loop ? 'loop' : ''}></video>
    <div class="ad-layer" id="adLayer">
      <video id="adVideo" class="ad-video" playsinline preload="auto"></video>
      <div class="ad-fallback" id="adFallback">Рекламный ролик загружается. Если источник не откроется, его всё равно можно будет пропустить по таймеру.</div>
      <div class="ad-ui">
        <div class="ad-top">
          <div class="ad-badge" id="adTitle">${currentConfig.advertising?.prerolls?.[0]?.title ?? 'Реклама'}</div>
          <div class="ad-top-right">
            <div class="ad-timer" id="adTimer">Реклама</div>
          </div>
        </div>
        <div class="ad-bottom">
          <a href="#" target="_blank" rel="noreferrer" class="ad-link" id="adLink">${currentConfig.advertising?.prerolls?.[0]?.ctaText ?? 'Подробнее'}</a>
        </div>
      </div>
      <button type="button" class="ad-skip" id="adSkip" disabled>Пропустить</button>
    </div>
    <div class="loading hidden" id="loading"><div class="spinner"></div></div><div class="toast" id="seekToast">+10 сек</div>
    <div class="topbar"><div class="top-left">${currentConfig.series && (currentConfig.ui.showSeasonSelector || currentConfig.ui.showEpisodeSelector || currentConfig.ui.showDubbingSelector) ? `<div class="top-series"><div class="series-switcher"><div class="series-row">${currentConfig.ui.showSeasonSelector ? '<select class="series-select" id="seasonSelect"></select>' : ''}${currentConfig.ui.showEpisodeSelector ? '<select class="series-select" id="episodeSelect"></select>' : ''}${currentConfig.ui.showDubbingSelector ? '<select class="series-select" id="dubSelect"></select>' : ''}</div></div></div>` : ''}${currentConfig.ui.showLogo ? `<div class="brand"><span class="brand-dot"></span><span>${currentConfig.ui.logoText || 'Video CDN'}</span></div>` : ''}${currentConfig.ui.showTitle ? `<div class="title" id="titleText">${currentConfig.video.title}</div>` : '<div id="titleText" style="display:none"></div>'}${currentConfig.ui.showEpisodeTitle ? `<div class="episode" id="episodeText">${[currentConfig.video.episodeTitle, currentConfig.video.dubbingLabel].filter(Boolean).join(' • ')}</div>` : '<div id="episodeText" style="display:none"></div>'}${currentConfig.ui.showDescription && currentConfig.video.description ? `<div class="description" id="descriptionText">${currentConfig.video.description}</div>` : ''}</div><div class="top-right">${currentConfig.video.ageRating ? `<div class="age-badge" id="ageBadge">${currentConfig.video.ageRating}</div>` : ''}<div class="episode" id="statusText">Готово к воспроизведению</div></div></div>
    ${currentConfig.ui.showExternalLinks ? `<div class="meta-strip" id="metaStrip"><div class="meta-pills"></div><div class="meta-links" id="externalLinks"></div></div>` : ''}
    <button class="center-play" id="centerPlay">${iconPlay}</button>${currentConfig.ui.watermarkText ? `<div class="watermark">${currentConfig.ui.watermarkText}</div>` : ''}
    <div class="controls"><div class="controls-shell">
      <div class="progress-wrap"><input id="timeline" class="progress" type="range" min="0" max="100" value="0" />${currentConfig.ui.showTimelinePreview ? `<div class="progress-preview" id="progressPreview"><div class="progress-thumb"><img src="${currentConfig.video.poster ?? ''}" alt="Предпросмотр кадра" /></div><div class="tooltip" id="progressTooltip">0:00</div></div>` : ''}</div>
      <div class="bottom"><div class="left"><button class="icon-btn" id="playToggle" data-tip="Воспроизвести / Пауза">${iconPlay}</button><div class="volume-wrap"><button class="icon-btn" id="muteToggle" data-tip="Звук">${volumeIcon(currentConfig.ui.muted ? 0 : 1, currentConfig.ui.muted)}</button><input id="volume" class="volume" type="range" min="0" max="100" value="${currentConfig.ui.muted ? 0 : 100}" /></div><div class="time"><span id="timeCurrent">0:00</span> / <span id="timeTotal">${formatTime(currentConfig.video.durationSeconds ?? 0)}</span></div></div><div class="right">${currentConfig.ui.showQualitySelector || currentConfig.ui.showSpeedSelector ? `<div class="settings"><button class="icon-btn" id="settingsToggle" data-tip="Настройки">${iconSettings}</button><div class="menu" id="settingsMenu"><div class="menu-header">Настройки воспроизведения</div>${currentConfig.ui.showQualitySelector ? '<div class="menu-group" id="qualityGroup"><div class="menu-label">Качество</div></div>' : ''}${currentConfig.ui.showSpeedSelector ? '<div class="menu-group" id="speedGroup"><div class="menu-label">Скорость</div></div>' : ''}</div></div>` : ''}${currentConfig.ui.showShareButton ? `<button class="icon-btn" id="shareToggle" data-tip="Поделиться">${iconShare}</button>` : ''}${currentConfig.ui.showSubtitlesButton ? `<button class="icon-btn" id="subtitlesToggle" data-tip="Субтитры">${iconSubtitles}</button>` : ''}${currentConfig.ui.showTheaterButton ? `<button class="icon-btn" id="theaterToggle" data-tip="Театральный режим">${iconTheater}</button>` : ''}${currentConfig.ui.showPipButton ? `<button class="icon-btn" id="pipToggle" data-tip="Картинка в картинке">${iconPip}</button>` : ''}${currentConfig.ui.showFullscreenButton ? `<button class="icon-btn" id="fullscreenToggle" data-tip="Полный экран">${iconFullscreenEnter}</button>` : ''}</div></div>
    </div></div></div>`;

  const playerRoot = document.getElementById('playerRoot') as HTMLDivElement;
  const video = document.getElementById('video') as HTMLVideoElement;
  const adLayer = document.getElementById('adLayer') as HTMLDivElement | null;
  const adVideo = document.getElementById('adVideo') as HTMLVideoElement | null;
  const adTitle = document.getElementById('adTitle') as HTMLDivElement | null;
  const adTimer = document.getElementById('adTimer') as HTMLDivElement | null;
  const adLink = document.getElementById('adLink') as HTMLAnchorElement | null;
  const adSkip = document.getElementById('adSkip') as HTMLButtonElement | null;
  const adFallback = document.getElementById('adFallback') as HTMLDivElement | null;
  const titleText = document.getElementById('titleText') as HTMLDivElement | null;
  const episodeText = document.getElementById('episodeText') as HTMLDivElement | null;
  const descriptionText = document.getElementById('descriptionText') as HTMLDivElement | null;
  const externalLinks = document.getElementById('externalLinks') as HTMLDivElement | null;
  const loading = document.getElementById('loading') as HTMLDivElement;
  const seekToast = document.getElementById('seekToast') as HTMLDivElement;
  const centerPlay = document.getElementById('centerPlay') as HTMLButtonElement;
  const playToggle = document.getElementById('playToggle') as HTMLButtonElement;
  const muteToggle = document.getElementById('muteToggle') as HTMLButtonElement;
  const volume = document.getElementById('volume') as HTMLInputElement;
  const timeline = document.getElementById('timeline') as HTMLInputElement;
  const progressPreview = document.getElementById('progressPreview') as HTMLDivElement | null;
  const progressPreviewImage = progressPreview?.querySelector('img') as HTMLImageElement | null;
  const progressTooltip = document.getElementById('progressTooltip') as HTMLDivElement | null;
  const timeCurrent = document.getElementById('timeCurrent') as HTMLSpanElement;
  const timeTotal = document.getElementById('timeTotal') as HTMLSpanElement;
  const seriesTitle = document.getElementById('seriesTitle') as HTMLDivElement | null;
  const seasonSelect = document.getElementById('seasonSelect') as HTMLSelectElement | null;
  const episodeSelect = document.getElementById('episodeSelect') as HTMLSelectElement | null;
  const dubSelect = document.getElementById('dubSelect') as HTMLSelectElement | null;
  const settingsToggle = document.getElementById('settingsToggle') as HTMLButtonElement | null;
  const settingsMenu = document.getElementById('settingsMenu') as HTMLDivElement | null;
  const qualityGroup = document.getElementById('qualityGroup') as HTMLDivElement | null;
  const speedGroup = document.getElementById('speedGroup') as HTMLDivElement | null;
  const shareToggle = document.getElementById('shareToggle') as HTMLButtonElement | null;
  const subtitlesToggle = document.getElementById('subtitlesToggle') as HTMLButtonElement | null;
  const theaterToggle = document.getElementById('theaterToggle') as HTMLButtonElement | null;
  const pipToggle = document.getElementById('pipToggle') as HTMLButtonElement | null;
  const fullscreenToggle = document.getElementById('fullscreenToggle') as HTMLButtonElement | null;
  const statusText = document.getElementById('statusText') as HTMLDivElement;
  const ageBadge = document.getElementById('ageBadge') as HTMLDivElement | null;

  let idleTimer: number | null = null;
  let seekToastTimer: number | null = null;
  let currentQuality: string = currentConfig.ui.defaultQuality ?? 'auto';
  let currentSpeed: string = currentConfig.ui.defaultPlaybackRate ?? '1';
  let lastTapAt = 0;
  let hlsController: { destroy: () => void; currentLevel: number; levels: Array<{ height: number }> } | null = null;
  let hlsMaster = currentConfig.playback.hlsMaster ?? null;
  let mp4Options = Array.isArray(currentConfig.playback.sources) ? currentConfig.playback.sources.slice().sort((a, b) => a.height - b.height) : [];
  let timelinePreviews = Array.isArray(currentConfig.video.timelinePreviews) ? currentConfig.video.timelinePreviews.slice() : [];
  const qualityItems: QualityItem[] = [];
  const speedItems = ['0.75', '1', '1.25', '1.5', '1.75', '2'];
  let cursorHideTimer: number | null = null;
  let surfaceClickTimer: number | null = null;
  let lastProgressPersistAt = 0;
  let pendingResumeTimeSeconds: number | null = null;
  let ageBadgeTimer: number | null = null;
  let pendingPlaybackIntent: 'playing' | 'paused' | null = null;
  let autoNextTimer: number | null = null;
  let autoNextCountdownTimer: number | null = null;
  let adSkipTimer: number | null = null;
  let adCountdownTimer: number | null = null;
  let adConsumedForCurrentVideo = false;
  let isAdPlaying = false;
  let activePrerollItems: PrerollItem[] = [];
  let currentPrerollIndex = 0;
  let activePrerollClickTracked = false;

  const blockProtectedActions = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    showSeekToast('Действие отключено');
  };

  const clearAutoNextTimers = () => {
    if (autoNextTimer) {
      window.clearTimeout(autoNextTimer);
      autoNextTimer = null;
    }
    if (autoNextCountdownTimer) {
      window.clearInterval(autoNextCountdownTimer);
      autoNextCountdownTimer = null;
    }
    if (seekToast.textContent?.includes('Следующая серия через')) {
      seekToast.classList.remove('show');
    }
  };
  const clearAdTimers = () => {
    if (adSkipTimer) {
      window.clearTimeout(adSkipTimer);
      adSkipTimer = null;
    }
    if (adCountdownTimer) {
      window.clearInterval(adCountdownTimer);
      adCountdownTimer = null;
    }
  };
  const getPrerollAds = (config = currentConfig) =>
    config.advertising?.enabled ? (config.advertising.prerolls ?? []).filter((ad) => Boolean(ad?.mediaUrl)) : [];
  const canShowPreroll = (config = currentConfig) =>
    getPrerollAds(config).length > 0 && !adConsumedForCurrentVideo && !hasRecentPrerollImpression();
  const finishAdPlayback = async (shouldStartContent = true) => {
    clearAdTimers();
    isAdPlaying = false;
    activePrerollItems = [];
    currentPrerollIndex = 0;
    activePrerollClickTracked = false;
    if (adLayer) {
      adLayer.classList.remove('show');
    }
    adFallback?.classList.remove('show');
    if (adVideo) {
      adVideo.pause();
      adVideo.removeAttribute('src');
      adVideo.load();
    }
    if (shouldStartContent) {
      try {
        await video.play();
      } catch {
        statusText.textContent = 'Нажмите play для запуска видео';
      }
    }
  };
  const playCurrentPreroll = async (shouldStartContentAfterAd: boolean) => {
    const ad = activePrerollItems[currentPrerollIndex];
    if (!ad || !adLayer || !adVideo || !adTimer || !adSkip || !adLink) {
      await finishAdPlayback(shouldStartContentAfterAd);
      return;
    }

    isAdPlaying = true;
    activePrerollClickTracked = false;
    clearAdTimers();
    if (adTitle) {
      adTitle.textContent = ad.title || `Реклама ${currentPrerollIndex + 1}`;
    }
    const normalizedClickUrl = normalizeExternalUrl(ad.clickUrl);
    adLink.href = normalizedClickUrl || '#';
    adLink.style.display = normalizedClickUrl ? 'inline-flex' : 'none';
    adLink.textContent = ad.ctaText || 'Подробнее';
    adSkip.disabled = true;
    adSkip.textContent = `Пропустить через ${ad.skipAfterSeconds ?? 5} сек`;
    adTimer.textContent = `Реклама ${currentPrerollIndex + 1}/${activePrerollItems.length} • пропуск через ${ad.skipAfterSeconds ?? 5} сек`;
    adFallback?.classList.remove('show');
    adLayer.classList.add('show');
    statusText.textContent = adTimer.textContent;
    void recordPrerollEvent('IMPRESSION', ad.adSlot);
    video.pause();
    adVideo.src = ad.mediaUrl || '';
    adVideo.currentTime = 0;
    adVideo.muted = currentConfig.ui.muted;
    adVideo.load();

    let secondsLeft = Math.max(5, Math.min(10, Math.trunc(ad.skipAfterSeconds ?? 5)));
    adCountdownTimer = window.setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft > 0) {
        adSkip.textContent = `Пропустить через ${secondsLeft} сек`;
        adTimer.textContent = `Реклама ${currentPrerollIndex + 1}/${activePrerollItems.length} • пропуск через ${secondsLeft} сек`;
        statusText.textContent = adTimer.textContent;
      }
    }, 1000);
    adSkipTimer = window.setTimeout(() => {
      clearAdTimers();
      adSkip.disabled = false;
      adSkip.textContent = 'Пропустить рекламу';
      adTimer.textContent = `Реклама ${currentPrerollIndex + 1}/${activePrerollItems.length} • пропуск доступен`;
      statusText.textContent = adTimer.textContent;
    }, secondsLeft * 1000);

    const advanceOrFinish = async () => {
      adVideo.removeEventListener('ended', advanceOrFinish);
      adVideo.removeEventListener('error', handleAdError);
      clearAdTimers();
      currentPrerollIndex += 1;
      if (currentPrerollIndex < activePrerollItems.length) {
        await playCurrentPreroll(shouldStartContentAfterAd);
        return;
      }
      await finishAdPlayback(shouldStartContentAfterAd);
    };
    const handleAdError = async () => {
      adVideo.removeEventListener('ended', advanceOrFinish);
      adVideo.removeEventListener('error', handleAdError);
      adFallback?.classList.add('show');
      adTimer.textContent = `Реклама ${currentPrerollIndex + 1}/${activePrerollItems.length} • пропуск через ${Math.max(1, secondsLeft)} сек`;
      statusText.textContent = adTimer.textContent;
    };

    adVideo.addEventListener('ended', advanceOrFinish, { once: true });
    adVideo.addEventListener('error', handleAdError, { once: true });
    const openAdClickUrl = () => {
      if (!normalizedClickUrl) return;
      if (!activePrerollClickTracked) {
        activePrerollClickTracked = true;
        void recordPrerollEvent('CLICK', ad.adSlot);
      }
      window.open(normalizedClickUrl, '_blank', 'noopener,noreferrer');
    };
    adLayer.onclick = (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('#adSkip') || target.closest('#adLink')) return;
      openAdClickUrl();
    };
    adVideo.onclick = (event) => {
      event.stopPropagation();
      openAdClickUrl();
    };
    adSkip.onclick = () => {
      if (adSkip.disabled) {
        return;
      }
      void advanceOrFinish();
    };

    try {
      await adVideo.play();
      adConsumedForCurrentVideo = true;
      writeAdMemory();
    } catch {
      try {
        adVideo.muted = true;
        await adVideo.play();
        adConsumedForCurrentVideo = true;
        writeAdMemory();
      } catch {
        adFallback?.classList.add('show');
      }
    }
  };
  const startPrerollAd = async (shouldStartContentAfterAd: boolean) => {
    const ads = getPrerollAds();
    if (!ads.length || !adLayer || !adVideo || !adTimer || !adSkip || !adLink || adConsumedForCurrentVideo || hasRecentPrerollImpression()) {
      if (shouldStartContentAfterAd) {
        try {
          await video.play();
        } catch {
          return;
        }
      }
      return;
    }

    activePrerollItems = ads;
    currentPrerollIndex = 0;
    await playCurrentPreroll(shouldStartContentAfterAd);
  };

  const setLoading = (visible: boolean) => loading.classList.toggle('hidden', !visible);
  const showAgeBadge = () => {
    if (!ageBadge || !currentConfig.video.ageRating) return;
    ageBadge.classList.remove('fade');
    ageBadge.classList.add('show');
    if (ageBadgeTimer) window.clearTimeout(ageBadgeTimer);
    ageBadgeTimer = window.setTimeout(() => {
      ageBadge.classList.add('fade');
      window.setTimeout(() => ageBadge.classList.remove('show', 'fade'), 240);
    }, 5000);
  };
  const getAudioStorageKey = () => `videocdn-player-audio:${parentSite ?? 'direct'}`;
  const getAdStorageKey = () => `videocdn-player-ad:${parentSite ?? 'direct'}`;
  const getVisitorStorageKey = () => `videocdn-player-visitor:${parentSite ?? 'direct'}`;
  const clearAdCooldownStorage = () => {
    try {
      window.localStorage.removeItem(getAdStorageKey());
      window.localStorage.removeItem('videocdn-player-ad:direct');
      if (parentSite) {
        window.localStorage.removeItem(`videocdn-player-ad:${parentSite}`);
      }
    } catch {
      return;
    }
  };
  const getProgressStorageKey = (config = currentConfig) =>
    config.series
      ? `videocdn-player-progress:${parentSite ?? 'direct'}:series:${config.series.id}`
      : `videocdn-player-progress:${parentSite ?? 'direct'}:video:${config.video.id}`;
  const readSavedAudio = (): AudioMemory | null => {
    try {
      const raw = window.localStorage.getItem(getAudioStorageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AudioMemory;
      if (typeof parsed?.volume !== 'number' || typeof parsed?.muted !== 'boolean') return null;
      return parsed;
    } catch {
      return null;
    }
  };
  const persistAudio = () => {
    try {
      window.localStorage.setItem(
        getAudioStorageKey(),
        JSON.stringify({
          volume: Math.max(0, Math.min(1, video.volume)),
          muted: video.muted,
          savedAt: Date.now(),
        } satisfies AudioMemory),
      );
    } catch {
      return;
    }
  };
  const getVisitorKey = () => {
    try {
      const existing = window.localStorage.getItem(getVisitorStorageKey());
      if (existing) return existing;
      const created = buildVisitorKey();
      window.localStorage.setItem(getVisitorStorageKey(), created);
      return created;
    } catch {
      return buildVisitorKey();
    }
  };
  const readAdMemory = (): AdMemory | null => {
    try {
      const raw = window.localStorage.getItem(getAdStorageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AdMemory;
      return typeof parsed?.lastShownAt === 'number' ? parsed : null;
    } catch {
      return null;
    }
  };
  const writeAdMemory = () => {
    try {
      window.localStorage.setItem(getAdStorageKey(), JSON.stringify({ lastShownAt: Date.now() } satisfies AdMemory));
    } catch {
      return;
    }
  };
  const hasRecentPrerollImpression = () => {
    const memory = readAdMemory();
    if (!memory?.lastShownAt) {
      return false;
    }
    return Date.now() - memory.lastShownAt < (currentConfig.advertising?.cooldownMinutes ?? 40) * 60 * 1000;
  };
  const recordPrerollEvent = async (eventType: 'IMPRESSION' | 'CLICK', adSlot: number) => {
    try {
      await fetch(`${apiBase}/analytics/preroll-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicId: currentConfig.video.id,
          adSlot,
          eventType,
          visitorKey: getVisitorKey(),
          site: parentSite ?? currentUrl.searchParams.get('site') ?? undefined,
        }),
      });
    } catch {
      return;
    }
  };

  if (resetAdCooldown) {
    clearAdCooldownStorage();
  }
  const readSavedProgress = (config = currentConfig): PlaybackMemory | null => {
    try {
      const raw = window.localStorage.getItem(getProgressStorageKey(config));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PlaybackMemory;
      if (!parsed?.targetPublicId) return null;
      return parsed;
    } catch {
      return null;
    }
  };
  const writeSavedProgress = (timeSeconds: number) => {
    const payload: PlaybackMemory = {
      scope: currentConfig.series ? 'series' : 'video',
      targetPublicId: currentConfig.video.id,
      timeSeconds: Math.max(0, Math.floor(timeSeconds)),
      seriesId: currentConfig.series?.id,
      savedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(getProgressStorageKey(), JSON.stringify(payload));
      lastProgressPersistAt = payload.savedAt;
    } catch {
      return;
    }
  };
  const persistProgress = (force = false) => {
    const now = Date.now();
    if (!force && now - lastProgressPersistAt < 5000) return;
    const duration = video.duration || currentConfig.video.durationSeconds || 0;
    const safeTime = duration > 0 && video.currentTime >= Math.max(duration - 15, duration * 0.97) ? 0 : Math.max(0, Math.floor(video.currentTime || 0));
    writeSavedProgress(safeTime);
  };
  const getSafeSeekTime = (targetSeconds: number) => {
    const duration = video.duration || currentConfig.video.durationSeconds || 0;
    if (!duration || !Number.isFinite(duration)) {
      return 0;
    }
    const tailGuard = duration > 12 ? 2 : 0.5;
    return Math.max(0, Math.min(targetSeconds, Math.max(duration - tailGuard, 0)));
  };
  const requestSeek = (targetSeconds: number) => {
    const safeTarget = getSafeSeekTime(targetSeconds);
    pendingResumeTimeSeconds = safeTarget;
    if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = safeTarget;
      pendingResumeTimeSeconds = null;
    }
  };
  const applySavedTimeIfNeeded = () => {
    if (pendingResumeTimeSeconds === null) return;
    const duration = video.duration || currentConfig.video.durationSeconds || 0;
    if (!duration || pendingResumeTimeSeconds <= 0) {
      pendingResumeTimeSeconds = null;
      return;
    }
    const targetTime = getSafeSeekTime(pendingResumeTimeSeconds);
    if (targetTime > 0) video.currentTime = targetTime;
    pendingResumeTimeSeconds = null;
  };
  const setIdle = (active: boolean) => {
    playerRoot.classList.toggle('idle', !active);
    if (idleTimer) window.clearTimeout(idleTimer);
    if (active && !video.paused) {
      idleTimer = window.setTimeout(() => {
        playerRoot.classList.add('idle');
        settingsMenu?.classList.remove('open');
      }, 2200);
    }
  };
  const clearCursorTimer = () => {
    if (cursorHideTimer) {
      window.clearTimeout(cursorHideTimer);
      cursorHideTimer = null;
    }
  };
  const isFullscreenActive = () => document.fullscreenElement === playerRoot;
  const updateFullscreenButton = () => {
    if (!fullscreenToggle) return;
    const active = isFullscreenActive();
    fullscreenToggle.innerHTML = active ? iconFullscreenExit : iconFullscreenEnter;
    fullscreenToggle.dataset.tip = active ? 'Выйти из полного экрана' : 'Полный экран';
    fullscreenToggle.setAttribute('aria-label', active ? 'Выйти из полного экрана' : 'Полный экран');
    fullscreenToggle.setAttribute('title', active ? 'Выйти из полного экрана' : 'Полный экран');
  };
  const scheduleCursorHide = () => {
    clearCursorTimer();
    playerRoot.classList.remove('cursor-hidden');
    if (!isFullscreenActive()) return;
    cursorHideTimer = window.setTimeout(() => {
      if (!video.paused && isFullscreenActive()) playerRoot.classList.add('cursor-hidden');
    }, 5000);
  };
  const revealCursor = () => {
    playerRoot.classList.remove('cursor-hidden');
    scheduleCursorHide();
  };
  const cancelSurfaceClick = () => {
    if (surfaceClickTimer) {
      window.clearTimeout(surfaceClickTimer);
      surfaceClickTimer = null;
    }
  };
  const paintRange = (element: HTMLInputElement, filledPercent: number, filledColor: string, restColor: string) => {
    const safeValue = Math.max(0, Math.min(100, filledPercent));
    element.style.background = `linear-gradient(90deg, ${filledColor} 0%, ${filledColor} ${safeValue}%, ${restColor} ${safeValue}%, ${restColor} 100%)`;
  };
  const showSeekToast = (text: string) => {
    seekToast.textContent = text;
    seekToast.classList.add('show');
    if (seekToastTimer) window.clearTimeout(seekToastTimer);
    seekToastTimer = window.setTimeout(() => seekToast.classList.remove('show'), 700);
  };
  const showPersistentToast = (text: string) => {
    seekToast.textContent = text;
    seekToast.classList.add('show');
    if (seekToastTimer) {
      window.clearTimeout(seekToastTimer);
      seekToastTimer = null;
    }
  };
  const ensureAssetPreload = (url: string, as: 'image' | 'fetch' = 'image') => {
    if (!url) return;
    const existing = document.head.querySelector(`link[data-preload="${url}"]`);
    if (existing) return;
    const link = document.createElement('link');
    link.rel = as === 'fetch' ? 'prefetch' : 'preload';
    if (as !== 'fetch') {
      link.as = as;
    }
    link.href = url;
    link.setAttribute('data-preload', url);
    document.head.appendChild(link);
  };
  const canUseClipboardApi = () => {
    const policyCarrier = document as Document & {
      permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
      featurePolicy?: { allowsFeature?: (feature: string) => boolean };
    };
    const policy = policyCarrier.permissionsPolicy ?? policyCarrier.featurePolicy;
    if (policy?.allowsFeature && !policy.allowsFeature('clipboard-write')) {
      return false;
    }
    return Boolean(window.isSecureContext && navigator.clipboard?.writeText);
  };
  const fallbackCopyText = (text: string) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  };
  const copyText = async (text: string) => {
    if (canUseClipboardApi()) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return fallbackCopyText(text);
  };
  const renderExternalLinks = () => {
    if (!externalLinks) return;
    const links = [
      currentConfig.ui.showKinopoiskLink ? ['КиноПоиск', currentConfig.video.externalLinks?.kinopoisk] : null,
      currentConfig.ui.showImdbLink ? ['IMDb', currentConfig.video.externalLinks?.imdb] : null,
      currentConfig.ui.showWorldArtLink ? ['World Art', currentConfig.video.externalLinks?.worldArt] : null,
      currentConfig.ui.showShikimoriLink ? ['Shikimori', currentConfig.video.externalLinks?.shikimori] : null,
      currentConfig.ui.showMdlLink ? ['MDL', currentConfig.video.externalLinks?.mdl] : null,
    ].filter((item): item is [string, string | null | undefined] => Boolean(item && item[1]));
    externalLinks.innerHTML = links.map(([label, href]) => `<a class="meta-link" href="${href}" target="_blank" rel="noreferrer">${label}</a>`).join('');
  };
  const updatePlayButtons = () => {
    if (isAdPlaying) {
      const adPaused = adVideo?.paused ?? false;
      playToggle.innerHTML = adPaused ? iconPlay : iconPause;
      centerPlay.innerHTML = adPaused ? iconPlay : iconPause;
      centerPlay.style.display = adPaused ? 'grid' : 'none';
      if (adTimer?.textContent) {
        statusText.textContent = adTimer.textContent;
      } else {
        statusText.textContent = 'Реклама';
      }
      return;
    }
    const paused = pendingPlaybackIntent === 'playing' ? false : video.paused || video.ended;
    playToggle.innerHTML = paused ? iconPlay : iconPause;
    centerPlay.innerHTML = paused ? iconPlay : iconPause;
    centerPlay.style.display = paused ? 'grid' : 'none';
    if (paused) statusText.textContent = 'На паузе';
  };
  const updateVolumeUi = () => {
    muteToggle.innerHTML = volumeIcon(video.volume, video.muted);
  };
  const updateProgressPreviewPosition = (clientX: number) => {
    if (!progressPreview || !progressTooltip || !progressPreviewImage || !timelinePreviews.length || !video.duration) return;
    const rect = timeline.getBoundingClientRect();
    const previewWidth = progressPreview.offsetWidth || 132;
    const pointerOffset = clientX - rect.left;
    const clampedLeft = Math.max(previewWidth / 2, Math.min(rect.width - previewWidth / 2, pointerOffset));
    const ratio = Math.max(0, Math.min(1, pointerOffset / rect.width));
    const previewTime = video.duration * ratio;
    const nearestPreview = timelinePreviews.reduce<{ timeSeconds: number; url: string } | null>((closest, item) => {
      if (!closest) return item;
      return Math.abs(item.timeSeconds - previewTime) < Math.abs(closest.timeSeconds - previewTime) ? item : closest;
    }, null);
    progressTooltip.textContent = formatTime(previewTime);
    progressPreview.style.left = `${clampedLeft - previewWidth / 2}px`;
    if (nearestPreview && progressPreviewImage.src !== nearestPreview.url) progressPreviewImage.src = nearestPreview.url;
    progressPreview.classList.add('show');
  };
  const buildFallbackQualityItems = () => {
    qualityItems.length = 0;
    qualityItems.push({ value: 'auto', label: 'Авто', kind: 'auto' });
    for (const item of mp4Options) qualityItems.push({ value: `mp4:${item.label}`, label: item.label, kind: 'mp4', url: item.url });
  };
  const updateMeta = () => {
    if (titleText) titleText.textContent = currentConfig.video.title;
    if (descriptionText) descriptionText.textContent = currentConfig.video.description ?? '';
    if (episodeText) {
      const secondaryBits = [currentConfig.video.episodeTitle, currentConfig.video.dubbingLabel].filter(Boolean);
      episodeText.textContent = secondaryBits.join(' • ');
      episodeText.style.display = secondaryBits.length ? 'block' : 'none';
    }
    if (seriesTitle && currentConfig.series) seriesTitle.textContent = currentConfig.series.title;
    renderExternalLinks();
  };
  const populateDubSelect = (seasonNumber: number, episodeNumber?: number) => {
    if (!dubSelect || !currentConfig.series) return null;
    const season = currentConfig.series.seasons.find((item) => item.seasonNumber === seasonNumber) ?? currentConfig.series.seasons[0];
    const episode = season?.episodes.find((item) => item.episodeNumber === episodeNumber) ?? season?.episodes.find((item) => item.activeDubId) ?? season?.episodes[0];
    if (!episode) {
      dubSelect.innerHTML = '';
      return null;
    }
    dubSelect.innerHTML = episode.dubs.map((dub) => `<option value="${dub.publicId}" ${dub.active ? 'selected' : ''}>${dub.dubbingLabel || `Озвучка ${dub.dubbingOrder ?? 0}`}</option>`).join('');
    const activeDub = episode.dubs.find((dub) => dub.active) ?? episode.dubs[0] ?? null;
    return activeDub?.publicId ?? null;
  };
  const populateEpisodeSelect = (seasonNumber: number) => {
    if (!episodeSelect || !currentConfig.series) return null;
    const season = currentConfig.series.seasons.find((item) => item.seasonNumber === seasonNumber) ?? currentConfig.series.seasons[0];
    if (!season) {
      episodeSelect.innerHTML = '';
      return null;
    }
    episodeSelect.innerHTML = season.episodes.map((episode) => `<option value="${episode.episodeNumber ?? 1}" ${episode.dubs.some((dub) => dub.id === currentConfig.series?.activeEpisodeId) ? 'selected' : ''}>Серия ${episode.episodeNumber ?? '?'}${episode.episodeTitle ? ` • ${episode.episodeTitle}` : ''}</option>`).join('');
    const activeEpisode = season.episodes.find((episode) => episode.dubs.some((dub) => dub.id === currentConfig.series?.activeEpisodeId)) ?? season.episodes[0];
    return populateDubSelect(seasonNumber, activeEpisode?.episodeNumber ?? 1);
  };
  const populateSeriesControls = () => {
    if (!seasonSelect || !currentConfig.series) return null;
    seasonSelect.innerHTML = currentConfig.series.seasons.map((season) => {
      const activeInSeason = season.episodes.some((episode) => episode.dubs.some((dub) => dub.id === currentConfig.series?.activeEpisodeId));
      return `<option value="${season.seasonNumber}" ${activeInSeason ? 'selected' : ''}>Сезон ${season.seasonNumber}</option>`;
    }).join('');
    const activeSeason = currentConfig.series.seasons.find((season) => season.episodes.some((episode) => episode.dubs.some((dub) => dub.id === currentConfig.series?.activeEpisodeId))) ?? currentConfig.series.seasons[0];
    return populateEpisodeSelect(activeSeason?.seasonNumber ?? 1);
  };
  const findNextEpisodePublicId = () => {
    if (!currentConfig.series?.seasons.length) {
      return null;
    }

    let currentSeasonIndex = -1;
    let currentEpisodeIndex = -1;
    let currentDubLabel: string | null = currentConfig.video.dubbingLabel ?? null;

    for (const [seasonIndex, season] of currentConfig.series.seasons.entries()) {
      const episodeIndex = season.episodes.findIndex((episode) =>
        episode.dubs.some((dub) => dub.id === currentConfig.series?.activeEpisodeId || dub.publicId === currentConfig.video.id),
      );

      if (episodeIndex !== -1) {
        currentSeasonIndex = seasonIndex;
        currentEpisodeIndex = episodeIndex;
        const activeDub =
          season.episodes[episodeIndex]?.dubs.find((dub) => dub.id === currentConfig.series?.activeEpisodeId || dub.publicId === currentConfig.video.id) ??
          null;
        currentDubLabel = activeDub?.dubbingLabel ?? currentDubLabel;
        break;
      }
    }

    if (currentSeasonIndex === -1 || currentEpisodeIndex === -1) {
      return null;
    }

    const season = currentConfig.series.seasons[currentSeasonIndex];
    let nextEpisode = season?.episodes[currentEpisodeIndex + 1] ?? null;

    if (!nextEpisode) {
      nextEpisode = currentConfig.series.seasons[currentSeasonIndex + 1]?.episodes[0] ?? null;
    }

    if (!nextEpisode?.dubs.length) {
      return null;
    }

    const matchingDub =
      nextEpisode.dubs.find((dub) => (dub.dubbingLabel ?? '').trim() && dub.dubbingLabel === currentDubLabel) ??
      nextEpisode.dubs.find((dub) => dub.active) ??
      nextEpisode.dubs[0] ??
      null;

    return matchingDub?.publicId ?? null;
  };
  const scheduleAutoNextEpisode = () => {
    clearAutoNextTimers();
    if (!currentConfig.series || !currentConfig.ui.enableAutoNextEpisode) {
      return;
    }

    const nextPublicId = findNextEpisodePublicId();
    if (!nextPublicId) {
      return;
    }

    const delaySeconds = Math.max(0, Math.min(30, Math.trunc(currentConfig.ui.autoNextDelaySeconds ?? 5)));
    if (delaySeconds === 0) {
      pendingPlaybackIntent = 'playing';
      setLoading(true);
      updatePlayButtons();
      void loadConfig(nextPublicId, 0, true).catch(() => renderUnavailable('Не удалось автоматически переключить серию.'));
      return;
    }

    let secondsLeft = delaySeconds;
    showPersistentToast(`Следующая серия через ${secondsLeft} сек`);
    autoNextCountdownTimer = window.setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft > 0) {
        showPersistentToast(`Следующая серия через ${secondsLeft} сек`);
      }
    }, 1000);

    autoNextTimer = window.setTimeout(() => {
      clearAutoNextTimers();
      pendingPlaybackIntent = 'playing';
      setLoading(true);
      updatePlayButtons();
      void loadConfig(nextPublicId, 0, true).catch(() => renderUnavailable('Не удалось автоматически переключить серию.'));
    }, delaySeconds * 1000);
  };
  const renderQualityMenu = () => {
    if (!qualityGroup) return;
    qualityGroup.innerHTML = `<div class="menu-label">Качество</div>`;
    for (const item of qualityItems) {
      const button = document.createElement('button');
      button.className = `menu-item${currentQuality === item.value ? ' active' : ''}`;
      button.innerHTML = `<span>${item.label}</span>${currentQuality === item.value ? '<small>Выбрано</small>' : ''}`;
      button.onclick = async () => {
        settingsMenu?.classList.remove('open');
        await selectQuality(item.value, true);
      };
      qualityGroup.appendChild(button);
    }
  };
  const renderSpeedMenu = () => {
    if (!speedGroup) return;
    speedGroup.innerHTML = `<div class="menu-label">Скорость</div>`;
    for (const item of speedItems) {
      const button = document.createElement('button');
      button.className = `menu-item${currentSpeed === item ? ' active' : ''}`;
      button.innerHTML = `<span>${item}x</span>${currentSpeed === item ? '<small>Выбрано</small>' : ''}`;
      button.onclick = () => {
        currentSpeed = item;
        video.playbackRate = Number(item);
        renderSpeedMenu();
      };
      speedGroup.appendChild(button);
    }
  };
  const renderUnavailable = (message: string) => {
    appRoot.innerHTML = `<div style="display:grid;place-items:center;min-height:100svh;background:#000;color:#fff;font-family:Arial,sans-serif;padding:32px;"><div style="max-width:560px;text-align:center;"><div style="font-size:30px;font-weight:600;">Воспроизведение недоступно</div><div style="margin-top:12px;font-size:15px;line-height:1.6;color:rgba(255,255,255,.72);">${message}</div></div></div>`;
  };
  const applyMp4 = async (
    url: string,
    label: string,
    preserveTime = false,
    resumeTimeSeconds?: number | null,
    shouldResumePlayback = false,
  ) => {
    const shouldResume = shouldResumePlayback || (preserveTime && !video.paused);
    pendingPlaybackIntent = shouldResume ? 'playing' : null;
    const resumeAt = resumeTimeSeconds ?? (preserveTime ? video.currentTime : 0);
    if (hlsController) {
      hlsController.destroy();
      hlsController = null;
    }
    setLoading(true);
    video.pause();
    video.preload = currentConfig.ui.enableBackgroundPreload ? 'auto' : 'metadata';
    video.src = url;
    video.load();
    video.addEventListener('loadedmetadata', async () => {
      if (resumeAt > 0) requestSeek(resumeAt);
      if (shouldResume) {
        try { await video.play(); } catch { renderUnavailable('Браузер отклонил запуск выбранного качества.'); }
      }
    }, { once: true });
    statusText.textContent = `Качество: ${label}`;
  };
  const applyPreferredQuality = () => {
    const preferred = currentConfig.ui.defaultQuality;
    if (!preferred || preferred === 'auto') return;
    const item = qualityItems.find((entry) => entry.label === preferred);
    if (item) void selectQuality(item.value, false);
  };
  const applyHls = async (url: string, resumeTimeSeconds?: number | null, shouldResumePlayback = false) => {
    setLoading(true);
    pendingPlaybackIntent = shouldResumePlayback ? 'playing' : null;
    pendingResumeTimeSeconds = resumeTimeSeconds ?? null;
    video.preload = currentConfig.ui.enableBackgroundPreload ? 'auto' : 'metadata';
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.addEventListener('loadedmetadata', applySavedTimeIfNeeded, { once: true });
      if (shouldResumePlayback) {
        video.addEventListener('loadedmetadata', () => {
          void video.play().catch(() => undefined);
        }, { once: true });
      }
      statusText.textContent = 'Качество: Авто';
      buildFallbackQualityItems();
      renderQualityMenu();
      return;
    }
    const { default: Hls } = await import('hls.js');
    if (!Hls.isSupported()) {
      renderUnavailable('Этот браузер не поддерживает HLS-воспроизведение.');
      return;
    }
    if (hlsController) hlsController.destroy();
    const hls = new Hls({ capLevelToPlayerSize: true, enableWorker: true, maxBufferLength: currentConfig.ui.enableBackgroundPreload ? 60 : 24, maxMaxBufferLength: currentConfig.ui.enableBackgroundPreload ? 120 : 48, backBufferLength: currentConfig.ui.enableBackgroundPreload ? 90 : 30, startFragPrefetch: currentConfig.ui.enableBackgroundPreload });
    hlsController = hls as typeof hlsController;
    hls.loadSource(url);
    hls.attachMedia(video);
    video.addEventListener('loadedmetadata', applySavedTimeIfNeeded, { once: true });
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      qualityItems.length = 0;
      qualityItems.push({ value: 'auto', label: 'Авто', kind: 'auto' });
      hls.levels.map((level, index) => ({ level, index })).sort((a, b) => a.level.height - b.level.height).forEach(({ level, index }) => qualityItems.push({ value: `hls:${index}`, label: `${level.height}p`, kind: 'hls', level: index }));
      for (const mp4 of mp4Options) if (!qualityItems.some((item) => item.label === mp4.label)) qualityItems.push({ value: `mp4:${mp4.label}`, label: mp4.label, kind: 'mp4', url: mp4.url });
      currentQuality = 'auto';
      renderQualityMenu();
      applyPreferredQuality();
      if (currentConfig.ui.autoplay || shouldResumePlayback) video.play().catch(() => undefined);
    });
    hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
      const level = hls.levels[data.level];
      statusText.textContent = data.level === -1 || !level?.height ? 'Качество: Авто' : `Качество: ${level.height}p`;
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) renderUnavailable('Adaptive HLS-поток недоступен.');
    });
  };
  const selectQuality = async (value: string, preserveTime = false) => {
    currentQuality = value;
    if (value === 'auto' && hlsMaster) {
      const resumeAt = preserveTime ? video.currentTime : null;
      const shouldResumePlayback = preserveTime ? !video.paused : currentConfig.ui.autoplay;
      await applyHls(hlsMaster, resumeAt, shouldResumePlayback);
      renderQualityMenu();
      return;
    }
    if (value.startsWith('hls:') && hlsController) {
      const level = Number(value.replace('hls:', ''));
      hlsController.currentLevel = level;
      const selected = hlsController.levels[level];
      statusText.textContent = selected?.height ? `Качество: ${selected.height}p` : 'Качество';
      renderQualityMenu();
      return;
    }
    if (value.startsWith('mp4:')) {
      const label = value.replace('mp4:', '');
      const found = mp4Options.find((item) => item.label === label);
      if (found) {
        await applyMp4(found.url, found.label, preserveTime);
        renderQualityMenu();
      }
    }
  };
  const initializePlayback = async (resumeTimeSeconds?: number | null, shouldResumePlayback = false) => {
    buildFallbackQualityItems();
    renderQualityMenu();
    renderSpeedMenu();
    currentSpeed = currentConfig.ui.defaultPlaybackRate;
    video.playbackRate = Number(currentSpeed);
    const shouldStartContentAfterSetup = shouldResumePlayback || currentConfig.ui.autoplay;
    if (hlsMaster) {
      await applyHls(hlsMaster, resumeTimeSeconds, shouldStartContentAfterSetup);
      return;
    }
    const preferred = mp4Options.find((item) => item.label === currentConfig.ui.defaultQuality);
    const fallback = preferred ?? mp4Options.find((item) => item.label === '720p') ?? mp4Options[mp4Options.length - 1];
    if (fallback) {
      currentQuality = `mp4:${fallback.label}`;
      await applyMp4(fallback.url, fallback.label, false, resumeTimeSeconds, shouldStartContentAfterSetup);
      renderQualityMenu();
      return;
    }
    if (currentConfig.playback.fallbackOrigin) {
      await applyMp4(currentConfig.playback.fallbackOrigin, 'Авто', false, resumeTimeSeconds, shouldStartContentAfterSetup);
      return;
    }
    renderUnavailable('Нет доступных media-источников для воспроизведения.');
  };
  const loadConfig = async (nextPublicId: string, resumeTimeSeconds?: number | null, shouldResumePlayback = false) => {
    clearAutoNextTimers();
    clearAdTimers();
    adConsumedForCurrentVideo = false;
    isAdPlaying = false;
    if (adLayer) {
      adLayer.classList.remove('show');
    }
    const nextResponse = await fetch(createConfigUrl(nextPublicId));
    if (!nextResponse.ok) throw new Error(await nextResponse.text());
    currentConfig = (await nextResponse.json()) as PlaybackConfig;
    pendingPlaybackIntent = shouldResumePlayback ? 'playing' : null;
    hlsMaster = currentConfig.playback.hlsMaster ?? null;
    mp4Options = Array.isArray(currentConfig.playback.sources) ? currentConfig.playback.sources.slice().sort((a, b) => a.height - b.height) : [];
    timelinePreviews = Array.isArray(currentConfig.video.timelinePreviews) ? currentConfig.video.timelinePreviews.slice() : [];
    playerRoot.dataset.mode = currentConfig.ui.backgroundMode;
    playerRoot.style.setProperty('--poster-image', `url('${currentConfig.video.poster ?? ''}')`);
    playerRoot.style.setProperty('--primary', currentConfig.ui.primaryColor ?? '#ff0000');
    video.poster = currentConfig.video.poster ?? '';
    if (progressPreviewImage) progressPreviewImage.src = currentConfig.video.poster ?? '';
    timeCurrent.textContent = '0:00';
    timeTotal.textContent = formatTime(currentConfig.video.durationSeconds ?? 0);
    currentQuality = currentConfig.ui.defaultQuality ?? 'auto';
    updateMeta();
    populateSeriesControls();
    if (ageBadge) {
      ageBadge.textContent = currentConfig.video.ageRating ?? '';
      ageBadge.classList.remove('show', 'fade');
    }
    if (currentConfig.video.poster) ensureAssetPreload(currentConfig.video.poster);
    writeSavedProgress(resumeTimeSeconds ?? 0);
    await initializePlayback(resumeTimeSeconds, shouldResumePlayback);
  };
  shareToggle?.addEventListener('click', async () => {
    const text = currentConfig.ui.pageLinkEnabled && currentConfig.embed.pageUrl ? currentConfig.embed.pageUrl : currentConfig.embed.iframeCode || window.location.href;
    try {
      const copied = await copyText(text);
      showSeekToast(copied ? 'Ссылка скопирована' : 'Не удалось скопировать');
    } catch {
      showSeekToast('Не удалось скопировать');
    }
  });
  seasonSelect?.addEventListener('change', async () => {
    clearAutoNextTimers();
    const nextPublicId = populateEpisodeSelect(Number(seasonSelect.value));
    if (!nextPublicId || nextPublicId === currentConfig.video.id) return;
    const shouldResumePlayback = !video.paused;
    setLoading(true);
    updatePlayButtons();
    try { await loadConfig(nextPublicId, undefined, shouldResumePlayback); } catch { renderUnavailable('Не удалось переключить сезон.'); } finally { setLoading(false); }
  });
  episodeSelect?.addEventListener('change', async () => {
    clearAutoNextTimers();
    if (!episodeSelect.value || !seasonSelect) return;
    const nextPublicId = populateDubSelect(Number(seasonSelect.value), Number(episodeSelect.value));
    if (!nextPublicId || nextPublicId === currentConfig.video.id) return;
    const shouldResumePlayback = !video.paused;
    setLoading(true);
    updatePlayButtons();
    try { await loadConfig(nextPublicId, undefined, shouldResumePlayback); } catch { renderUnavailable('Не удалось переключить серию.'); } finally { setLoading(false); }
  });
  dubSelect?.addEventListener('change', async () => {
    clearAutoNextTimers();
    if (!dubSelect.value) return;
    const shouldResumePlayback = !video.paused;
    setLoading(true);
    updatePlayButtons();
    try { await loadConfig(dubSelect.value, undefined, shouldResumePlayback); } catch { renderUnavailable('Не удалось переключить озвучку.'); } finally { setLoading(false); }
  });
  playToggle.onclick = async () => {
    clearAutoNextTimers();
    if (isAdPlaying) {
      if (adVideo?.paused) {
        try {
          await adVideo.play();
        } catch {
          return;
        }
      } else {
        adVideo?.pause();
      }
      updatePlayButtons();
      return;
    }
    if (video.paused) {
      if (canShowPreroll()) {
        await startPrerollAd(true);
        updatePlayButtons();
        return;
      }
      try { await video.play(); } catch { renderUnavailable('Браузер отклонил запуск воспроизведения.'); }
    } else {
      video.pause();
    }
    updatePlayButtons();
  };
  centerPlay.onclick = () => playToggle.click();
  video.addEventListener('click', (event) => {
    if (surfaceClickTimer || event.detail > 1) return;
    surfaceClickTimer = window.setTimeout(() => {
      surfaceClickTimer = null;
      playToggle.click();
    }, currentConfig.ui.enableDoubleTapSeek ? 220 : 0);
  });
  muteToggle.onclick = () => {
    clearAutoNextTimers();
    video.muted = !video.muted;
    if (!video.muted && video.volume === 0) {
      video.volume = 0.5;
      volume.value = '50';
    }
    updateVolumeUi();
    persistAudio();
  };
  volume.oninput = () => {
    clearAutoNextTimers();
    const value = Number(volume.value) / 100;
    video.volume = value;
    video.muted = value === 0;
    paintRange(volume, Number(volume.value), '#ffffff', 'rgba(255,255,255,.28)');
    updateVolumeUi();
    persistAudio();
  };
  timeline.oninput = () => {
    clearAutoNextTimers();
    const duration = video.duration || currentConfig.video.durationSeconds || 0;
    if (!duration) return;
    const progress = Number(timeline.value);
    paintRange(timeline, progress, currentConfig.ui.primaryColor ?? '#ff0033', 'rgba(255,255,255,.28)');
    requestSeek((progress / 100) * duration);
  };
  if (currentConfig.ui.showTimelinePreview && progressPreview) {
    timeline.addEventListener('pointermove', (event) => updateProgressPreviewPosition(event.clientX));
    timeline.addEventListener('pointerleave', () => progressPreview.classList.remove('show'));
    timeline.addEventListener('pointerdown', (event) => updateProgressPreviewPosition(event.clientX));
  }
  settingsToggle?.addEventListener('click', () => settingsMenu?.classList.toggle('open'));
  document.addEventListener('click', (event) => {
    if (!settingsMenu || !settingsToggle) return;
    if (!settingsMenu.contains(event.target as Node) && !settingsToggle.contains(event.target as Node)) settingsMenu.classList.remove('open');
  });
  subtitlesToggle?.addEventListener('click', () => showSeekToast('Субтитры скоро появятся'));
  theaterToggle?.addEventListener('click', () => playerRoot.classList.toggle('theater'));
  pipToggle?.addEventListener('click', async () => {
    if ('pictureInPictureEnabled' in document && !document.pictureInPictureElement) {
      try {
        await (video as HTMLVideoElement & { requestPictureInPicture: () => Promise<PictureInPictureWindow> }).requestPictureInPicture();
      } catch { return; }
    }
  });
  fullscreenToggle?.addEventListener('click', async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    try { await playerRoot.requestFullscreen(); } catch { return; }
  });
  document.addEventListener('fullscreenchange', () => {
    updateFullscreenButton();
    playerRoot.classList.remove('cursor-hidden');
    if (isFullscreenActive()) {
      scheduleCursorHide();
      setIdle(true);
      return;
    }
    clearCursorTimer();
  });
  updateFullscreenButton();
  video.addEventListener('loadeddata', () => setLoading(false));
  video.addEventListener('loadedmetadata', applySavedTimeIfNeeded);
  video.addEventListener('waiting', () => {
    setLoading(true);
    statusText.textContent = 'Буферизация';
  });
  video.addEventListener('playing', () => {
    clearAutoNextTimers();
    pendingPlaybackIntent = null;
    setLoading(false);
    updatePlayButtons();
    setIdle(true);
    scheduleCursorHide();
    showAgeBadge();
  });
  video.addEventListener('pause', () => {
    if (pendingPlaybackIntent === 'playing') {
      updatePlayButtons();
      return;
    }
    persistProgress(true);
    clearCursorTimer();
    playerRoot.classList.remove('cursor-hidden');
    updatePlayButtons();
  });
  video.addEventListener('ended', () => {
    persistProgress(true);
    if (currentConfig.series && currentConfig.ui.enableAutoNextEpisode && findNextEpisodePublicId()) {
      scheduleAutoNextEpisode();
      updatePlayButtons();
      return;
    }
    pendingPlaybackIntent = null;
    updatePlayButtons();
  });
  video.addEventListener('timeupdate', () => {
    const progress = video.duration ? (video.currentTime / video.duration) * 100 : 0;
    timeline.value = progress.toFixed(2);
    paintRange(timeline, progress, currentConfig.ui.primaryColor ?? '#ff0033', 'rgba(255,255,255,.28)');
    timeCurrent.textContent = formatTime(video.currentTime);
    timeTotal.textContent = formatTime(video.duration || currentConfig.video.durationSeconds || 0);
    persistProgress();
  });
  video.addEventListener('error', () => renderUnavailable('Источник найден, но браузер не смог его воспроизвести.'));
  ['mousemove', 'pointermove', 'touchstart'].forEach((eventName) =>
    playerRoot.addEventListener(
      eventName,
      () => {
        setIdle(true);
        revealCursor();
      },
      { passive: true },
    ),
  );
  playerRoot.addEventListener('mouseleave', () => {
    if (!video.paused) {
      playerRoot.classList.add('idle');
      settingsMenu?.classList.remove('open');
    }
  });
  ['contextmenu', 'copy', 'cut', 'dragstart'].forEach((eventName) => {
    playerRoot.addEventListener(eventName, blockProtectedActions);
  });
  (video as HTMLVideoElement & { controlsList?: DOMTokenList }).controlsList?.add('nodownload');
  video.addEventListener('contextmenu', blockProtectedActions);
  video.addEventListener('dragstart', blockProtectedActions);
  if (currentConfig.ui.enableKeyboardShortcuts) {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        playToggle.click();
      }
      if (event.key.toLowerCase() === 'f') fullscreenToggle?.click();
      if (event.key.toLowerCase() === 'm') muteToggle.click();
      if (event.key === 'ArrowLeft') {
        requestSeek(video.currentTime - 5);
        showSeekToast('-5 сек');
      }
      if (event.key === 'ArrowRight') {
        requestSeek(video.currentTime + 5);
        showSeekToast('+5 сек');
      }
    });
  }
  if (currentConfig.ui.enableDoubleTapSeek) {
    playerRoot.addEventListener('dblclick', (event) => {
      cancelSurfaceClick();
      const rect = playerRoot.getBoundingClientRect();
      const leftSide = event.clientX < rect.left + rect.width / 2;
      const delta = leftSide ? -10 : 10;
      requestSeek(video.currentTime + delta);
      showSeekToast(delta > 0 ? '+10 сек' : '-10 сек');
    });
    playerRoot.addEventListener('touchend', (event) => {
      const now = Date.now();
      if (now - lastTapAt > 300) {
        lastTapAt = now;
        return;
      }
      lastTapAt = 0;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const rect = playerRoot.getBoundingClientRect();
      const leftSide = touch.clientX < rect.left + rect.width / 2;
      const delta = leftSide ? -10 : 10;
      requestSeek(video.currentTime + delta);
      showSeekToast(delta > 0 ? '+10 сек' : '-10 сек');
    }, { passive: true });
  }
  window.addEventListener('beforeunload', () => persistProgress(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persistProgress(true);
      persistAudio();
    }
  });
  const savedAudio = readSavedAudio();
  video.volume = savedAudio?.muted ? Math.max(savedAudio.volume, 0) : savedAudio?.volume ?? (currentConfig.ui.muted ? 0 : 1);
  video.muted = savedAudio?.muted ?? currentConfig.ui.muted;
  volume.value = String(Math.round(video.volume * 100));
  paintRange(volume, Number(volume.value), '#ffffff', 'rgba(255,255,255,.28)');
  timeTotal.textContent = formatTime(currentConfig.video.durationSeconds ?? 0);
  const savedProgress = readSavedProgress();
  if (savedProgress?.targetPublicId && savedProgress.targetPublicId !== currentConfig.video.id) {
    try {
      await loadConfig(savedProgress.targetPublicId, savedProgress.timeSeconds);
    } catch {
      if (currentConfig.video.poster) ensureAssetPreload(currentConfig.video.poster);
      if (currentConfig.ui.enableBackgroundPreload && hlsMaster) ensureAssetPreload(hlsMaster, 'fetch');
      updateMeta();
      populateSeriesControls();
      await initializePlayback(savedProgress.timeSeconds);
    }
  } else {
    if (currentConfig.video.poster) ensureAssetPreload(currentConfig.video.poster);
    if (currentConfig.ui.enableBackgroundPreload && hlsMaster) ensureAssetPreload(hlsMaster, 'fetch');
    updateMeta();
    populateSeriesControls();
    await initializePlayback(savedProgress?.timeSeconds ?? null);
  }
  updatePlayButtons();
  updateVolumeUi();
  setIdle(true);
}

boot().catch((error) => {
  appRoot.innerHTML = `<div style="display:grid;place-items:center;min-height:100svh;background:#000;color:#fff;font-family:Arial,sans-serif;">${String(error)}</div>`;
});
