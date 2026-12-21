import express, { Router } from "express";
import { invalidInput } from "../../lib/validation";
import { requireAuth } from "../../middleware/require-auth";
import { PHOTO_MAX_BYTES, photoParamsSchema, photoSchema } from "./photos.schema";
import { findPhoto, removePhoto, savePhoto } from "./photos.service";

// Mounted at /api/photos. Any admin or agent sees everyone's photo and changes only their own:
// the writes take the user from the session, never from the request.
export const photosRouter = Router();

photosRouter.use(requireAuth);

// PUT /api/photos/me: the body is the JPEG itself (too big -> 413 from the error handler).
photosRouter.put(
  "/me",
  express.raw({ type: "image/jpeg", limit: PHOTO_MAX_BYTES }),
  async (req, res) => {
    const parsed = photoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(invalidInput(parsed.error));
      return;
    }
    res.json({ image: await savePhoto(res.locals.user.id, parsed.data) });
  },
);

// DELETE /api/photos/me: back to the letter.
photosRouter.delete("/me", async (_req, res) => {
  await removePhoto(res.locals.user.id);
  res.status(204).end();
});

// GET /api/photos/:userId: the picture, for <img>.
photosRouter.get("/:userId", async (req, res) => {
  const params = photoParamsSchema.safeParse(req.params);
  const photo = params.success ? await findPhoto(params.data.userId) : null;
  if (!photo) {
    res.status(404).json({ error: "Photo not found." });
    return;
  }
  // Private: only the browser may keep it, not a proxy. A new photo has a new address.
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.type("image/jpeg").send(Buffer.from(photo));
});
