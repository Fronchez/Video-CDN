import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

const rolePermissions: Record<string, string[]> = {
  SUPER_ADMIN: ['*'],
  ADMIN: [
    'admin.dashboard.read',
    'analytics.read',
    'audit.read',
    'categories.manage',
    'categories.read',
    'cdn.read',
    'imports.preview',
    'imports.run',
    'settings.read',
    'settings.manage',
    'uploads.create',
    'uploads.binary',
    'uploads.complete',
    'users.create',
    'users.delete',
    'users.read',
    'users.roles.update',
    'users.update',
    'users.password.update',
    'users.settings.update',
    'users.api-keys.rotate',
    'users.sites.manage',
    'videos.create',
    'videos.delete.hard',
    'videos.delete.soft',
    'videos.embed.update',
    'videos.import.metadata',
    'videos.metadata.providers.read',
    'videos.metadata.resolve',
    'videos.moderate',
    'videos.read.all',
    'videos.read.own',
    'videos.read.public',
    'videos.restore',
    'videos.update',
  ],
  MODERATOR: [
    'admin.dashboard.read',
    'analytics.read',
    'audit.read',
    'imports.preview',
    'imports.run',
    'uploads.create',
    'uploads.binary',
    'uploads.complete',
    'users.read',
    'videos.create',
    'videos.delete.soft',
    'videos.embed.update',
    'videos.import.metadata',
    'videos.metadata.providers.read',
    'videos.metadata.resolve',
    'videos.moderate',
    'videos.read.all',
    'videos.read.own',
    'videos.read.public',
    'videos.update',
  ],
  UPLOADER: [
    'imports.preview',
    'imports.run',
    'uploads.create',
    'uploads.binary',
    'uploads.complete',
    'videos.create',
    'videos.embed.update',
    'videos.import.metadata',
    'videos.metadata.providers.read',
    'videos.metadata.resolve',
    'videos.read.own',
    'videos.read.public',
    'videos.update',
  ],
  USER: ['videos.read.public'],
};

async function ensurePublicApiKey(userId: string) {
  const rawKey = `public-${userId}-seed-key`;
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const keyPrefix = rawKey.slice(0, 12);
  const existing = await prisma.apiKey.findFirst({
    where: {
      userId,
      name: 'Публичный API ключ',
    },
  });

  if (existing) {
    await prisma.apiKey.update({
      where: { id: existing.id },
      data: {
        keyHash,
        keyPrefix,
      },
    });
    return;
  }

  await prisma.apiKey.create({
    data: {
      userId,
      name: 'Публичный API ключ',
      keyHash,
      keyPrefix,
    },
  });
}

async function upsertUser(
  email: string,
  password: string,
  name: string,
  roleName: string,
  options?: {
    username?: string;
    sites?: string[];
  },
) {
  const passwordHash = await argon2.hash(password);
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      name,
      status: 'ACTIVE',
      username: options?.username ?? null,
    },
    create: {
      email,
      passwordHash,
      name,
      status: 'ACTIVE',
      username: options?.username ?? null,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  await prisma.userProfileSettings.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      copyCodeWidth: '610',
      copyCodeHeight: '370',
      playerTitleEnabled: true,
      playerViewsEnabled: true,
      playerShareEnabled: true,
      socialTitleEnabled: true,
      socialViewsEnabled: true,
      socialShareEnabled: true,
    },
  });

  for (const [index, domain] of (options?.sites ?? []).entries()) {
    await prisma.userSite.upsert({
      where: {
        userId_domain: {
          userId: user.id,
          domain,
        },
      },
      update: {
        sortOrder: index,
        isPrimary: index === 0,
        playerPrimaryColor: '#5aa8e6',
        playerLogoText: 'Video CDN',
      },
      create: {
        userId: user.id,
        domain,
        sortOrder: index,
        isPrimary: index === 0,
        playerPrimaryColor: '#5aa8e6',
        playerLogoText: 'Video CDN',
      },
    });
  }

  await ensurePublicApiKey(user.id);

  return user;
}

