import { z } from "zod";

// The client sends a 320 x 320 JPEG (client/src/lib/photos.ts), far below this.
export const PHOTO_MAX_BYTES = 200 * 1024;

// A JPEG starts with FF D8 FF and ends with FF D9. The Content-Type alone proves nothing.
function isJpeg(data: Uint8Array) {
  return (
    data.length > 5 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff &&
    data.at(-2) === 0xff &&
    data.at(-1) === 0xd9
  );
}

// The raw body of PUT /api/photos/me. Not bytes at all when the Content-Type isn't image/jpeg.
export const photoSchema = z
  .instanceof(Uint8Array, { error: "Send a JPEG image." })
  .refine(isJpeg, { error: "Send a JPEG image." });

export const photoParamsSchema = z.object({ userId: z.string().min(1).max(100) });
