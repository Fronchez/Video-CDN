import { AccessGuard } from '../../../../../components/access-guard';
import { AppShell } from '../../../../../components/shell';
import { Section } from '../../../../../components/section';
import { SeriesEpisodeManager } from '../../../../../components/series-episode-manager';

export default async function AdminSeriesEpisodesPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{ season?: string; episode?: string }>;
}) {
  const { publicId } = await params;
  const query = await searchParams;
  const initialSeason = query.season ? Number(query.season) : undefined;
  const initialEpisode = query.episode ? Number(query.episode) : undefined;

  return (
    <AppShell>
      <AccessGuard requireAdmin>
        <div className="min-h-[calc(100svh-96px)] bg-[#f4f7fb] pb-12">
          <Section
            eyebrow="Админка / Сериалы"
            title="Менеджер эпизодов и озвучек"
            description="Рабочее пространство для управления сезонами, сериями, множественными озвучками и массовой загрузкой эпизодов."
          >
            <SeriesEpisodeManager publicId={publicId} initialSeason={initialSeason} initialEpisode={initialEpisode} />
          </Section>
        </div>
      </AccessGuard>
    </AppShell>
  );
}