async function main() {
  for (const permissionKey of new Set(Object.values(rolePermissions).flat())) {
    await prisma.permission.upsert({
      where: { key: permissionKey },
      update: {},
      create: { key: permissionKey, description: permissionKey },
    });
  }

  for (const [name, permissions] of Object.entries(rolePermissions)) {
    const role = await prisma.role.upsert({
      where: { name },
      update: { description: `${name} role` },
      create: { name, description: `${name} role` },
    });

    for (const permissionKey of permissions) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { key: permissionKey } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  const categoryMovies = await prisma.category.upsert({
    where: { slug: 'movies' },
    update: {
      name: 'Фильмы',
      seoTitle: 'Фильмы',
      seoDescription: 'Полнометражные и длинные видео',
    },
    create: {
      name: 'Фильмы',
      slug: 'movies',
      seoTitle: 'Фильмы',
      seoDescription: 'Полнометражные и длинные видео',
    },
  });

  const categorySeries = await prisma.category.upsert({
    where: { slug: 'series' },
    update: {
      name: 'Сериалы',
      seoTitle: 'Сериалы',
      seoDescription: 'Сериальный каталог платформы',
    },
    create: {
      name: 'Сериалы',
      slug: 'series',
      seoTitle: 'Сериалы',
      seoDescription: 'Сериальный каталог платформы',
    },
  });

  const categoryAnime = await prisma.category.upsert({
    where: { slug: 'anime' },
    update: {
      name: 'Аниме',
      seoTitle: 'Аниме',
      seoDescription: 'Аниме-раздел платформы',
    },
    create: {
      name: 'Аниме',
      slug: 'anime',
      seoTitle: 'Аниме',
      seoDescription: 'Аниме-раздел платформы',
    },
  });

  await prisma.category.upsert({
    where: { slug: 'anime-series' },
    update: {
      name: 'Аниме сериалы',
      parentId: categoryAnime.id,
      seoTitle: 'Аниме сериалы',
      seoDescription: 'Сериальные аниме-релизы',
    },
    create: {
      name: 'Аниме сериалы',
      slug: 'anime-series',
      parentId: categoryAnime.id,
      seoTitle: 'Аниме сериалы',
      seoDescription: 'Сериальные аниме-релизы',
    },
  });

  await prisma.category.upsert({
    where: { slug: 'anime-movies' },
    update: {
      name: 'Аниме фильмы',
      parentId: categoryAnime.id,
      seoTitle: 'Аниме фильмы',
      seoDescription: 'Полнометражные аниме-фильмы',
    },
    create: {
      name: 'Аниме фильмы',
      slug: 'anime-movies',
      parentId: categoryAnime.id,
      seoTitle: 'Аниме фильмы',
      seoDescription: 'Полнометражные аниме-фильмы',
    },
  });

  const categoryBlocked = await prisma.category.upsert({
    where: { slug: 'blocked' },
    update: {
      name: 'Блокировки',
      seoTitle: 'Блокировки',
      seoDescription: 'Каталог блокировок и ограничений платформы',
    },
    create: {
      name: 'Блокировки',
      slug: 'blocked',
      seoTitle: 'Блокировки',
      seoDescription: 'Каталог блокировок и ограничений платформы',
    },
  });

  await prisma.category.upsert({
    where: { slug: 'tutorials' },
    update: {
      name: 'Обучение',
      visible: false,
      seoTitle: 'Служебная категория',
      seoDescription: 'Скрытая служебная категория предыдущих сид-данных',
    },
    create: {
      name: 'Обучение',
      slug: 'tutorials',
      visible: false,
      seoTitle: 'Служебная категория',
      seoDescription: 'Скрытая служебная категория предыдущих сид-данных',
    },
  });

  const originBucket = await prisma.storageBucket.upsert({
    where: { id: 'seed-origin-bucket' },
    update: {
      name: 'Origin',
    },
    create: {
      id: 'seed-origin-bucket',
      name: 'Origin',
      provider: 'MINIO',
      bucketName: 'videocdn-origin',
      endpoint: process.env.S3_ENDPOINT ?? 'http://minio:9000',
      publicBaseUrl: process.env.S3_PUBLIC_ENDPOINT ?? 'http://localhost:9000',
      isOrigin: true,
    },
  });

  await prisma.cDNNode.upsert({
    where: { slug: 'origin-eu-1' },
    update: {
      name: 'Origin EU 1',
      baseUrl: 'http://localhost:4000/player-assets',
      status: 'ACTIVE',
    },
    create: {
      name: 'Origin EU 1',
      slug: 'origin-eu-1',
      baseUrl: 'http://localhost:4000/player-assets',
      region: 'eu-central',
      country: 'DE',
      priority: 100,
      weight: 10,
      status: 'ACTIVE',
      storageBucketId: originBucket.id,
    },
  });

  await upsertUser(
    process.env.SEED_SUPER_ADMIN_EMAIL ?? 'owner@videocdn.local',
    process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'ChangeMe123!',
    'Владелец платформы',
    'SUPER_ADMIN',
    {
      username: 'owner',
      sites: ['platform.local', 'embed.platform.local'],
    },
  );
  await upsertUser(
    process.env.SEED_ADMIN_EMAIL ?? 'admin@videocdn.local',
    process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!',
    'Операционный администратор',
    'ADMIN',
    {
      username: 'admin',
      sites: ['admin-demo.local', 'catalog-demo.local'],
    },
  );
  await upsertUser(
    process.env.SEED_UPLOADER_EMAIL ?? 'uploader@videocdn.local',
    process.env.SEED_UPLOADER_PASSWORD ?? 'ChangeMe123!',
    'Тестовый загрузчик',
    'UPLOADER',
    {
      username: 'uploader',
      sites: ['creator-demo.local'],
    },
  );
  await upsertUser(
    process.env.SEED_VIEWER_EMAIL ?? 'viewer@videocdn.local',
    process.env.SEED_VIEWER_PASSWORD ?? 'ChangeMe123!',
    'Тестовый зритель',
    'USER',
    {
      username: 'viewer',
      sites: ['community-demo.local'],
    },
  );

  const uploader = await prisma.user.findUniqueOrThrow({
    where: { email: process.env.SEED_UPLOADER_EMAIL ?? 'uploader@videocdn.local' },
  });

  const video = await prisma.video.upsert({
    where: { slug: 'launch-demo-stream' },
    update: {
      title: 'Демо-видео платформы',
      description: 'Тестовое видео для панели, player config и iframe-встраивания.',
      status: 'READY',
      accessLevel: 'PUBLIC',
      publishedAt: new Date(),
      primaryPosterUrl: '/api/videos/launch-demo-stream/poster',
    },
    create: {
      userId: uploader.id,
      title: 'Демо-видео платформы',
      slug: 'launch-demo-stream',
      description: 'Тестовое видео для панели, player config и iframe-встраивания.',
      status: 'READY',
      accessLevel: 'PUBLIC',
      durationSeconds: 214,
      fileSizeBytes: BigInt(125_000_000),
      sourceMimeType: 'video/mp4',
      sourceObjectKey: 'videos/seed/launch-demo-stream/source.mp4',
      originBucketId: originBucket.id,
      publishedAt: new Date(),
      primaryPosterUrl: '/api/videos/launch-demo-stream/poster',
      embedSettings: {
        create: {
          autoplay: false,
          muted: false,
          controls: true,
          primaryColor: '#ff6b2c',
          logoText: 'Видео CDN',
          allowedDomainsJson: ['localhost', '127.0.0.1'],
        },
      },
    },
  });

  await prisma.videoCategory.upsert({
    where: { videoId_categoryId: { videoId: video.id, categoryId: categorySeries.id } },
    update: {},
    create: { videoId: video.id, categoryId: categorySeries.id },
  });

  await prisma.videoCategory.upsert({
    where: { videoId_categoryId: { videoId: video.id, categoryId: categoryMovies.id } },
    update: {},
    create: { videoId: video.id, categoryId: categoryMovies.id },
  });

  await prisma.videoVariant.upsert({
    where: { id: 'seed-variant-720p' },
    update: {
      label: '720p',
      playlistPath: 'videos/seed/launch-demo-stream/hls/720p/index.m3u8',
      segmentPath: 'videos/seed/launch-demo-stream/hls/720p',
      manifestType: 'HLS',
    },
    create: {
      id: 'seed-variant-720p',
      videoId: video.id,
      storageBucketId: originBucket.id,
      label: '720p',
      width: 1280,
      height: 720,
      bitrateKbps: 2800,
      codec: 'h264',
      playlistPath: 'videos/seed/launch-demo-stream/hls/720p/index.m3u8',
      segmentPath: 'videos/seed/launch-demo-stream/hls/720p',
      manifestType: 'HLS',
      sizeBytes: BigInt(54_000_000),
    },
  });

  const blockedVideo = await prisma.video.upsert({
    where: { slug: 'blocked-regional-demo' },
    update: {
      title: 'Демо заблокированного релиза',
      description: 'Ролик для раздела блокировок и GEO-ограничений.',
      status: 'BLOCKED',
      accessLevel: 'PUBLIC',
      moderationNotes: 'Заблокировано по GEO.',
      geoBlockedEpisodesText: 'все серии',
    },
    create: {
      userId: uploader.id,
      title: 'Демо заблокированного релиза',
      slug: 'blocked-regional-demo',
      description: 'Ролик для раздела блокировок и GEO-ограничений.',
      status: 'BLOCKED',
      accessLevel: 'PUBLIC',
      moderationNotes: 'Заблокировано по GEO.',
      geoBlockedEpisodesText: 'все серии',
      embedSettings: {
        create: {
          controls: true,
          primaryColor: '#ff6b2c',
          logoText: 'Видео CDN',
          allowedDomainsJson: ['localhost', '127.0.0.1'],
          geoBlockedCountriesJson: ['RU', 'TR'],
        },
      },
    },
  });

  await prisma.videoCategory.upsert({
    where: { videoId_categoryId: { videoId: blockedVideo.id, categoryId: categoryBlocked.id } },
    update: {},
    create: { videoId: blockedVideo.id, categoryId: categoryBlocked.id },
  });
}

main().finally(async () => {
  await prisma.$disconnect();
});
