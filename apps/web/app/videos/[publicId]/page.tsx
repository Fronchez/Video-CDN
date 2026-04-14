import { AppShell } from '../../../components/shell';
import { Section } from '../../../components/section';
import { apiGet } from '../../../lib/api';

export default async function VideoDetailPage({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const video = await apiGet<any>(`/videos/${publicId}`);
  const player = await apiGet<any>(`/player/${publicId}`);
  const iframeSrcMatch = String(player?.embed?.iframeCode ?? '').match(/src="([^"]+)"/i);
  const iframeSrc = iframeSrcMatch?.[1] ?? `/embed/${video.publicId}`;

  return (
    <AppShell>
      <div className="bg-slate-950 pb-10">
        <Section eyebrow="Карточка видео" title={video.title} description={video.description ?? 'Метаданные видео, embed-код и параметры воспроизведения.'}>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="aspect-video overflow-hidden rounded-[2rem] border border-white/10 bg-black">
              <iframe
                className="h-full w-full"
                src={iframeSrc}
                allow="autoplay; fullscreen; picture-in-picture"
              />
            </div>
            <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-sm text-slate-200">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Код для встраивания</div>
              <pre className="mt-4 overflow-auto whitespace-pre-wrap rounded-2xl bg-slate-950 p-4 text-xs">{player.embed.iframeCode}</pre>
            </div>
          </div>
        </Section>
      </div>
    </AppShell>
  );
}
