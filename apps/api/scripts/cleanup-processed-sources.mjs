import { PrismaClient } from '@prisma/client';
import { DeleteObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';

const prisma = new PrismaClient();

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? '',
    secretAccessKey: process.env.S3_SECRET_KEY ?? '',
  },
});

async function objectExists(bucket, objectKey) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
    return true;
  } catch {
    return false;
  }
}

async function deleteObject(bucket, objectKey) {
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const execute = process.argv.includes('--execute');

  const videos = await prisma.video.findMany({
    where: {
      deletedAt: null,
      sourceObjectKey: { not: null },
      originBucketId: { not: null },
      variants: {
        some: {
          manifestType: 'MP4',
        },
      },
    },
    include: {
      originBucket: true,
      variants: true,
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  const eligible = videos.filter((video) => {
    const hasMp4 = video.variants.some((variant) => variant.manifestType === 'MP4');
    const hasHls = video.variants.some((variant) => variant.manifestType === 'HLS');
    return Boolean(video.originBucket?.bucketName && video.sourceObjectKey && hasMp4 && hasHls);
  });

  console.log(`Found ${eligible.length} processed videos with removable source files.`);

  let deleted = 0;
  let missing = 0;
  let skipped = 0;

  for (const video of eligible) {
    const bucketName = video.originBucket.bucketName;
    const sourceObjectKey = video.sourceObjectKey;
    const exists = await objectExists(bucketName, sourceObjectKey);

    if (!exists) {
      await prisma.video.update({
        where: { id: video.id },
        data: { sourceObjectKey: null },
      });
      missing += 1;
      console.log(`[missing] ${video.slug} -> ${sourceObjectKey}`);
      continue;
    }

    if (!execute) {
      skipped += 1;
      console.log(`[dry-run] ${video.slug} -> ${sourceObjectKey}`);
      continue;
    }

    const removed = await deleteObject(bucketName, sourceObjectKey);
    if (!removed) {
      console.log(`[failed] ${video.slug} -> ${sourceObjectKey}`);
      continue;
    }

    await prisma.video.update({
      where: { id: video.id },
      data: { sourceObjectKey: null },
    });

    await prisma.videoFile.deleteMany({
      where: {
        videoId: video.id,
        isSource: true,
      },
    });

    deleted += 1;
    console.log(`[deleted] ${video.slug} -> ${sourceObjectKey}`);
  }

  console.log(
    JSON.stringify(
      {
        execute,
        eligible: eligible.length,
        deleted,
        missing,
        skipped,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
