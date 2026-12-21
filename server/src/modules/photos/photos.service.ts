import { prisma } from "../../lib/db";

// Saves the user's photo, replacing an older one, and returns its address. The address is kept
// in User.image, so the session and the user lists carry it without loading the picture. It
// changes with every photo, so browsers never show an old one from their cache.
export async function savePhoto(userId: string, data: Uint8Array) {
  const updatedAt = new Date();
  const image = `/api/photos/${encodeURIComponent(userId)}?v=${updatedAt.getTime()}`;
  // A copy: Prisma's type wants bytes that own their buffer.
  const photo = { data: new Uint8Array(data), updatedAt };
  await prisma.$transaction([
    prisma.userPhoto.upsert({
      where: { userId },
      create: { userId, ...photo },
      update: photo,
      select: { userId: true },
    }),
    prisma.user.update({ where: { id: userId }, data: { image }, select: { id: true } }),
  ]);
  return image;
}

// Does nothing when the user has no photo.
export async function removePhoto(userId: string) {
  await prisma.$transaction([
    prisma.userPhoto.deleteMany({ where: { userId } }),
    prisma.user.update({ where: { id: userId }, data: { image: null }, select: { id: true } }),
  ]);
}

// The JPEG, or null when the user has no photo.
export async function findPhoto(userId: string) {
  const photo = await prisma.userPhoto.findUnique({ where: { userId }, select: { data: true } });
  return photo?.data ?? null;
}
