import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ImageUp } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { authClient } from "../lib/auth-client";
import { removePhoto, toProfilePhoto, uploadPhoto } from "../lib/photos";
import { Avatar } from "./Avatar";

type PhotoUser = { name: string; image?: string | null };

// Opens "Your photo", where the logged-in user adds, changes or removes their own photo.
// `trigger` is the button element, `children` what it shows.
export function PhotoDialog({
  user,
  trigger,
  children,
}: {
  user: PhotoUser;
  trigger: ReactElement;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your photo</DialogTitle>
        </DialogHeader>
        {/* Its own component, so it starts without a chosen photo each time it opens. */}
        <PhotoForm user={user} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PhotoForm({ user, onDone }: { user: PhotoUser; onDone: () => void }) {
  const { refetch } = authClient.useSession();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  // Free the preview's memory when another photo is chosen or the dialog closes.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const choose = useMutation({
    mutationFn: toProfilePhoto,
    onSuccess: (photo) => setPreview(URL.createObjectURL(photo)),
  });

  // `null` removes the photo.
  const save = useMutation({
    mutationFn: (photo: Blob | null) => (photo ? uploadPhoto(photo) : removePhoto()),
    onSuccess: async () => {
      // The sidebar reads the photo from the session; replies and the Users list have it too.
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
      onDone();
    },
  });

  const photo = choose.data;
  const busy = choose.isPending || save.isPending;
  const error = choose.isError
    ? choose.error.message
    : save.isError
      ? "Could not save your photo. Please try again."
      : null;

  return (
    <>
      <div className="grid justify-items-center gap-4 py-2">
        <Avatar name={user.name} image={preview ?? user.image} className="size-40 text-6xl" />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          aria-label="Photo file"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so choosing the same file again counts as a change.
            event.target.value = "";
            if (!file) return;
            save.reset();
            setPreview(null);
            choose.mutate(file);
          }}
        />
        <Button variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
          <ImageUp aria-hidden />
          Choose photo
        </Button>
      </div>
      {error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        {user.image && (
          <Button
            variant="destructive"
            className="sm:mr-auto"
            disabled={busy}
            onClick={() => {
              choose.reset();
              setPreview(null);
              save.mutate(null);
            }}
          >
            Remove photo
          </Button>
        )}
        <Button disabled={busy || !photo} onClick={() => photo && save.mutate(photo)}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}
