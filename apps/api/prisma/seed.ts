import { PrismaClient, Platform } from '@prisma/client';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

function fakeEncryptedToken(value: string) {
  return `seed:${createHash('sha256').update(value).digest('hex')}`;
}

async function main() {
  const user = await prisma.user.upsert({
    where: { email: 'seed-user@soulbridge.local' },
    update: {},
    create: {
      email: 'seed-user@soulbridge.local',
      displayName: 'Seed User',
    },
  });

  for (const platform of [Platform.SPOTIFY, Platform.YOUTUBE]) {
    await prisma.connectedAccount.upsert({
      where: { userId_platform: { userId: user.id, platform } },
      update: {},
      create: {
        userId: user.id,
        platform,
        providerUserId: `${platform.toLowerCase()}-seed`,
        displayName: `${platform} Seed`,
        accessTokenEncrypted: fakeEncryptedToken(`${platform}:access`),
        refreshTokenEncrypted: fakeEncryptedToken(`${platform}:refresh`),
        scopes: 'mock',
      },
    });
  }
}

main().finally(async () => {
  await prisma.$disconnect();
});
