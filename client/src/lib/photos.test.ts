import { describe, expect, it } from "vitest";
import { toProfilePhoto } from "./photos";

// Cutting and shrinking needs a real canvas: e2e/photos.spec.ts covers it.
describe("toProfilePhoto", () => {
  it("refuses a file that isn't an image", async () => {
    const file = new File(["hello"], "notes.pdf", { type: "application/pdf" });
    await expect(toProfilePhoto(file)).rejects.toThrow("Choose an image file.");
  });

  it("refuses an image over 10 MB", async () => {
    const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    await expect(toProfilePhoto(file)).rejects.toThrow("Choose an image smaller than 10 MB.");
  });

  it("refuses an image the browser can't open", async () => {
    // happy-dom has no createImageBitmap, so opening always fails here.
    const file = new File(["broken"], "photo.heic", { type: "image/heic" });
    await expect(toProfilePhoto(file)).rejects.toThrow("Choose an image file.");
  });
});
