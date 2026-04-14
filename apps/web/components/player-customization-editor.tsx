'use client';

import { Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { clientGet } from '../lib/auth';
import { PlayerSiteForm } from '../lib/player-site-options';
import { getClientPlayerUrl } from '../lib/public-urls';

function ToggleTile({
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
    <label className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4">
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

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
      <div className="mb-5">
        <div className="text-lg font-semibold text-slate-950">{title}</div>
        <div className="mt-1 text-sm leading-6 text-slate-500">{description}</div>
      </div>
      {children}
    </section>
  );
}

export function PlayerCustomizationEditor({
  sites,
  selectedSiteId,
  setSelectedSiteId,
  siteForms,
  setSiteForms,
  saveSite,
  emptyMessage,
}: {
  sites: Array<{ id: string; domain: string }>;
  selectedSiteId: string;
  setSelectedSiteId: (siteId: string) => void;
  siteForms: Record<string, PlayerSiteForm>;
  setSiteForms: Dispatch<SetStateAction<Record<string, PlayerSiteForm>>>;
  saveSite: (siteId: string) => Promise<void> | void;
  emptyMessage: string;
}) {
  const currentSite = sites.find((site) => site.id === selectedSiteId) ?? null;
  const currentForm = currentSite ? siteForms[currentSite.id] : null;
  const [previewPublicId, setPreviewPublicId] = useState<string | null>(null);

  const updateSite = (siteId: string, updater: (current: PlayerSiteForm) => PlayerSiteForm) => {
    setSiteForms((current) => ({
      ...current,
      [siteId]: updater(current[siteId]),
    }));
  };

  useEffect(() => {
    let cancelled = false;

    void clientGet<Array<{ publicId: string; allowEmbed?: boolean; status?: string }>>('/videos?limit=1')
      .then((videos) => {
        if (cancelled) {
          return;
        }
        setPreviewPublicId(videos[0]?.publicId ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewPublicId(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const accent = currentForm?.playerPrimaryColor || '#38bdf8';
  const previewDomain = currentForm?.domain?.trim() || 'localhost';
  const livePreviewUrl = useMemo(() => {
    if (!previewPublicId) {
      return null;
    }
    return `${getClientPlayerUrl()}/embed/${previewPublicId}?site=${encodeURIComponent(previewDomain)}`;
  }, [previewDomain, previewPublicId]);
  const backgroundClass =
    currentForm?.playerOptionsJson.backgroundMode === 'cinema'
      ? 'bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_24%),linear-gradient(180deg,#030712_0%,#020617_100%)]'
      : currentForm?.playerOptionsJson.backgroundMode === 'poster'
        ? 'bg-[radial-gradient(circle_at_top,rgba(14,165,233,0.16),transparent_24%),linear-gradient(180deg,#111827_0%,#020617_100%)]'
        : 'bg-[linear-gradient(180deg,#020617_0%,#0f172a_100%)]';
  const controlsOpacity = (currentForm?.playerOptionsJson.controlsOpacity ?? 72) / 100;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-3xl font-semibold text-slate-950">Кастомизация плеера</div>
        <div className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Отдельные настройки для каждого сайта: внешний вид, поведение, кнопки, выбор качества, метаданные и поведение embed-страницы.
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3 rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Сайты</div>
          <div className="space-y-2">
            {sites.map((site) => (
              <button
                key={site.id}
                type="button"
                onClick={() => setSelectedSiteId(site.id)}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition ${
                  selectedSiteId === site.id
                    ? 'bg-slate-950 text-white shadow-[0_16px_40px_rgba(15,23,42,0.22)]'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="truncate text-sm font-medium">{site.domain}</span>
                <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${selectedSiteId === site.id ? 'bg-white/10 text-white' : 'bg-sky-100 text-sky-700'}`}>
                  Активен
                </span>
              </button>
            ))}
          </div>
        </aside>

        {!currentSite || !currentForm ? (
          <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-500 shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
            {emptyMessage}
          </div>
        ) : (
          <div className="space-y-6">
            <Section
              title="Быстрые параметры"
              description="Базовые параметры бренда и домена, которые чаще всего меняют первыми."
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <label className="grid gap-2 text-sm text-slate-600">
                  Домен
                  <input
                    value={currentForm.domain}
                    onChange={(event) => updateSite(currentSite.id, (item) => ({ ...item, domain: event.target.value }))}
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Цвет акцента
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 px-3 py-2">
                    <input
                      type="color"
                      value={currentForm.playerPrimaryColor || '#38bdf8'}
                      onChange={(event) =>
                        updateSite(currentSite.id, (item) => ({ ...item, playerPrimaryColor: event.target.value }))
                      }
                      className="h-10 w-14 rounded-xl border-0 bg-transparent"
                    />
                    <input
                      value={currentForm.playerPrimaryColor}
                      onChange={(event) =>
                        updateSite(currentSite.id, (item) => ({ ...item, playerPrimaryColor: event.target.value }))
                      }
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                    />
                  </div>
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Текст логотипа
                  <input
                    value={currentForm.playerLogoText}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({ ...item, playerLogoText: event.target.value }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  />
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Кастомный CSS URL
                  <input
                    value={currentForm.customCssUrl}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({ ...item, customCssUrl: event.target.value }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  />
                </label>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <ToggleTile
                  label="Копировать только ссылку"
                  description="Вместо iframe-кода в буфер будет уходить только URL на плеер."
                  checked={currentForm.copyOnlyLink}
                  onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, copyOnlyLink: value }))}
                />
                <ToggleTile
                  label="Показывать ссылку на страницу"
                  description="Разрешает ссылку на отдельную страницу просмотра рядом с iframe."
                  checked={currentForm.pageLinkEnabled}
                  onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, pageLinkEnabled: value }))}
                />
              </div>
            </Section>

            <Section
              title="Контент и метаданные"
              description="Какие блоки информации показывать внутри верхней зоны плеера и подложки."
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <ToggleTile
                  label="Показывать логотип"
                  description="Бренд сайта в верхней панели плеера."
                  checked={currentForm.playerOptionsJson.showLogo}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showLogo: value },
                    }))
                  }
                />
                <ToggleTile
                  label="Показывать основное название"
                  description="Отображает заголовок видео в верхней части плеера."
                  checked={currentForm.playerOptionsJson.showTitle}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showTitle: value },
                    }))
                  }
                />
                <ToggleTile
                  label="Показывать название эпизода / озвучку"
                  description="Полезно для сериалов и дубляжей, когда нужно видеть текущую серию."
                  checked={currentForm.playerOptionsJson.showEpisodeTitle}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showEpisodeTitle: value },
                    }))
                  }
                />
                <ToggleTile
                  label="Показывать описание"
                  description="Выводит краткое описание ролика прямо в overlay-панели плеера."
                  checked={currentForm.playerOptionsJson.showDescription}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showDescription: value },
                    }))
                  }
                />
                <ToggleTile
                  label="Показывать внешние ссылки"
                  description="Блок ссылок на КиноПоиск, IMDb, Shikimori, World Art и MDL при наличии ID."
                  checked={currentForm.playerOptionsJson.showExternalLinks}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showExternalLinks: value },
                    }))
                  }
                />
                <ToggleTile
                  label="Показывать кнопку поделиться"
                  description="Добавляет кнопку быстрого копирования ссылки на страницу или embed."
                  checked={currentForm.playerOptionsJson.showShareButton}
                  onChange={(value) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, showShareButton: value },
                    }))
                  }
                />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  ['showKinopoiskLink', 'КиноПоиск'],
                  ['showImdbLink', 'IMDb'],
                  ['showWorldArtLink', 'World Art'],
                  ['showShikimoriLink', 'Shikimori'],
                  ['showMdlLink', 'MDL'],
                ].map(([key, label]) => (
                  <ToggleTile
                    key={key}
                    label={label}
                    description={`Показывать ссылку на ${label}.`}
                    checked={currentForm.playerOptionsJson[key as keyof typeof currentForm.playerOptionsJson] as boolean}
                    onChange={(value) =>
                      updateSite(currentSite.id, (item) => ({
                        ...item,
                        playerOptionsJson: { ...item.playerOptionsJson, [key]: value },
                      }))
                    }
                  />
                ))}
              </div>
            </Section>

            <Section
              title="Переключатели и контролы"
              description="Какие элементы управления должны быть доступны пользователю прямо внутри плеера."
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <ToggleTile label="Выбор сезона" description="Показывать селектор сезона для сериалов." checked={currentForm.playerOptionsJson.showSeasonSelector} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showSeasonSelector: value } }))} />
                <ToggleTile label="Выбор серии" description="Показывать селектор серии для сериалов." checked={currentForm.playerOptionsJson.showEpisodeSelector} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showEpisodeSelector: value } }))} />
                <ToggleTile label="Выбор озвучки" description="Показывать список дубляжей и озвучек." checked={currentForm.playerOptionsJson.showDubbingSelector} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showDubbingSelector: value } }))} />
                <ToggleTile label="Выбор качества" description="Показывать меню качества с авто-режимом и ручными вариантами." checked={currentForm.playerOptionsJson.showQualitySelector} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showQualitySelector: value } }))} />
                <ToggleTile label="Выбор скорости" description="Разрешает менять скорость воспроизведения." checked={currentForm.playerOptionsJson.showSpeedSelector} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showSpeedSelector: value } }))} />
                <ToggleTile label="Кнопка субтитров" description="Показывать кнопку управления субтитрами." checked={currentForm.playerOptionsJson.showSubtitlesButton} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showSubtitlesButton: value } }))} />
                <ToggleTile label="PiP" description="Разрешить режим 'картинка в картинке'." checked={currentForm.playerOptionsJson.showPipButton} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showPipButton: value } }))} />
                <ToggleTile label="Театральный режим" description="Показывать переключатель театрального режима." checked={currentForm.playerOptionsJson.showTheaterButton} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showTheaterButton: value } }))} />
                <ToggleTile label="Полный экран" description="Показывать кнопку полноэкранного режима." checked={currentForm.playerOptionsJson.showFullscreenButton} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showFullscreenButton: value } }))} />
                <ToggleTile label="Покадровый предпросмотр" description="Показывать hover-preview на таймлайне." checked={currentForm.playerOptionsJson.showTimelinePreview} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showTimelinePreview: value } }))} />
              </div>
            </Section>

            <Section
              title="Поведение и производительность"
              description="Стартовые режимы воспроизведения и то, насколько агрессивно плеер будет буферизовать контент."
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <ToggleTile label="Без звука по умолчанию" description="Полезно для autoplay-сценариев и социальных площадок." checked={currentForm.playerOptionsJson.defaultMuted} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, defaultMuted: value } }))} />
                <ToggleTile label="Фоновая подгрузка" description="Более агрессивная предварительная загрузка медиа и HLS-сегментов." checked={currentForm.playerOptionsJson.enableBackgroundPreload} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, enableBackgroundPreload: value } }))} />
                <ToggleTile label="Двойной тап / двойной клик" description="Быстрая перемотка на 10 секунд по двойному нажатию." checked={currentForm.playerOptionsJson.enableDoubleTapSeek} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, enableDoubleTapSeek: value } }))} />
                <ToggleTile label="Горячие клавиши" description="Пробел, стрелки, M, F и другие привычные шорткаты." checked={currentForm.playerOptionsJson.enableKeyboardShortcuts} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, enableKeyboardShortcuts: value } }))} />
                <ToggleTile label="Водяной знак" description="Показывать кастомный watermark поверх видео." checked={currentForm.playerOptionsJson.showWatermark} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, showWatermark: value } }))} />
                <ToggleTile label="Автопереход на следующую серию" description="После окончания эпизода плеер автоматически переключится на следующую серию." checked={currentForm.playerOptionsJson.enableAutoNextEpisode} onChange={(value) => updateSite(currentSite.id, (item) => ({ ...item, playerOptionsJson: { ...item.playerOptionsJson, enableAutoNextEpisode: value } }))} />
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-4">
                <label className="grid gap-2 text-sm text-slate-600">
                  Стиль фона плеера
                  <select
                    value={currentForm.playerOptionsJson.backgroundMode}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({
                        ...item,
                        playerOptionsJson: {
                          ...item.playerOptionsJson,
                          backgroundMode: event.target.value as PlayerSiteForm['playerOptionsJson']['backgroundMode'],
                        },
                      }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  >
                    <option value="minimal">Minimal</option>
                    <option value="poster">Poster glow</option>
                    <option value="cinema">Cinema dark</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Качество по умолчанию
                  <select
                    value={currentForm.playerOptionsJson.defaultQuality}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({
                        ...item,
                        playerOptionsJson: {
                          ...item.playerOptionsJson,
                          defaultQuality: event.target.value as PlayerSiteForm['playerOptionsJson']['defaultQuality'],
                        },
                      }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  >
                    <option value="auto">Авто</option>
                    <option value="360p">360p</option>
                    <option value="480p">480p</option>
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Скорость по умолчанию
                  <select
                    value={currentForm.playerOptionsJson.defaultPlaybackRate}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({
                        ...item,
                        playerOptionsJson: {
                          ...item.playerOptionsJson,
                          defaultPlaybackRate: event.target.value as PlayerSiteForm['playerOptionsJson']['defaultPlaybackRate'],
                        },
                      }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  >
                    {['0.75', '1', '1.25', '1.5', '1.75', '2'].map((speed) => (
                      <option key={speed} value={speed}>
                        {speed}x
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-slate-600">
                  Задержка автоперехода
                  <select
                    value={String(currentForm.playerOptionsJson.autoNextDelaySeconds)}
                    onChange={(event) =>
                      updateSite(currentSite.id, (item) => ({
                        ...item,
                        playerOptionsJson: {
                          ...item.playerOptionsJson,
                          autoNextDelaySeconds: Number.parseInt(event.target.value, 10),
                        },
                      }))
                    }
                    className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  >
                    {[0, 3, 5, 8, 10, 15].map((seconds) => (
                      <option key={seconds} value={seconds}>
                        {seconds === 0 ? 'Сразу' : `${seconds} сек`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="mt-4 grid gap-2 text-sm text-slate-600">
                Прозрачность нижнего блока
                <div className="rounded-2xl border border-slate-200 px-4 py-4">
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={currentForm.playerOptionsJson.controlsOpacity}
                      onChange={(event) =>
                        updateSite(currentSite.id, (item) => ({
                          ...item,
                          playerOptionsJson: {
                            ...item.playerOptionsJson,
                            controlsOpacity: Number.parseInt(event.target.value, 10),
                          },
                        }))
                      }
                      className="w-full accent-sky-500"
                    />
                    <span className="min-w-14 rounded-full bg-slate-100 px-3 py-1 text-center text-xs font-semibold text-slate-700">
                      {currentForm.playerOptionsJson.controlsOpacity}%
                    </span>
                  </div>
                  <div className="mt-2 text-xs leading-5 text-slate-500">
                    Управляет фоном нижней панели с таймлайном и кнопками. `0%` — почти прозрачный, `100%` — плотный.
                  </div>
                </div>
              </label>

              <label className="mt-4 grid gap-2 text-sm text-slate-600">
                Текст водяного знака
                <input
                  value={currentForm.playerOptionsJson.watermarkText}
                  onChange={(event) =>
                    updateSite(currentSite.id, (item) => ({
                      ...item,
                      playerOptionsJson: { ...item.playerOptionsJson, watermarkText: event.target.value },
                    }))
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-sky-400"
                  placeholder="Например: Только для partner-site.ru"
                />
              </label>
            </Section>

            <Section
              title="Живой предпросмотр"
              description="Настоящий iframe-плеер для выбранного домена. Предпросмотр использует сохранённые настройки сайта и позволяет сразу проверить реальное поведение embed."
            >
              <div className="space-y-5">
                <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-950">Live iframe preview</div>
                      <div className="mt-1 text-xs leading-5 text-slate-500">
                        Текущий домен: <span className="font-semibold text-slate-700">{previewDomain}</span>. Чтобы увидеть свежие изменения в iframe, сначала сохрани настройки сайта.
                      </div>
                    </div>
                    <a
                      href={livePreviewUrl ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                      aria-disabled={!livePreviewUrl}
                      className={`inline-flex items-center rounded-full border px-4 py-2 text-xs font-semibold transition ${
                        livePreviewUrl
                          ? 'border-slate-200 text-slate-700 hover:border-sky-300 hover:text-sky-600'
                          : 'cursor-not-allowed border-slate-200 text-slate-400'
                      }`}
                    >
                      Открыть preview в новой вкладке
                    </a>
                  </div>
                  <div className="bg-slate-950 p-3 sm:p-4">
                    <div className="aspect-video overflow-hidden rounded-[1.25rem] border border-slate-800 bg-black">
                      {livePreviewUrl ? (
                        <iframe
                          key={livePreviewUrl}
                          src={livePreviewUrl}
                          title={`Предпросмотр плеера для ${previewDomain}`}
                          allow="autoplay; fullscreen; picture-in-picture; clipboard-write"
                          className="h-full w-full border-0"
                        />
                      ) : (
                        <div className="grid h-full place-items-center px-6 text-center text-sm leading-6 text-slate-400">
                          В каталоге пока нет доступного видео для live preview.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className={`overflow-hidden rounded-[2rem] border border-slate-900/80 ${backgroundClass} p-6 text-white`}>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">Композиционный превью-макет</div>
                      <div className="mt-1 text-xs leading-5 text-white/60">
                        Быстрый визуальный макет обновляется мгновенно даже до сохранения, а реальный iframe выше показывает сохранённую конфигурацию.
                      </div>
                    </div>
                    <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-white/70">
                      Instant preview
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {currentForm.playerOptionsJson.showLogo ? (
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-white/72">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
                          {currentForm.playerLogoText || 'Video CDN'}
                        </div>
                      ) : null}
                      {currentForm.playerOptionsJson.showTitle ? <div className="text-2xl font-semibold">Название фильма (2026)</div> : null}
                      {currentForm.playerOptionsJson.showEpisodeTitle ? <div className="mt-2 text-sm text-white/72">Сезон 1 • Серия 4 • AniLibria</div> : null}
                      {currentForm.playerOptionsJson.showDescription ? (
                        <div className="mt-4 max-w-2xl text-sm leading-6 text-white/68">
                          Плотный и чистый оверлей без лишнего шума. Здесь будет краткое описание, если ты захочешь показывать его прямо в плеере.
                        </div>
                      ) : null}
                      {currentForm.playerOptionsJson.showExternalLinks ? (
                        <div className="mt-5 flex flex-wrap gap-2">
                          {[
                            currentForm.playerOptionsJson.showKinopoiskLink ? 'КиноПоиск' : null,
                            currentForm.playerOptionsJson.showImdbLink ? 'IMDb' : null,
                            currentForm.playerOptionsJson.showShikimoriLink ? 'Shikimori' : null,
                            currentForm.playerOptionsJson.showWorldArtLink ? 'World Art' : null,
                            currentForm.playerOptionsJson.showMdlLink ? 'MDL' : null,
                          ]
                            .filter(Boolean)
                            .map((item) => (
                              <span key={item} className="rounded-full border border-white/10 bg-white/6 px-3 py-1 text-xs text-white/80">
                                {item}
                              </span>
                            ))}
                        </div>
                      ) : null}
                    </div>
                    {currentForm.playerOptionsJson.showShareButton ? (
                      <button type="button" className="rounded-full border border-white/10 bg-white/8 px-4 py-2 text-xs font-semibold text-white/84">
                        Поделиться
                      </button>
                    ) : null}
                  </div>

                  <div
                    className="mt-8 rounded-[1.75rem] border border-white/10 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.45)]"
                    style={{ backgroundColor: `rgba(0, 0, 0, ${controlsOpacity.toFixed(2)})` }}
                  >
                    {(currentForm.playerOptionsJson.showSeasonSelector ||
                      currentForm.playerOptionsJson.showEpisodeSelector ||
                      currentForm.playerOptionsJson.showDubbingSelector) && (
                      <div className="mb-4 flex flex-wrap gap-2">
                        {currentForm.playerOptionsJson.showSeasonSelector ? <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/72">Сезон 1</span> : null}
                        {currentForm.playerOptionsJson.showEpisodeSelector ? <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/72">Серия 4</span> : null}
                        {currentForm.playerOptionsJson.showDubbingSelector ? <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/72">AniLibria</span> : null}
                      </div>
                    )}

                    <div className="aspect-video rounded-[1.4rem] border border-white/10 bg-[linear-gradient(135deg,rgba(15,23,42,0.92),rgba(2,6,23,1))] p-6">
                      <div className="flex h-full flex-col justify-between">
                        <div className="flex justify-end">
                          {currentForm.playerOptionsJson.showWatermark && currentForm.playerOptionsJson.watermarkText ? (
                            <div className="rounded-full bg-black/55 px-3 py-1 text-[11px] text-white/70">
                              {currentForm.playerOptionsJson.watermarkText}
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-4">
                          {currentForm.playerOptionsJson.showTimelinePreview ? (
                            <div className="flex items-end gap-3">
                              <div className="rounded-xl border border-white/10 bg-black/70 p-2 text-[11px] text-white/78">00:42</div>
                              <div className="h-1.5 flex-1 rounded-full bg-white/18">
                                <div className="h-full rounded-full" style={{ width: '38%', backgroundColor: accent }} />
                              </div>
                            </div>
                          ) : null}

                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <div
                                className="grid h-12 w-12 place-items-center rounded-full text-white shadow-[0_16px_40px_rgba(14,165,233,0.22)]"
                                style={{ backgroundColor: accent }}
                              >
                                ►
                              </div>
                              <div className="text-sm text-white/76">12:31 / 24:00</div>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-white/72">
                              {currentForm.playerOptionsJson.showQualitySelector ? <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">Качество: {currentForm.playerOptionsJson.defaultQuality}</span> : null}
                              {currentForm.playerOptionsJson.showSpeedSelector ? <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">Скорость: {currentForm.playerOptionsJson.defaultPlaybackRate}x</span> : null}
                              {currentForm.playerOptionsJson.showPipButton ? <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">PiP</span> : null}
                              {currentForm.playerOptionsJson.showTheaterButton ? <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">Theater</span> : null}
                              {currentForm.playerOptionsJson.showFullscreenButton ? <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2">Fullscreen</span> : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Section>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] border border-slate-200 bg-white px-5 py-4 shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
              <div className="text-sm leading-6 text-slate-500">
                Настройки применяются для выбранного домена и используются в iframe-плеере, preview и embed-ссылках.
              </div>
              <button
                type="button"
                onClick={() => void saveSite(currentSite.id)}
                className="inline-flex items-center gap-2 rounded-2xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600"
              >
                <Save className="h-4 w-4" />
                Сохранить настройки сайта
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
