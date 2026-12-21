import { z } from "zod";
import { api } from "./api";

// Photos are stored as a square JPEG of this size: sharp in every place they are shown.
const PHOTO_SIZE = 320;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const NOT_AN_IMAGE = "Choose an image file.";

const photoFileSchema = z
  .instanceof(File)
  .refine((file) => file.type.startsWith("image/"), { error: NOT_AN_IMAGE, abort: true })
  .refine((file) => file.size <= MAX_FILE_BYTES, { error: "Choose an image smaller than 10 MB." });

// Turns the chosen file into the photo to upload: the middle square, made small, as a JPEG.
// Redrawing it also drops hidden data such as the GPS position. Rejects with an Error whose
// message can be shown to the user.
export async function toProfilePhoto(file: File): Promise<Blob> {
  const parsed = photoFileSchema.safeParse(file);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? NOT_AN_IMAGE);

  let picture: ImageBitmap;
  try {
    // Applies the rotation that phones save with the picture.
    picture = await createImageBitmap(file);
  } catch {
    // Not an image, or a format this browser can't open (e.g. HEIC in Chrome).
    throw new Error(NOT_AN_IMAGE);
  }

  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(NOT_AN_IMAGE);
  // JPEG has no transparency: without this, see-through parts would turn black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.imageSmoothingQuality = "high";
  const side = Math.min(picture.width, picture.height);
  const left = (picture.width - side) / 2;
  const top = (picture.height - side) / 2;
  context.drawImage(picture, left, top, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  picture.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(NOT_AN_IMAGE))),
      "image/jpeg",
      0.85,
    );
  });
}

// PUT /api/photos/me. The session's user.image then holds the photo's address.
export async function uploadPhoto(photo: Blob) {
  await api.put("/photos/me", photo, { headers: { "Content-Type": "image/jpeg" } });
}

// DELETE /api/photos/me.
export async function removePhoto() {
  await api.delete("/photos/me");
}
