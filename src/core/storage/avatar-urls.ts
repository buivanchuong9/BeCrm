import { PrismaService } from '../database/prisma.service';
import { ObjectStorageService } from './object-storage.service';

/**
 * A lifetime that ends on an hour boundary (1 to 2 hours ahead), so the same picture keeps
 * the same link between polls and the browser does not load it again every few seconds.
 */
export function stableTtl(now = Math.floor(Date.now() / 1000)): number {
  return (Math.floor(now / 3600) + 2) * 3600 - now;
}

/** Signed avatar links by user id; only the user's own confirmed avatar counts. */
export async function avatarUrls(
  prisma: PrismaService,
  storage: ObjectStorageService,
  users: Array<{ id: string; avatarFileId: string | null }>,
): Promise<Map<string, string>> {
  const ids = users.flatMap((u) => (u.avatarFileId ? [u.avatarFileId] : []));
  if (!ids.length) return new Map();
  const files = await prisma.uploadObject.findMany({
    where: { id: { in: ids }, context: 'avatar', status: 'confirmed' },
  });
  return new Map(
    users.flatMap((u) => {
      const file = files.find((f) => f.id === u.avatarFileId && f.ownerId === u.id);
      const url = file ? storage.signApiDownload(file.id, file.storageKey, stableTtl()) : null;
      return url ? [[u.id, url] as [string, string]] : [];
    }),
  );
}
